/**
 * 云端自动同步：
 * - 登录后拉取云端快照，按 id 合并到本机（updatedAt 新者优先），再回传合并结果
 * - 保存/删除时把单条记录增量同步到云端
 * 未登录或云开发未配置时静默跳过，不抛错、不阻塞页面。
 */
import * as adapter from '../adapters/local.adapter';
import { getCurrentUserId } from '../adapters/session';
import type { Alarm, Dream, DreamTheme, TarotReading } from './types';

export type SyncCollection = 'dreams' | 'themes' | 'alarms' | 'readings';

export type SyncSnapshot = {
  dreams: Dream[];
  themes: DreamTheme[];
  alarms: Alarm[];
  readings: TarotReading[];
};

export type SyncResult = {
  ok: boolean;
  /** 未登录时跳过同步 */
  skipped?: boolean;
};

type SyncItem = {
  id: string;
  updatedAt?: number;
  createdAt?: number;
};

function itemTime(item: SyncItem): number {
  return Number(item.updatedAt || item.createdAt) || 0;
}

/** 同 id 取更新时间较新的一条，并保留只存在于本机的记录 */
function mergeList<T extends SyncItem>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  local.forEach((item) => map.set(item.id, item));
  remote.forEach((item) => {
    const current = map.get(item.id);
    if (!current || itemTime(item) > itemTime(current)) map.set(item.id, item);
  });
  return Array.from(map.values());
}

export function mergeSnapshots(local: SyncSnapshot, remote: SyncSnapshot): SyncSnapshot {
  return {
    dreams: mergeList(local.dreams, remote.dreams),
    themes: mergeList(local.themes, remote.themes),
    alarms: mergeList(local.alarms, remote.alarms),
    readings: mergeList(local.readings, remote.readings),
  };
}

function readLocal(): SyncSnapshot {
  return {
    dreams: adapter.readDreams(),
    themes: adapter.readThemes(),
    alarms: adapter.readAlarms(),
    readings: adapter.readReadings(),
  };
}

function writeLocal(data: SyncSnapshot): void {
  adapter.writeDreams(data.dreams);
  adapter.writeThemes(data.themes);
  adapter.writeAlarms(data.alarms);
  adapter.writeReadings(data.readings);
}

let loginSync: Promise<SyncResult> | null = null;

/**
 * 登录后同步：拉取云端 → 与本机合并 → 写回本机 → 迁移旧数据 → 回传合并结果。
 * 云端读取失败时保持本机数据不变，静默返回失败。
 */
export function syncAfterLogin(): Promise<SyncResult> {
  if (!getCurrentUserId()) return Promise.resolve({ ok: false, skipped: true });
  if (loginSync) return loginSync;

  loginSync = (async (): Promise<SyncResult> => {
    try {
      const cloud = await import('../adapters/cloud.adapter');
      const remote = await cloud.fetchAll();
      const merged = mergeSnapshots(readLocal(), remote);
      writeLocal(merged);

      const { migrateLegacyData } = await import('./dream.service');
      migrateLegacyData();

      await cloud.uploadAll(readLocal());
      return { ok: true };
    } catch {
      return { ok: false };
    } finally {
      loginSync = null;
    }
  })();

  return loginSync;
}

let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): void {
  if (!getCurrentUserId()) return;
  queue = queue
    .catch(() => undefined)
    .then(task)
    .catch(() => undefined);
}

/** 保存后增量上传；未登录时静默跳过 */
export function pushRecords(collection: SyncCollection, items: object[]): void {
  if (!items.length) return;
  enqueue(async () => {
    const cloud = await import('../adapters/cloud.adapter');
    await cloud.upsertRecords(collection, items);
  });
}

/** 删除后同步清理云端记录；未登录时静默跳过 */
export function deleteRecords(collection: SyncCollection, ids: string[]): void {
  if (!ids.length) return;
  enqueue(async () => {
    const cloud = await import('../adapters/cloud.adapter');
    await cloud.deleteRecords(collection, ids);
  });
}
