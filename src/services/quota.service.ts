/**
 * 梦境卡周配额（原型级，前端本地校验，可被绕过）。
 * 接后端后改为服务端校验，页面逻辑不变。
 */
import * as adapter from '../adapters/local.adapter';
import * as features from '../config/features';
import * as date from '../utils/date';
import type { QuotaStatus } from './types';

export function getStatus(now?: number): QuotaStatus {
  const current = now || Date.now();
  const key = date.dayKey(current);
  const limit = features.dreamCardDailyQuota || 3;
  const record = adapter.readQuota();

  const used = record && record.key === key ? Math.min(record.used, limit) : 0;
  const remaining = Math.max(0, limit - used);

  return {
    allowed: remaining > 0,
    used,
    limit,
    remaining,
    nextAvailable: date.formatDate(date.nextDayStart(current)),
  };
}

export function consume(now?: number): QuotaStatus {
  const status = getStatus(now);
  if (!status.allowed) return status;

  adapter.writeQuota({
    key: date.dayKey(now),
    used: status.used + 1,
  });

  return getStatus(now);
}
