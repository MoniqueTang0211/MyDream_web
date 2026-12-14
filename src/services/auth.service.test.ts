import { describe, expect, it } from 'vitest';
import { isValidPassword } from './auth.service';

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
