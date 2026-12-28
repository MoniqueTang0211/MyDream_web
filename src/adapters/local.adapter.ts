/**
 * 本地存储适配器：唯一直接访问 localStorage 的地方。
 * 后续切换 CloudBase 时，实现同名接口即可，页面与 service 不动。
 *
 * 迁移说明：4 处 wx.*StorageSync 改为 localStorage，
 * 数据统一用 JSON 序列化/反序列化，导出的接口名与签名保持不变。
 */
import * as alarmConfig from '../config/alarm';
import { getCurrentUserId, isGuestSession } from './session';
import type {
  Alarm,
  Dream,
  DreamDraft,
  DreamTheme,
  Keyword,
  QuotaRecord,
  TarotInterpretation,
  TarotReading,
  TarotSelection,
  UserProfile,
} from '../services/types';

export const STORAGE_KEYS = {
  dreams: 'dreams',
  themes: 'dreamThemes',
  drafts: 'dreamDrafts',
  readings: 'tarotReadings',
  quota: 'dreamCardQuota',
  profile: 'userProfile',
  alarms: alarmConfig.STORAGE_KEY,
  // 旧版单条闹钟，仅用于首次迁移与清除，新数据不再写入
  alarm: alarmConfig.LEGACY_STORAGE_KEY,
} as const;

const MAX_DREAMS = 500;
const MAX_READINGS = 100;
const MAX_THEMES = 200;

/** 读取选项：同步引擎需要看到软删除墓碑，页面默认看不到 */
export type ReadOptions = { includeDeleted?: boolean };

/**
 * 存储键按 userId 隔离：游客沿用旧键，登录用户使用 `${userId}::${base}`。
 * 游客不做改名迁移，避免现有数据“换前缀后消失”。
 */
function scopeKey(base: string): string {
  const userId = getCurrentUserId();
  return userId ? `${userId}::${base}` : base;
}

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '' || raw === null) return fallback;
    const value = JSON.parse(raw) as unknown;
    if (value === '' || value === undefined || value === null) return fallback;
    return value as T;
  } catch (error) {
    console.error(`[storage] read ${key} failed`, error);
    return fallback;
  }
}

function safeSet(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`[storage] write ${key} failed`, error);
    return false;
  }
}

function safeRemove(key: string): boolean {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.error(`[storage] remove ${key} failed`, error);
    return false;
  }
}

function truncate(text: unknown, length: number): string {
  const source = String(text || '').trim();
  if (source.length <= length) return source;
  return `${source.slice(0, length)}…`;
}

/** 兼容旧数据里的 "11 月 23 日" / "刚刚" */
function parseLegacyDate(value: unknown): number {
  if (!value || typeof value !== 'string') return 0;
  // "刚刚" 无法还原具体时间，交给 id 时间戳或当前时间兜底，避免每次读取都变新
  if (value.indexOf('刚刚') >= 0) return 0;
  const matched = value.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!matched) return 0;

  const now = new Date();
  let year = now.getFullYear();
  let time = new Date(year, Number(matched[1]) - 1, Number(matched[2])).getTime();
  if (time > Date.now() + 24 * 60 * 60 * 1000) {
    year -= 1;
    time = new Date(year, Number(matched[1]) - 1, Number(matched[2])).getTime();
  }
  return time;
}

function normalizeKeywordList(list: unknown): Keyword[] {
  if (!Array.isArray(list)) return [];
  const seen: Record<string, boolean> = {};
  return (list as Array<Record<string, unknown>>)
    .filter((item) => item && item.word)
    .filter((item) => {
      const word = String(item.word);
      if (seen[word]) return false;
      seen[word] = true;
      return true;
    })
    .slice(0, 12)
    .map(
      (item): Keyword => ({
        word: String(item.word),
        type: item.type === 'object' || item.type === 'person' ? item.type : 'scene',
      }),
    );
}

export function normalizeDream(raw: unknown): Dream {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const content = (source.content as string) || (source.summary as string) || '';
  const legacyId = typeof source.id === 'number' ? source.id : 0;
  const createdAt =
    (source.createdAt as number) ||
    parseLegacyDate(source.date) ||
    (legacyId > 1000000000000 ? legacyId : Date.now());

  return {
    id: (source.id as string) || `dream_${createdAt}_${Math.random().toString(36).slice(2, 6)}`,
    title: (source.title as string) || '未命名梦境',
    content,
    summary: (source.summary as string) || truncate(content, 48),
    mood: (source.mood as string) || '平静',
    tags: Array.isArray(source.tags) ? (source.tags as string[]).slice(0, 6) : [],
    visibility: (source.visibility as string) || 'private',
    createdAt,
    updatedAt: (source.updatedAt as number) || createdAt,
    themes: Array.isArray(source.themes) ? (source.themes as string[]).slice(0, 3) : [],
    symbols: Array.isArray(source.symbols) ? (source.symbols as string[]).slice(0, 8) : [],
    reading: (source.reading as string) || '',
    readingSource: (source.readingSource as string) || '',
    keywords: normalizeKeywordList(source.keywords),
    themeId: (source.themeId as string) || '',
    parentId: (source.parentId as string) || '',
    userId: (source.userId as string) || '',
    serverVersion: Number(source.serverVersion) || 0,
    deletedAt: Number(source.deletedAt) || 0,
  };
}

