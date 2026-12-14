import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCurrentUserId } from '../adapters/session';
import * as profile from './profile.service';

describe('profile.service 昵称', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('游客与未设置昵称时使用默认称呼', () => {
    expect(profile.getDisplayName()).toBe('梦境旅人');
    setCurrentUserId('user_a');
    expect(profile.getDisplayName()).toBe('梦境旅人');
  });

  it('首次昵称不占用修改次数，30 天内最多再改两次', () => {
    setCurrentUserId('user_a');
    expect(profile.saveInitialName('小梦')).toBe(true);
    expect(profile.getDisplayName()).toBe('小梦');
    expect(profile.getNameState().remaining).toBe(2);

    expect(profile.updateName('小梦的梦').ok).toBe(true);
    expect(profile.getNameState().remaining).toBe(1);

    expect(profile.updateName('梦旅人').ok).toBe(true);
    expect(profile.getNameState().remaining).toBe(0);

    const blocked = profile.updateName('第三次修改');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('30 天');
    expect(profile.getDisplayName()).toBe('梦旅人');
  });

  it('超过 30 天后恢复修改次数', () => {
    setCurrentUserId('user_b');
    profile.saveInitialName('阿梦');
    profile.updateName('阿梦一');
    profile.updateName('阿梦二');
    expect(profile.updateName('阿梦三').ok).toBe(false);

    vi.setSystemTime(new Date('2026-02-01T10:00:00Z'));
    expect(profile.getNameState().remaining).toBe(2);
    expect(profile.updateName('阿梦三').ok).toBe(true);
  });

  it('昵称按账号隔离，校验空值与长度', () => {
    setCurrentUserId('user_c');
    profile.saveInitialName('账号C');
    setCurrentUserId('user_d');
    expect(profile.getDisplayName()).toBe('梦境旅人');
    expect(profile.updateName('   ').ok).toBe(false);
    expect(profile.updateName('1234567890123').ok).toBe(false);
  });
});
