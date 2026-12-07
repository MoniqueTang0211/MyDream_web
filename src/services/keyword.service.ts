/**
 * 关键词服务：抽取、聚合、按类型统计。
 * 首页与档案页只通过这里拿数据，不直接读 storage。
 */
import * as adapter from '../adapters/local.adapter';
import * as keywordUtil from '../utils/keyword';
import type { KeywordCount, KeywordStatsOptions } from './types';

export function stats(options?: KeywordStatsOptions): KeywordCount[] {
  return keywordUtil.stats(adapter.readDreams(), options);
}

export function statsByType(range?: string, limit?: number): Record<string, KeywordCount[]> {
  return keywordUtil.statsByType(adapter.readDreams(), range, limit);
}

export const extract = keywordUtil.extract;
