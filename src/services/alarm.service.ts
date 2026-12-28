/**
 * 闹钟领域服务：页面唯一入口，内部走 adapter 与纯函数工具。
 * 全部方法同步返回统一结果：{ ok: true, data } / { ok: false, error }。
 */
import * as adapter from '../adapters/local.adapter';
import * as alarmConfig from '../config/alarm';
import * as alarmUtil from '../utils/alarm';
import * as sync from './sync.service';
import type { Alarm, AlarmInput, AlarmSummary, ApiError, ApiResult } from './types';

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_TIME: '时间格式应为 HH:mm',
  INVALID_DAYS: '至少选择一天',
  INVALID_RINGTONE: '铃声不可用',
  NOT_FOUND: '没有找到这条醒来计划',
  LIMIT_REACHED: `最多保存 ${alarmConfig.MAX_ALARMS} 条醒来计划`,
  STORAGE_FAILED: '保存失败，请稍后重试',
};

function ok<T>(data: T): ApiResult<T> {
  return { ok: true, data };
}

function fail(code: string, message?: string): { ok: false; error: ApiError } {
  return {
    ok: false,
    error: {
      code,
      message: message || ERROR_MESSAGES[code] || '操作失败',
    },
  };
}

function withSummary(alarm: Alarm, now?: number): AlarmSummary {
  return Object.assign({}, alarm, alarmUtil.summarize(alarm, now));
}

type BuildAlarmResult = { value: Alarm } | { error: ApiError };

/** 校验并补全一条闹钟；base 为编辑前的原始数据 */
function buildAlarm(input?: AlarmInput | null, base?: Partial<Alarm> | null): BuildAlarmResult {
  const source = input || {};
  const origin = base || {};
  const draft = Object.assign({}, origin, source);

  const bedTime = alarmUtil.normalizeTime(draft.bedTime, '');
  if (!bedTime) return { error: fail('INVALID_TIME', '就寝时间格式应为 HH:mm').error };

  const wakeTime = alarmUtil.normalizeTime(draft.wakeTime, '');
  if (!wakeTime) return { error: fail('INVALID_TIME', '唤醒时间格式应为 HH:mm').error };

  const daySource =
    Array.isArray(draft.selectedDays) && draft.selectedDays.length === 7
      ? draft.selectedDays
      : Array.isArray(origin.selectedDays) && origin.selectedDays.length === 7
        ? origin.selectedDays
        : alarmConfig.DEFAULT_ALARM.selectedDays;
  const selectedDays = daySource.map(Boolean);
  if (!selectedDays.some(Boolean)) return { error: fail('INVALID_DAYS').error };

  const ringtone = draft.ringtone || origin.ringtone || alarmConfig.DEFAULT_ALARM.ringtone;
  if (!alarmConfig.hasRingtone(ringtone)) return { error: fail('INVALID_RINGTONE').error };

  const now = Date.now();
  const createdAt = Number(origin.createdAt) || now;

  return {
    value: {
      id: origin.id || '',
      label: String(draft.label || '')
        .trim()
        .slice(0, 12),
      bedTime,
      wakeTime,
      selectedDays,
      ringtone,
      enabled:
        typeof draft.enabled === 'boolean' ? draft.enabled : alarmConfig.DEFAULT_ALARM.enabled,
      createdAt,
      updatedAt: now,
    },
  };
}

export function list(): ApiResult<AlarmSummary[]> {
  return ok(adapter.readAlarms().map((alarm) => withSummary(alarm)));
}

export function get(id?: string | null): ApiResult<AlarmSummary> {
  const alarms = adapter.readAlarms();
  const target = id ? alarms.find((item) => item.id === String(id)) : alarms[0];
  if (!target) return fail('NOT_FOUND');
  return ok(withSummary(target));
}

export function create(input?: AlarmInput): ApiResult<AlarmSummary> {
  const alarms = adapter.readAlarms();
  if (alarms.length >= alarmConfig.MAX_ALARMS) return fail('LIMIT_REACHED');

  const built = buildAlarm(input);
  if ('error' in built) return { ok: false, error: built.error };

  const now = Date.now();
  const alarm: Alarm = Object.assign({}, built.value, {
    id: `alarm_${now}_${Math.random().toString(36).slice(2, 6)}`,
  });

  if (!adapter.writeAlarms([alarm].concat(alarms))) return fail('STORAGE_FAILED');
  sync.pushRecords('alarms', [alarm]);
  return ok(withSummary(alarm));
}

export function update(id: string, input?: AlarmInput): ApiResult<AlarmSummary> {
  const alarms = adapter.readAlarms();
  const index = alarms.findIndex((item) => item.id === String(id));
  if (index < 0) return fail('NOT_FOUND');

  const built = buildAlarm(input, alarms[index]);
  if ('error' in built) return { ok: false, error: built.error };

  const next = alarms.slice();
  next[index] = Object.assign({}, built.value, { id: alarms[index].id });
  if (!adapter.writeAlarms(next)) return fail('STORAGE_FAILED');
  sync.pushRecords('alarms', [next[index]]);
  return ok(withSummary(next[index]));
}

export function remove(id: string): ApiResult<{ count: number }> {
  const alarms = adapter.readAlarms();
  const next = alarms.filter((item) => item.id !== String(id));
  if (next.length === alarms.length) return fail('NOT_FOUND');
  if (!adapter.writeAlarms(next)) return fail('STORAGE_FAILED');
  sync.deleteRecords('alarms', [String(id)]);
  return ok({ count: next.length });
}

export function toggle(id: string, enabled: unknown): ApiResult<AlarmSummary> {
  return update(id, { enabled: !!enabled });
}

/** 首页摘要：取最近一次计划醒来的时刻 */
export function summary(now?: number): ApiResult<{
  total: number;
  enabledCount: number;
  hasAlarm: boolean;
  hasEnabled: boolean;
  nextWakeAt: number;
  nextWakeText: string;
  wakeText: string;
  daysText: string;
  label: string;
}> {
  const alarms = adapter.readAlarms();
  const enabled = alarms.filter((item) => item.enabled !== false);
  const candidates = enabled
    .map((item) => withSummary(item, now))
    .filter((item) => item.nextWakeAt)
    .sort((a, b) => a.nextWakeAt - b.nextWakeAt);

  const next = candidates[0] || null;
  return ok({
    total: alarms.length,
    enabledCount: enabled.length,
    hasAlarm: alarms.length > 0,
    hasEnabled: enabled.length > 0,
    nextWakeAt: next ? next.nextWakeAt : 0,
    nextWakeText: next ? next.nextWakeText : '',
    wakeText: next ? next.wakeText : '',
    daysText: next ? next.daysText : '',
    label: next ? next.label : '',
  });
}

/** 兼容旧调用：带 id 走更新，否则新建 */
export function save(input?: AlarmInput): ApiResult<AlarmSummary> {
  const source = input || {};
  if (source.id) return update(source.id, source);
  return create(source);
}
