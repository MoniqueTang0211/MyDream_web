import { beforeEach, describe, expect, it } from 'vitest';
import * as adapter from '../adapters/local.adapter';
import { setCurrentUserId } from '../adapters/session';
import * as backup from './backup.service';
import type { Dream } from './types';

function makeDream(overrides: Partial<Dream> = {}): Dream {
  const createdAt = overrides.createdAt ?? 1;
  return {
    id: 'dream_1',
    title: '测试梦',
    content: '内容',
    summary: '内容',
    mood: '平静',
    tags: [],
    visibility: 'private',
    createdAt,
    updatedAt: createdAt,
    themes: [],
    symbols: [],
    reading: '解读',
    readingSource: 'local',
    keywords: [],
    themeId: 'theme_1',
    parentId: '',
    ...overrides,
  };
}

describe('backup.service 本地快照', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
  });

  it('localSummary 统计当前账号的本机数据', () => {
    adapter.writeDreams([makeDream({ id: 'd1' }), makeDream({ id: 'd2', createdAt: 2 })]);

    const summary = backup.localSummary();
    expect(summary.dreams).toBe(2);
  });

  it('applyCloudSnapshot 用云端数据覆盖本机', () => {
    adapter.writeDreams([makeDream({ id: 'local' })]);

    const result = backup.applyCloudSnapshot({
      dreams: [makeDream({ id: 'cloud' })],
      themes: [],
      alarms: [],
      readings: [],
    });

    expect(result.dreams).toBe(1);
    expect(adapter.readDreams().map((item) => item.id)).toEqual(['cloud']);
  });

  it('快照按 userId 隔离', () => {
    adapter.writeDreams([makeDream({ id: 'guest' })]);
    setCurrentUserId('user_a');

    expect(backup.localSummary().dreams).toBe(0);
  });
});
