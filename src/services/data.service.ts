/**
 * 本地数据管理：隐私页的「清除本地数据」与记录页草稿都走这里。
 */
import * as adapter from '../adapters/local.adapter';
import type { DreamDraft } from './types';

export function clearLocal(): string[] {
  return adapter.clearLocalData();
}

export function readDrafts(): Record<string, DreamDraft> {
  return adapter.readDreamDrafts();
}

export function writeDraft(key: string, draft: DreamDraft): boolean {
  return adapter.writeDreamDraft(key, draft);
}

export function clearDraft(key: string): boolean {
  return adapter.clearDreamDraft(key);
}
