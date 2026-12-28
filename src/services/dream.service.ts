/**
 * 梦境领域服务：页面唯一入口，内部走 adapter。
 * 解读在创建时生成并落库，结果页只读。
 * 扩展：梦主题（独立主题名）、续梦分段、无限编辑。
 */
import * as adapter from '../adapters/local.adapter';
import { formatDate } from '../utils/date';
import * as keywordUtil from '../utils/keyword';
import * as insight from './insight.service';
import * as sync from './sync.service';
import type {
  Dream,
  DreamInput,
  DreamTheme,
  DreamThemeSummary,
  KeywordCount,
  KeywordStatsOptions,
  KeywordType,
} from './types';

const THEME_NAME_MAX = 20;

function cleanThemeName(value: unknown): string {
  return String(value || '')
    .trim()
    .slice(0, THEME_NAME_MAX);
}

/** 默认占位名不参与同名合并，避免把无关的旧梦并到一起 */
const GENERIC_THEME_NAMES = ['未命名主题', '未命名梦境', '未命名'];

function themeNameKey(name: unknown): string {
  const clean = cleanThemeName(name);
  if (!clean || GENERIC_THEME_NAMES.indexOf(clean) >= 0) return '';
  return clean.toLowerCase();
}

function findThemeByName(themes: DreamTheme[], name: string): DreamTheme | null {
  const key = themeNameKey(name);
  if (!key) return null;
  return themes.find((theme) => themeNameKey(theme.name) === key) || null;
}

function withLabel(dream: Dream): Dream {
  return Object.assign({}, dream, {
    dateLabel: formatDate(dream.createdAt),
  });
}

function buildDream(base: Dream): Dream {
  const built = insight.build(base);
  const dream = Object.assign({}, base, built, {
    keywords: built.keywords || keywordUtil.extract(`${base.title} ${base.content}`),
  }) as Dream & { care?: boolean };
  delete dream.care;
  return dream;
}

type ThemeData = {
  dreams: Dream[];
  themes: DreamTheme[];
  /** 被合并的同名主题 id -> 保留主题 id，读取时用于解析旧引用 */
  themeAlias: Map<string, string>;
  dreamsChanged: boolean;
  themesChanged: boolean;
};

/**
 * 旧数据兼容：没有 themeId 的梦境各自迁移为单段主题；
 * 同名主题合并到最早创建的那个，保证时间轴展示同一主题下的全部片段。
 * 只改内存、不落盘；落盘由 migrateLegacyData 或写命令负责，避免“读一次写一次”。
 */
function loadThemeData(): ThemeData {
  const dreams = adapter.readDreams();
  const themes = adapter.readThemes();
  const themeMap = new Map(themes.map((theme) => [theme.id, theme]));
  let dreamsChanged = false;
  let themesChanged = false;

  dreams.forEach((dream) => {
    let themeId = dream.themeId;
    if (!themeId) {
      themeId = `theme_${dream.id}`;
      dream.themeId = themeId;
      dreamsChanged = true;
    }
    if (!themeMap.has(themeId)) {
      const theme: DreamTheme = {
        id: themeId,
        name: cleanThemeName(dream.title) || '未命名主题',
        rootId: '',
        createdAt: dream.createdAt,
        updatedAt: dream.updatedAt,
      };
      themes.push(theme);
      themeMap.set(themeId, theme);
      themesChanged = true;
    }
  });

  // 同名主题合并：早期在「记录梦境」里手动填写的同名主题会各自建主题
  const groups = new Map<string, DreamTheme[]>();
  themes.forEach((theme) => {
    const key = themeNameKey(theme.name);
    if (!key) return;
    const list = groups.get(key);
    if (list) list.push(theme);
    else groups.set(key, [theme]);
  });

  const themeAlias = new Map<string, string>();
  const droppedThemeIds = new Set<string>();
  groups.forEach((list) => {
    if (list.length < 2) return;
    const keeper = list
      .slice()
      .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))[0];
    list.forEach((theme) => {
      if (theme.id === keeper.id) return;
      themeAlias.set(theme.id, keeper.id);
      droppedThemeIds.add(theme.id);
    });
  });

  if (droppedThemeIds.size) {
    dreams.forEach((dream) => {
      const target = dream.themeId ? themeAlias.get(dream.themeId) : undefined;
      if (target && target !== dream.themeId) {
        dream.themeId = target;
        dreamsChanged = true;
      }
    });
    for (let index = themes.length - 1; index >= 0; index -= 1) {
      if (droppedThemeIds.has(themes[index].id)) {
        themes.splice(index, 1);
        themesChanged = true;
      }
    }
  }

  themes.forEach((theme) => {
    if (theme.rootId) return;
    const root = dreams
      .filter((dream) => dream.themeId === theme.id)
      .sort((a, b) => a.createdAt - b.createdAt)[0];
    if (root) {
      theme.rootId = root.id;
      themesChanged = true;
    }
  });

  return { dreams, themes, themeAlias, dreamsChanged, themesChanged };
}

