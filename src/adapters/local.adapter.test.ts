import { beforeEach, describe, expect, it } from 'vitest';
import * as adapter from './local.adapter';
import { setCurrentUserId } from './session';
import type { Dream } from '../services/types';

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

describe('local.adapter P0 存储隔离', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
  });

  it('游客沿用旧键，登录用户使用 userId 前缀', () => {
    adapter.writeDreams([makeDream({ id: 'guest' })]);
    expect(window.localStorage.getItem('dreams')).not.toBeNull();

    setCurrentUserId('user_a');
    expect(adapter.readDreams()).toHaveLength(0);

    adapter.writeDreams([makeDream({ id: 'a' })]);
    expect(window.localStorage.getItem('user_a::dreams')).not.toBeNull();
  });

  it('不同账号的数据互不可见', () => {
    setCurrentUserId('user_a');
    adapter.writeDreams([makeDream({ id: 'a' })]);
    setCurrentUserId('user_b');
    expect(adapter.readDreams()).toHaveLength(0);

    setCurrentUserId('user_a');
    expect(adapter.readDreams().map((item) => item.id)).toEqual(['a']);
  });

  it('首次登录把游客数据复制到账号命名空间，且不覆盖账号已有数据', () => {
    adapter.writeDreams([makeDream({ id: 'guest' })]);
    adapter.writeDreamDraft('guest-draft', {
      mode: 'new',
      targetId: '',
      themeName: '',
      title: '游客草稿',
      content: '内容',
      mood: '平静',
      savedAt: 1,
    });

    setCurrentUserId('user_a');
    adapter.writeDreams([makeDream({ id: 'account' })]);

    const copied = adapter.claimGuestData('user_a');
    expect(copied).toContain('dreamDrafts');
    expect(copied).not.toContain('dreams');
    expect(adapter.readDreams().map((item) => item.id)).toEqual(['account']);
    expect(adapter.readDreamDrafts()).toHaveProperty('guest-draft');

    setCurrentUserId('');
    expect(adapter.readDreams().map((item) => item.id)).toEqual(['guest']);
  });

  it('软删除记录默认不返回，includeDeleted 可见', () => {
    adapter.writeDreams([
      makeDream({ id: 'alive', createdAt: 1 }),
      makeDream({ id: 'deleted', createdAt: 2, deletedAt: 123 }),
    ]);

    expect(adapter.readDreams().map((item) => item.id)).toEqual(['alive']);
    expect(
      adapter
        .readDreams({ includeDeleted: true })
        .map((item) => item.id)
        .sort(),
    ).toEqual(['alive', 'deleted']);
  });

  it('normalize 保留同步字段', () => {
    adapter.writeDreams([
      makeDream({ id: 'sync', userId: 'user_a', serverVersion: 7, deletedAt: 0 }),
    ]);

    const [dream] = adapter.readDreams();
    expect(dream.userId).toBe('user_a');
    expect(dream.serverVersion).toBe(7);
    expect(dream.deletedAt).toBe(0);
  });

  it('草稿也按 userId 隔离', () => {
    adapter.writeDreamDraft('draft-key', {
      mode: 'new',
      targetId: '',
      themeName: '',
      title: '草稿',
      content: '内容',
      mood: '平静',
      savedAt: 1,
    });

    expect(adapter.readDreamDrafts()).toHaveProperty('draft-key');
    setCurrentUserId('user_a');
    expect(adapter.readDreamDrafts()).toEqual({});
  });

  it('清除本地数据会清掉旧键和所有账号的隔离键', () => {
    adapter.writeDreams([makeDream({ id: 'guest' })]);
    setCurrentUserId('user_a');
    adapter.writeDreams([makeDream({ id: 'a' })]);
    setCurrentUserId('user_b');
    adapter.writeAlarms([
      {
        id: 'alarm_1',
        label: '',
        bedTime: '23:00',
        wakeTime: '07:00',
        selectedDays: [true, true, true, true, true, false, false],
        ringtone: 'default',
        enabled: true,
        createdAt: 1,
        updatedAt: 1,
      },
    ]);

    adapter.clearLocalData();
    expect(window.localStorage.length).toBe(0);
  });

  it('导览标记全局一份，不随账号隔离也不随清除数据删除', () => {
    expect(adapter.readTourSeen()).toBe(false);

    adapter.writeTourSeen();
    expect(adapter.readTourSeen()).toBe(true);

    setCurrentUserId('user_a');
    expect(adapter.readTourSeen()).toBe(true);

    adapter.writeDreams([makeDream({ id: 'a' })]);
    adapter.clearLocalData();
    expect(adapter.readTourSeen()).toBe(true);
  });

  it('旧版单条闹钟只迁移给游客', () => {
    window.localStorage.setItem('alarm', JSON.stringify({ bedTime: '23:00', wakeTime: '07:00' }));
    expect(adapter.readAlarms()).toHaveLength(1);

    window.localStorage.clear();
    window.localStorage.setItem('alarm', JSON.stringify({ bedTime: '23:00', wakeTime: '07:00' }));
    setCurrentUserId('user_a');
    expect(adapter.readAlarms()).toHaveLength(0);
  });
});
