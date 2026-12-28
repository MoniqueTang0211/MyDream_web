/**
 * 用户昵称：登录后展示在「我的」与首页问候里。
 * 资料按 userId 隔离保存在本机，修改频率限制也在这层统一判断。
 */
import * as adapter from '../adapters/local.adapter';
import { getCurrentUserId } from '../adapters/session';
import { setAuthProfileName } from './auth.service';
import type { UserProfile } from './types';

export const DEFAULT_DISPLAY_NAME = '梦境旅人';
export const NAME_MAX_LENGTH = 12;
export const CHANGE_LIMIT = 2;
export const CHANGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type NameState = {
  /** 当前周期剩余可修改次数 */
  remaining: number;
  /** 0 表示现在可以修改；否则为下次可修改的时间戳 */
  nextAvailableAt: number;
  /** 当前周期已修改次数 */
  used: number;
};

export type NameChangeResult = {
  ok: boolean;
  error?: string;
  state: NameState;
};

export function normalizeName(input: string): string {
  return String(input || '')
    .trim()
    .replace(/\s+/g, ' ');
}

/** 返回错误文案；空字符串表示通过 */
export function validateName(input: string): string {
  const name = normalizeName(input);
  if (!name) return '请输入昵称';
  if (name.length > NAME_MAX_LENGTH) return `昵称最多 ${NAME_MAX_LENGTH} 个字符`;
  return '';
}

function recentChanges(profile: UserProfile | null): number[] {
  const now = Date.now();
  return (profile?.nameChanges || []).filter((time) => now - time < CHANGE_WINDOW_MS);
}

/** 游客或未设置昵称时回退到默认称呼 */
export function getDisplayName(): string {
  if (!getCurrentUserId()) return DEFAULT_DISPLAY_NAME;
  return adapter.readUserProfile()?.name || DEFAULT_DISPLAY_NAME;
}

export function hasName(): boolean {
  if (!getCurrentUserId()) return false;
  return Boolean(adapter.readUserProfile()?.name);
}

export function getNameState(): NameState {
  const recent = recentChanges(adapter.readUserProfile());
  const remaining = Math.max(0, CHANGE_LIMIT - recent.length);
  return {
    remaining,
    used: recent.length,
    nextAvailableAt: remaining > 0 ? 0 : recent[0] + CHANGE_WINDOW_MS,
  };
}

/** 注册后的首次设置不占用修改次数 */
export function saveInitialName(input: string): boolean {
  if (!getCurrentUserId() || validateName(input)) return false;
  if (adapter.readUserProfile()?.name) return false;

  const name = normalizeName(input);
  const saved = adapter.writeUserProfile({
    name,
    nameChanges: [],
    updatedAt: Date.now(),
  });
  if (saved) void setAuthProfileName(name);
  return saved;
}

export function updateName(input: string): NameChangeResult {
  const state = getNameState();

  if (!getCurrentUserId()) {
    return { ok: false, error: '登录后才能修改昵称', state };
  }

  const invalid = validateName(input);
  if (invalid) return { ok: false, error: invalid, state };

  const profile = adapter.readUserProfile();
  const name = normalizeName(input);
  if (profile?.name === name) {
    return { ok: false, error: '新昵称与当前昵称相同', state };
  }

  // 从未设置过昵称时按首次设置处理，不消耗修改次数
  const isInitial = !profile?.name;
  if (!isInitial && state.remaining <= 0) {
    const date = new Date(state.nextAvailableAt).toLocaleDateString('zh-CN', {
      month: 'long',
      day: 'numeric',
    });
    return {
      ok: false,
      error: `每 30 天最多修改 ${CHANGE_LIMIT} 次，${date}后可再次修改`,
      state,
    };
  }

  const saved = adapter.writeUserProfile({
    name,
    nameChanges: isInitial ? [] : [...recentChanges(profile), Date.now()],
    updatedAt: Date.now(),
  });

  if (!saved) {
    return { ok: false, error: '昵称保存失败，请稍后重试', state };
  }

  void setAuthProfileName(name);
  return { ok: true, state: getNameState() };
}