/**
 * 启动时一次性迁移：补 themeId、主题、历史解读。
 * 幂等，可重复调用；返回是否发生写入。
 */
export function migrateLegacyData(): boolean {
  const data = loadThemeData();
  let dreamsChanged = data.dreamsChanged;

  const dreams = data.dreams.map((dream) => {
    if (!dream.reading) {
      const built = insight.build(dream);
      const migrated = Object.assign({}, dream, built, {
        keywords: dream.keywords && dream.keywords.length ? dream.keywords : built.keywords,
        updatedAt: Date.now(),
      }) as Dream & { care?: boolean };
      delete migrated.care;
      dreamsChanged = true;
      return migrated;
    }

    // 本地规则生成的解读：词典升级后重新抽取意象，内容有变化才落盘
    if (dream.readingSource === 'local') {
      const built = insight.build(dream);
      const changed =
        built.symbols.join('|') !== dream.symbols.join('|') ||
        built.themes.join('|') !== dream.themes.join('|') ||
        built.keywords.map((item) => item.word).join('|') !==
          (dream.keywords || []).map((item) => item.word).join('|');
      if (changed) {
        dreamsChanged = true;
        return Object.assign({}, dream, {
          themes: built.themes,
          symbols: built.symbols,
          keywords: built.keywords,
          reading: built.reading,
          readingSource: built.readingSource,
        }) as Dream;
      }
    }

    return dream;
  });

  if (dreamsChanged) adapter.writeDreams(dreams);
  if (data.themesChanged) adapter.writeThemes(data.themes);
  return dreamsChanged || data.themesChanged;
}

function collectSegments(dreams: Dream[], themeId: string): Dream[] {
  return dreams
    .filter((dream) => dream.themeId === themeId)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(withLabel);
}

export function list(options?: { keyword?: string; type?: KeywordType }): Dream[] {
  const opts = options || {};
  let dreams = loadThemeData().dreams;

  if (opts.keyword || opts.type) {
    dreams = dreams.filter((dream) =>
      (dream.keywords || []).some(
        (item) =>
          (!opts.keyword || item.word === opts.keyword) && (!opts.type || item.type === opts.type),
      ),
    );
  }

  return dreams.map(withLabel);
}

export function get(id?: string | null): Dream | null {
  if (!id) return null;
  const dream = loadThemeData().dreams.find((item) => String(item.id) === String(id));
  return dream ? withLabel(dream) : null;
}