function readDreamsRaw(): Dream[] {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.dreams), []);
  if (!Array.isArray(raw)) return [];

  return raw
    .map(normalizeDream)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_DREAMS);
}

export function readDreams(options?: ReadOptions): Dream[] {
  const list = readDreamsRaw();
  return options && options.includeDeleted ? list : list.filter((item) => !item.deletedAt);
}

export function writeDreams(list: Dream[]): boolean {
  const safeList = Array.isArray(list) ? list.slice(0, MAX_DREAMS) : [];
  return safeSet(scopeKey(STORAGE_KEYS.dreams), safeList);
}

function normalizeTheme(raw: unknown, index?: number): DreamTheme {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const createdAt = Number(source.createdAt) || Date.now();
  return {
    id: String(source.id || `theme_${createdAt}_${index || 0}`),
    name: String(source.name || '').trim().slice(0, 20) || '未命名主题',
    rootId: String(source.rootId || ''),
    createdAt,
    updatedAt: Number(source.updatedAt) || createdAt,
    userId: (source.userId as string) || '',
    serverVersion: Number(source.serverVersion) || 0,
    deletedAt: Number(source.deletedAt) || 0,
  };
}

function readThemesRaw(): DreamTheme[] {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.themes), []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index) => normalizeTheme(item, index))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_THEMES);
}

export function readThemes(options?: ReadOptions): DreamTheme[] {
  const list = readThemesRaw();
  return options && options.includeDeleted ? list : list.filter((item) => !item.deletedAt);
}

export function writeThemes(list: DreamTheme[]): boolean {
  const safeList = Array.isArray(list) ? list.slice(0, MAX_THEMES).map((item, index) => normalizeTheme(item, index)) : [];
  return safeSet(scopeKey(STORAGE_KEYS.themes), safeList);
}

/** 分层解读归一化：结构不完整时返回 null，由 service 侧按需重建，避免页面白屏 */
function normalizeInterpretation(raw: unknown): TarotInterpretation | null {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!source || !Array.isArray(source.cards)) return null;

  const cards = (source.cards as Array<Record<string, unknown>>)
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({
      positionLabel: String(item.positionLabel || `第 ${index + 1} 张`),
      cardId: String(item.cardId || ''),
      name: String(item.name || ''),
      keywords: Array.isArray(item.keywords) ? (item.keywords as unknown[]).slice(0, 3).map(String) : [],
      text: String(item.text || ''),
      caution: String(item.caution || ''),
    }));

  if (!cards.length) return null;

  return {
    lead: String(source.lead || ''),
    cards,
    closing: String(source.closing || ''),
  };
}

function normalizeReading(raw: unknown): TarotReading {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const createdAt = (source.createdAt as number) || Date.now();
  return {
    id: (source.id as string) || `reading_${createdAt}`,
    spreadId: (source.spreadId as string) || 'one',
    topic: String(source.topic || ''),
    cards: Array.isArray(source.cards)
      ? (source.cards as Array<Record<string, unknown>>).map(
          (card, index): TarotSelection => ({
            cardId: card.cardId as string,
            position: (card.position as number) || index,
            positionLabel: (card.positionLabel as string) || `第 ${index + 1} 张`,
            reversed: !!card.reversed,
          }),
        )
      : [],
    summary: (source.summary as string) || '',
    reading: normalizeInterpretation(source.reading),
    readingSource: source.readingSource === 'ai' ? 'ai' : 'local',
    readingVersion: Number(source.readingVersion) || 1,
    readingKey: String(source.readingKey || ''),
    readingAt: Number(source.readingAt) || createdAt,
    createdAt,
    userId: (source.userId as string) || '',
    serverVersion: Number(source.serverVersion) || 0,
    deletedAt: Number(source.deletedAt) || 0,
  };
}

function readReadingsRaw(): TarotReading[] {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.readings), []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeReading)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_READINGS);
}

export function readReadings(options?: ReadOptions): TarotReading[] {
  const list = readReadingsRaw();
  return options && options.includeDeleted ? list : list.filter((item) => !item.deletedAt);
}

