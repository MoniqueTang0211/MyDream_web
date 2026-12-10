import * as adapter from '@/adapters/local.adapter';
import * as cloud from '@/adapters/cloud.adapter';
import { migrateLegacyData } from './dream.service';
import type { Alarm, Dream, DreamTheme, TarotReading } from './types';

export type BackupData = {
  dreams: Dream[];
  themes: DreamTheme[];
  alarms: Alarm[];
  readings: TarotReading[];
};

export type BackupSummary = {
  dreams: number;
  themes: number;
  alarms: number;
  readings: number;
};

function summarize(data: BackupData): BackupSummary {
  return {
    dreams: data.dreams.length,
    themes: data.themes.length,
    alarms: data.alarms.length,
    readings: data.readings.length,
  };
}

/** 读取当前账号的本机快照（不含软删除记录） */
export function readLocalSnapshot(): BackupData {
  return {
    dreams: adapter.readDreams(),
    themes: adapter.readThemes(),
    alarms: adapter.readAlarms(),
    readings: adapter.readReadings(),
  };
}

export function localSummary(): BackupSummary {
  return summarize(readLocalSnapshot());
}

/** 把本机数据按 id 覆盖上传到云端 */
export async function uploadLocal(): Promise<BackupSummary> {
  const data = readLocalSnapshot();
  await cloud.uploadAll(data);
  return summarize(data);
}

export async function fetchCloudSnapshot(): Promise<BackupData> {
  return cloud.fetchAll();
}

/** 用云端快照覆盖本机当前账号的数据 */
export function applyCloudSnapshot(data: BackupData): BackupSummary {
  adapter.writeDreams(data.dreams);
  adapter.writeThemes(data.themes);
  adapter.writeAlarms(data.alarms);
  adapter.writeReadings(data.readings);
  migrateLegacyData();
  return summarize(data);
}
