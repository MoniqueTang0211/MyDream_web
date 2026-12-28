import { readTourSeen, writeTourSeen } from '../adapters/local.adapter';

/** 是否已经看过首次进入导览 */
export function hasSeenTour(): boolean {
  return readTourSeen();
}

/** 记录导览已看过；写入失败时静默忽略，下次访问会再次展示 */
export function markTourSeen(): void {
  writeTourSeen();
}
