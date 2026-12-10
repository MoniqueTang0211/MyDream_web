/**
 * 当前会话的 userId。
 * P0 阶段只做本地存储隔离，默认游客（空字符串）；登录接入后由 auth.service 调用 setCurrentUserId。
 */
let currentUserId = '';

export function getCurrentUserId(): string {
  return currentUserId;
}

export function setCurrentUserId(userId?: string | null): void {
  currentUserId = userId ? String(userId) : '';
}

export function isGuestSession(): boolean {
  return !currentUserId;
}
