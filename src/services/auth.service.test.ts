import { describe, expect, it } from 'vitest';
import { isAnonymousUser, isValidPassword } from './auth.service';

describe('isValidPassword', () => {
  it('接受 8 位且包含字母和数字的密码', () => {
    expect(isValidPassword('abc12345')).toBe(true);
  });

  it('接受 32 位密码', () => {
    expect(isValidPassword('a'.repeat(31) + '1')).toBe(true);
  });

  it('拒绝少于 8 位的密码', () => {
    expect(isValidPassword('abc1234')).toBe(false);
  });

  it('拒绝超过 32 位的密码', () => {
    expect(isValidPassword('a'.repeat(32) + '1')).toBe(false);
  });

  it('拒绝纯字母密码', () => {
    expect(isValidPassword('abcdefgh')).toBe(false);
  });

  it('拒绝纯数字密码', () => {
    expect(isValidPassword('12345678')).toBe(false);
  });
});

describe('isAnonymousUser', () => {
  it('空用户返回 false', () => {
    expect(isAnonymousUser(null)).toBe(false);
    expect(isAnonymousUser(undefined)).toBe(false);
  });

  it('识别显式匿名标记与登录类型', () => {
    expect(isAnonymousUser({ is_anonymous: true })).toBe(true);
    expect(isAnonymousUser({ isAnonymous: true })).toBe(true);
    expect(isAnonymousUser({ loginType: 'ANONYMOUS' })).toBe(true);
    expect(isAnonymousUser({ role: ['anonymous'] })).toBe(true);
  });

  it('识别 providers 中的 anonymous', () => {
    expect(isAnonymousUser({ uid: 'a', providers: ['anonymous'] })).toBe(true);
    expect(
      isAnonymousUser({ uid: 'a', providers: [{ provider: 'anonymous', type: 'auth' }] }),
    ).toBe(true);
  });

  it('识别线上 SDK 实测的匿名账号结构（无邮箱、name 为 anonymous）', () => {
    expect(
      isAnonymousUser({
        uid: 'Zku7HpFPig6l1kvCI80-XA',
        sub: 'Zku7HpFPig6l1kvCI80-XA',
        name: 'anonymous',
        email: '',
        providers: [{ provider: 'anonymous' }],
      }),
    ).toBe(true);
  });

  it('不误判有邮箱的正式账号，即使其昵称恰好是 anonymous', () => {
    expect(
      isAnonymousUser({ uid: 'u1', email: 'a@example.com', name: 'anonymous' }),
    ).toBe(false);
    expect(isAnonymousUser({ uid: 'u2', email: 'a@example.com', providers: ['email'] })).toBe(
      false,
    );
  });
});
