/**
 * 设备震动：不支持或调用失败时返回 false，不抛错。
 */

const DEFAULT_PATTERN = 200;

export function vibrate(pattern: number | number[] = DEFAULT_PATTERN): boolean {
  if (typeof navigator === 'undefined') return false;
  if (!('vibrate' in navigator) || typeof navigator.vibrate !== 'function') return false;

  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}
