import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as adapter from '../adapters/local.adapter';
import { setCurrentUserId } from '../adapters/session';
import * as dreamService from './dream.service';
import type { Dream } from './types';

function makeLegacyDream(): Dream {
  return {
    id: 'dream_legacy',
    title: '旧梦',
    content: '一段没有主题和解读的旧数据',
    summary: '',
    mood: '平静',
    tags: [],
    visibility: 'private',
    createdAt: 1,
    updatedAt: 1,
    themes: [],
    symbols: [],
    reading: '',
    readingSource: '',
    keywords: [],
    themeId: '',
    parentId: '',
  };
}

describe('dream.service 读路径与迁移', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
    vi.restoreAllMocks();
  });

  it('list 只读，不触发写库', () => {
    adapter.writeDreams([makeLegacyDream()]);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    expect(dreamService.list()).toHaveLength(1);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('migrateLegacyData 补齐 themeId 与解读，且幂等', () => {
    adapter.writeDreams([makeLegacyDream()]);

    expect(dreamService.migrateLegacyData()).toBe(true);
    const [migrated] = adapter.readDreams();
    expect(migrated.themeId).toBeTruthy();
    expect(migrated.reading).toBeTruthy();

    expect(dreamService.migrateLegacyData()).toBe(false);
  });

  it('migrateLegacyData 会为旧梦境补齐新收录的意象关键词', () => {
    adapter.writeDreams([
      {
        ...makeLegacyDream(),
        content: '梦里小羊一直跟着我',
        reading: '旧版解读',
        readingSource: 'local',
        symbols: [],
        themes: ['平静'],
        keywords: [],
      },
    ]);

    expect(dreamService.migrateLegacyData()).toBe(true);
    const [migrated] = adapter.readDreams();
    expect(migrated.keywords.map((item) => item.word)).toContain('小羊');
  });

  it('ensureReading 只补内存，不写库', () => {
    adapter.writeDreams([makeLegacyDream()]);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    const dream = dreamService.ensureReading('dream_legacy');
    expect(dream?.reading).toBeTruthy();
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('dream.service 梦主题时间轴', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
    vi.restoreAllMocks();
    // 让每次创建的时间戳递增，避免同一毫秒内排序不稳定
    let tick = 1797000000000;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      tick += 1000;
      return tick;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('新建时填写已有主题名，会并入同一主题并保留全部片段', () => {
    const first = dreamService.create({
      title: '糖果梦',
      content: '在糖果屋吃糖',
      mood: '喜悦',
      themeName: '糖果',
    });
    const second = dreamService.create({
      title: '糖果篇',
      content: '又梦见糖果',
      mood: '喜悦',
      themeName: '糖果',
    });

    expect(second.themeId).toBe(first.themeId);
    const theme = dreamService.getTheme(second.themeId);
    expect(theme?.segments.map((item) => item.title)).toEqual(['糖果梦', '糖果篇']);
    expect(dreamService.listThemes()).toHaveLength(1);
  });

  it('三条梦境都提到小羊时，关键词统计计为 3 次', () => {
    const samples = ['梦里小羊一直跟着我', '草地上有一只小羊', '我抱着小羊睡着了'];
    samples.forEach((content, index) => {
      dreamService.create({ title: `小羊梦${index + 1}`, content, mood: '平静' });
    });

    const stats = dreamService.statsByType('all', 5);
    const sheep = stats.object.find((item) => item.word === '小羊');
    expect(sheep?.count).toBe(3);
  });

  it('同名主题会合并到最早创建的主题，旧 themeId 仍能查到全部片段', () => {
    const first = dreamService.create({
      title: '糖果梦',
      content: '在糖果屋吃糖',
      themeName: '糖果',
    });
    const second = dreamService.create({
      title: '糖果篇',
      content: '又梦见糖果',
      themeName: '其他',
    });
    // 模拟旧版本遗留：同一主题名被拆成两个 themeId
    const origin = adapter.readThemes().find((theme) => theme.id === first.themeId)!;
    const dreams = adapter.readDreams().map((dream) =>
      dream.id === second.id ? { ...dream, themeId: 'theme_duplicated' } : dream,
    );
    adapter.writeDreams(dreams);
    adapter.writeThemes([
      origin,
      { ...origin, id: 'theme_duplicated', createdAt: origin.createdAt + 1000 },
    ]);

    const theme = dreamService.getTheme('theme_duplicated');
    expect(theme?.id).toBe(first.themeId);
    expect(theme?.segments.map((item) => item.title)).toEqual(['糖果梦', '糖果篇']);
    expect(dreamService.listThemes()).toHaveLength(1);
  });
});