export function writeReadings(list: TarotReading[]): boolean {
  const safeList = Array.isArray(list) ? list.slice(0, MAX_READINGS) : [];
  return safeSet(scopeKey(STORAGE_KEYS.readings), safeList);
}

export function readQuota(): QuotaRecord | null {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.quota), null);
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  // 旧数据用 weekKey 字段，这里只认 key，旧记录自动失效并回到满额
  const key = (source.key as string) || '';
  if (!key) return null;
  return {
    key,
    used: Number(source.used) || 0,
  };
}

export function writeQuota(quota: QuotaRecord): boolean {
  return safeSet(scopeKey(STORAGE_KEYS.quota), {
    key: quota.key || '',
    used: Number(quota.used) || 0,
  });
}

/** 昵称最多 12 个字符，与页面输入框限制保持一致 */
const MAX_NAME_LENGTH = 12;

function normalizeUserProfile(raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const name = typeof source.name === 'string' ? source.name.trim().slice(0, MAX_NAME_LENGTH) : '';
  const nameChanges = Array.isArray(source.nameChanges)
    ? (source.nameChanges as unknown[])
        .map((item) => Number(item))
        .filter((item) => Number.isFinite(item) && item > 0)
    : [];

  if (!name) return null;
  return {
    name,
    nameChanges,
    updatedAt: Number(source.updatedAt) || 0,
  };
}

export function readUserProfile(): UserProfile | null {
  return normalizeUserProfile(safeGet<unknown>(scopeKey(STORAGE_KEYS.profile), null));
}

export function writeUserProfile(profile: UserProfile): boolean {
  return safeSet(scopeKey(STORAGE_KEYS.profile), {
    name: profile.name,
    nameChanges: profile.nameChanges,
    updatedAt: profile.updatedAt,
  });
}

/** 首次启动页标记：全局一份、不随账号隔离，也不在清除数据范围内 */
const SPLASH_SEEN_KEY = 'dreamSplashSeen';

export function readSplashSeen(): boolean {
  return safeGet<boolean>(SPLASH_SEEN_KEY, false) === true;
}

export function writeSplashSeen(): boolean {
  return safeSet(SPLASH_SEEN_KEY, true);
}

/** 首次进入导览标记：全局一份、不随账号隔离，也不在清除数据范围内 */
const TOUR_SEEN_KEY = 'dreamTourSeen';

export function readTourSeen(): boolean {
  return safeGet<boolean>(TOUR_SEEN_KEY, false) === true;
}

export function writeTourSeen(): boolean {
  return safeSet(TOUR_SEEN_KEY, true);
}

/** 时间归一化为 HH:mm，非法值回退 */
function normalizeAlarmTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const matched = value.trim().match(alarmConfig.TIME_PATTERN);
  if (!matched) return fallback;
  return `${matched[1].padStart(2, '0')}:${matched[2]}`;
}

export function normalizeAlarm(raw: unknown, index?: number): Alarm {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const createdAt = Number(source.createdAt) || Date.now();
  const selectedDays =
    Array.isArray(source.selectedDays) && source.selectedDays.length === 7
      ? (source.selectedDays as unknown[]).map(Boolean)
      : alarmConfig.DEFAULT_ALARM.selectedDays.slice();

  return {
    id: String(source.id || `alarm_${createdAt}_${index || 0}`),
    label: typeof source.label === 'string' ? source.label.slice(0, 12) : '',
    bedTime: normalizeAlarmTime(source.bedTime, alarmConfig.DEFAULT_ALARM.bedTime),
    wakeTime: normalizeAlarmTime(source.wakeTime, alarmConfig.DEFAULT_ALARM.wakeTime),
    selectedDays,
    ringtone: alarmConfig.hasRingtone(source.ringtone)
      ? (source.ringtone as string)
      : alarmConfig.DEFAULT_ALARM.ringtone,
    enabled:
      typeof source.enabled === 'boolean' ? source.enabled : alarmConfig.DEFAULT_ALARM.enabled,
    createdAt,
    updatedAt: Number(source.updatedAt) || createdAt,
    userId: (source.userId as string) || '',
    serverVersion: Number(source.serverVersion) || 0,
    deletedAt: Number(source.deletedAt) || 0,
  };
}

function normalizeAlarmList(raw: unknown): Alarm[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, alarmConfig.MAX_ALARMS)
    .map((item, index) => normalizeAlarm(item, index));
}