export function create(input?: DreamInput): Dream {
  const source = input || {};
  const rawTitle = String(source.title || '').trim();
  const content = String(source.content || '').trim();
  const title = rawTitle || '未命名梦境';
  const now = Date.now();
  const { dreams, themes } = loadThemeData();
  const themeName = cleanThemeName(source.themeName) || rawTitle || '未命名主题';
  // 手动填写了已有主题名时并入该主题，时间轴才能看到同一主题下的全部片段
  const matched = findThemeByName(themes, themeName);
  const themeId = matched ? matched.id : `theme_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const existingSegments = matched ? collectSegments(dreams, matched.id) : [];
  const previous = existingSegments[existingSegments.length - 1];

  const base: Dream = {
    id: `dream_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    content,
    summary: '',
    mood: source.mood || '平静',
    tags: Array.isArray(source.tags) ? source.tags : [],
    visibility: 'private',
    createdAt: now,
    updatedAt: now,
    themes: [],
    symbols: [],
    reading: '',
    readingSource: '',
    keywords: [],
    themeId,
    parentId: previous ? previous.id : '',
  };
  const dream = buildDream(base);
  adapter.writeDreams([dream].concat(dreams));
  sync.pushRecords('dreams', [dream]);

  if (matched) {
    const themeIndex = themes.findIndex((theme) => theme.id === matched.id);
    if (themeIndex >= 0) {
      themes[themeIndex] = { ...themes[themeIndex], updatedAt: now };
      adapter.writeThemes(themes);
      sync.pushRecords('themes', [themes[themeIndex]]);
    }
  } else {
    const theme: DreamTheme = {
      id: themeId,
      name: themeName,
      rootId: dream.id,
      createdAt: now,
      updatedAt: now,
    };
    adapter.writeThemes([theme].concat(themes));
    sync.pushRecords('themes', [theme]);
  }
  return withLabel(dream);
}

