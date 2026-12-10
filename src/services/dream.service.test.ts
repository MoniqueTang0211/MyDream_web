import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('ensureReading 只补内存，不写库', () => {
    adapter.writeDreams([makeLegacyDream()]);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    const dream = dreamService.ensureReading('dream_legacy');
    expect(dream?.reading).toBeTruthy();
    expect(setItem).not.toHaveBeenCalled();
  });
});