export function readAlarms(options?: ReadOptions): Alarm[] {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.alarms), null);

  // alarms 已存在（含空数组）时直接读取，保证用户清空后不会再次迁出旧数据
  if (Array.isArray(raw)) {
    const list = normalizeAlarmList(raw);
    return options && options.includeDeleted ? list : list.filter((item) => !item.deletedAt);
  }

  // 旧版单条闹钟只属于游客，避免把上一个账号的设置带进新账号
  if (!isGuestSession()) return [];

  const legacy = safeGet<unknown>(STORAGE_KEYS.alarm, null);
  if (!legacy || typeof legacy !== 'object') return [];

  const createdAt = Date.now();
  const migrated = normalizeAlarm(
    Object.assign({}, legacy, {
      id: `alarm_${createdAt}_legacy`,
      label: '',
      enabled: true,
      createdAt,
      updatedAt: createdAt,
    }),
    0,
  );

  // 只有迁移落盘成功才删除旧键，避免写入失败时丢失原有设置
  if (writeAlarms([migrated])) {
    safeRemove(STORAGE_KEYS.alarm);
  }
  return [migrated];
}

export function writeAlarms(list: Alarm[]): boolean {
  return safeSet(scopeKey(STORAGE_KEYS.alarms), normalizeAlarmList(list));
}

/** 兼容旧接口：返回第一条闹钟，无数据时返回默认值 */
export function readAlarm(): Alarm {
  const alarms = readAlarms();
  return alarms[0] || normalizeAlarm(null);
}

/** 兼容旧接口：有数据时更新第一条，无数据时新建一条 */
export function writeAlarm(alarm: Partial<Alarm> | null): boolean {
  const alarms = readAlarms();
  if (!alarms.length) return writeAlarms([normalizeAlarm(alarm, 0)]);

  const next = alarms.slice();
  next[0] = Object.assign({}, next[0], alarm, { id: next[0].id });
  return writeAlarms(next);
}

export function readDreamDrafts(): Record<string, DreamDraft> {
  const raw = safeGet<unknown>(scopeKey(STORAGE_KEYS.drafts), {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};

  const result: Record<string, DreamDraft> = {};
  Object.keys(raw as Record<string, unknown>).forEach((key) => {
    const source = (raw as Record<string, unknown>)[key];
    if (!source || typeof source !== 'object') return;
    const item = source as Record<string, unknown>;
    result[key] = {
      mode: item.mode === 'edit' || item.mode === 'continue' ? item.mode : 'new',
      targetId: String(item.targetId || ''),
      themeName: String(item.themeName || ''),
      title: String(item.title || ''),
      content: String(item.content || ''),
      mood: String(item.mood || '平静'),
      savedAt: Number(item.savedAt) || 0,
    };
  });
  return result;
}

export function writeDreamDraft(key: string, draft: DreamDraft): boolean {
  const drafts = readDreamDrafts();
  drafts[key] = draft;
  return safeSet(scopeKey(STORAGE_KEYS.drafts), drafts);
}

export function clearDreamDraft(key: string): boolean {
  const drafts = readDreamDrafts();
  delete drafts[key];
  return safeSet(scopeKey(STORAGE_KEYS.drafts), drafts);
}

const MANAGED_BASES: string[] = (Object.keys(STORAGE_KEYS) as Array<keyof typeof STORAGE_KEYS>).map(
  (name) => STORAGE_KEYS[name],
);

/** 识别旧键与 `${userId}::base` 形式的隔离键 */
function managedBaseOf(key: string): string | null {
  const separator = key.indexOf('::');
  const base = separator >= 0 ? key.slice(separator + 2) : key;
  return MANAGED_BASES.indexOf(base) >= 0 ? base : null;
}

/**
 * 首次登录时把游客数据复制到账号命名空间。
 * 目标命名空间已有数据时不覆盖；真正的双向合并留给后续同步阶段。
 */
export function claimGuestData(userId: string): string[] {
  if (!userId) return [];
  const copied: string[] = [];
  MANAGED_BASES.forEach((base) => {
    // 旧版单条闹钟由 readAlarms 迁移到 alarms 后再复制
    if (base === STORAGE_KEYS.alarm) return;
    const targetKey = `${userId}::${base}`;
    if (window.localStorage.getItem(targetKey) !== null) return;
    const value = safeGet<unknown>(base, null);
    if (value === null) return;
    if (safeSet(targetKey, value)) copied.push(base);
  });
  return copied;
}

/**
 * 清除本机所有账号的本地数据（旧键 + 各 userId 隔离键）。
 * 隐私页的承诺是“清除本机浏览器保存的全部数据”，所以这里不做单账号限制。
 */
export function clearLocalData(): string[] {
  const keys: string[] = [];
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key) keys.push(key);
    }
  } catch (error) {
    console.error('[storage] list keys failed', error);
  }

  const removed: string[] = [];
  keys.forEach((key) => {
    const base = managedBaseOf(key);
    if (!base) return;
    if (safeRemove(key)) removed.push(base);
  });
  return Array.from(new Set(removed));
}