/** 在指定梦境下续写新的一段，归属同一主题 */
export function continueDream(parentId: string, input?: DreamInput): Dream | null {
  const source = input || {};
  const { dreams, themes } = loadThemeData();
  const parent = dreams.find((item) => String(item.id) === String(parentId));
  if (!parent) return null;

  const rawTitle = String(source.title || '').trim();
  const content = String(source.content || '').trim();
  const title = rawTitle || '未命名梦境';
  const now = Date.now();
  const themeId = parent.themeId || `theme_${parent.id}`;
  const base: Dream = {
    id: `dream_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    content,
    summary: '',
    mood: source.mood || '平静',
    tags: [],
    visibility: 'private',
    createdAt: now,
    updatedAt: now,
    themes: [],
    symbols: [],
    reading: '',
    readingSource: '',
    keywords: [],
    themeId,
    parentId: parent.id,
  };
  const dream = buildDream(base);
  adapter.writeDreams([dream].concat(dreams));
  sync.pushRecords('dreams', [dream]);

  const nextName = cleanThemeName(source.themeName);
  const fallbackName = nextName || cleanThemeName(rawTitle);
  const themeIndex = themes.findIndex((theme) => theme.id === themeId);
  if (themeIndex >= 0) {
    themes[themeIndex] = {
      ...themes[themeIndex],
      name:
        source.themeName === undefined
          ? themes[themeIndex].name
          : fallbackName || themes[themeIndex].name,
      updatedAt: now,
    };
    adapter.writeThemes(themes);
    sync.pushRecords('themes', [themes[themeIndex]]);
  } else {
    const theme: DreamTheme = {
      id: themeId,
      name: fallbackName || cleanThemeName(parent.title) || '未命名主题',
      rootId: parent.id,
      createdAt: parent.createdAt,
      updatedAt: now,
    };
    adapter.writeThemes([theme].concat(themes));
    sync.pushRecords('themes', [theme]);
  }
  return withLabel(dream);
}

/** 编辑一段梦：保留 id / 创建时间 / 主题归属，重新生成本地解读 */
export function update(id: string, input?: DreamInput): Dream | null {
  const source = input || {};
  const { dreams, themes } = loadThemeData();
  const index = dreams.findIndex((item) => String(item.id) === String(id));
  if (index < 0) return null;

  const current = dreams[index];
  const content = source.content === undefined ? current.content : String(source.content).trim();
  const rawTitle = source.title === undefined ? current.title : String(source.title).trim();
  const base: Dream = {
    ...current,
    title: rawTitle || '未命名梦境',
    content,
    mood: source.mood || current.mood || '平静',
    updatedAt: Date.now(),
  };
  const dream = buildDream(base);
  dreams[index] = dream;
  adapter.writeDreams(dreams);
  sync.pushRecords('dreams', [dream]);

  const nextName = cleanThemeName(source.themeName);
  const fallbackName = nextName || cleanThemeName(rawTitle);
  if (source.themeName !== undefined && dream.themeId) {
    const themeIndex = themes.findIndex((theme) => theme.id === dream.themeId);
    if (themeIndex >= 0) {
      themes[themeIndex] = {
        ...themes[themeIndex],
        name: fallbackName || themes[themeIndex].name,
        updatedAt: Date.now(),
      };
      adapter.writeThemes(themes);
      sync.pushRecords('themes', [themes[themeIndex]]);
    }
  }
  return withLabel(dream);
}

export function renameTheme(themeId: string, name: string): boolean {
  const clean = cleanThemeName(name);
  if (!clean) return false;
  const { themes } = loadThemeData();
  const index = themes.findIndex((theme) => theme.id === themeId);
  if (index < 0) return false;
  themes[index] = { ...themes[index], name: clean, updatedAt: Date.now() };
  const saved = adapter.writeThemes(themes);
  if (saved) sync.pushRecords('themes', [themes[index]]);
  return saved;
}

export function listThemes(): DreamThemeSummary[] {
  const { dreams, themes } = loadThemeData();
  const summaries: DreamThemeSummary[] = [];
  themes.forEach((theme) => {
    const segments = collectSegments(dreams, theme.id);
    if (!segments.length) return;
    summaries.push({
      ...theme,
      segments,
      segmentCount: segments.length,
      latest: segments[segments.length - 1],
    });
  });
  return summaries.sort((a, b) => b.latest.createdAt - a.latest.createdAt);
}

export function getTheme(themeId?: string | null): DreamThemeSummary | null {
  if (!themeId) return null;
  const { dreams, themes, themeAlias } = loadThemeData();
  const resolvedId = themeAlias.get(themeId) || themeId;
  const theme = themes.find((item) => item.id === resolvedId);
  if (!theme) return null;
  const segments = collectSegments(dreams, theme.id);
  if (!segments.length) return null;
  return {
    ...theme,
    segments,
    segmentCount: segments.length,
    latest: segments[segments.length - 1],
  };
}

export function getThemeForDream(dream?: Dream | null): DreamTheme | null {
  if (!dream || !dream.themeId) return null;
  const { themes, themeAlias } = loadThemeData();
  const resolvedId = themeAlias.get(dream.themeId) || dream.themeId;
  return themes.find((theme) => theme.id === resolvedId) || null;
}

export function remove(id: string): number {
  const { dreams, themes } = loadThemeData();
  const target = dreams.find((item) => String(item.id) === String(id));
  const remaining = dreams.filter((item) => String(item.id) !== String(id));
  adapter.writeDreams(remaining);
  sync.deleteRecords('dreams', [String(id)]);

  if (target && target.themeId) {
    const hasSegment = remaining.some((item) => item.themeId === target.themeId);
    if (!hasSegment) {
      adapter.writeThemes(themes.filter((theme) => theme.id !== target.themeId));
      sync.deleteRecords('themes', [target.themeId]);
    }
  }
  return remaining.length;
}

/**
 * 老数据补齐解读：只在内存里补，不落库。
 * 落库统一由启动时的 migrateLegacyData 完成，避免“打开一次结果页写一次”。
 */
export function ensureReading(id: string): Dream | null {
  const dream = get(id);
  if (!dream) return null;
  if (dream.reading) return dream;

  const built = insight.build(dream);
  const raw = Object.assign({}, dream, built, {
    keywords: dream.keywords && dream.keywords.length ? dream.keywords : built.keywords,
  }) as Dream & { care?: boolean; dateLabel?: string };
  delete raw.care;
  delete raw.dateLabel;
  return withLabel(raw);
}

export function stats(options?: KeywordStatsOptions): KeywordCount[] {
  return keywordUtil.stats(adapter.readDreams(), options);
}

export function statsByType(range?: string, limit?: number): Record<KeywordType, KeywordCount[]> {
  return keywordUtil.statsByType(adapter.readDreams(), range, limit);
}
