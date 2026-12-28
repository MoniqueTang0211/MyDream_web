import { beforeEach, describe, expect, it } from 'vitest';
import { setCurrentUserId } from '../adapters/session';
import * as sync from './sync.service';
import type { Dream } from './types';

function makeDream(id: string, updatedAt: number, title = id): Dream {
  return {
    id,
    title,
    content: '内容',
    summary: '内容',
    mood: '平静',
    tags: [],
    visibility: 'private',
    createdAt: updatedAt,
    updatedAt,
    themes: [],
    symbols: [],
    reading: '解读',
    readingSource: 'local',
    keywords: [],
    themeId: 'theme_1',
    parentId: '',
  };
}

function emptySnapshot() {
  return { dreams: [] as Dream[], themes: [], alarms: [], readings: [] };
}

describe('sync.service 合并规则', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
  });

  it('同 id 取更新时间较新的一条，并保留双方独有记录', () => {
    const local = {
      ...emptySnapshot(),
      dreams: [makeDream('a', 10, '本机旧'), makeDream('b', 20, '本机独有')],
    };
    const remote = {
      ...emptySnapshot(),
      dreams: [makeDream('a', 30, '云端新'), makeDream('c', 5, '云端独有')],
    };

    const merged = sync.mergeSnapshots(local, remote);
    const titles = Object.fromEntries(merged.dreams.map((item) => [item.id, item.title]));
    expect(titles).toEqual({ a: '云端新', b: '本机独有', c: '云端独有' });
  });

  it('本机记录更新时保留本机版本', () => {
    const local = { ...emptySnapshot(), dreams: [makeDream('a', 50, '本机新')] };
    const remote = { ...emptySnapshot(), dreams: [makeDream('a', 30, '云端旧')] };

    const merged = sync.mergeSnapshots(local, remote);
    expect(merged.dreams.map((item) => item.title)).toEqual(['本机新']);
  });
});

describe('sync.service 未登录降级', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
  });

  it('未登录时登录同步直接跳过', async () => {
    await expect(sync.syncAfterLogin()).resolves.toEqual({ ok: false, skipped: true });
  });

  it('未登录时推送与删除不抛错', () => {
    expect(() => sync.pushRecords('dreams', [makeDream('x', 1)])).not.toThrow();
    expect(() => sync.deleteRecords('dreams', ['x'])).not.toThrow();
  });
});
