/**
 * 闹钟纯函数：时间解析、重复文案、下次提醒计算与摘要。
 * 不依赖页面与存储，service / 页面共用。
 */
import * as alarmConfig from '../config/alarm';
import type { Alarm, AlarmSummaryFields } from '../services/types';

const DAY_MS = 24 * 60 * 60 * 1000;

type ParsedTime = {
  hour: number;
  minute: number;
};

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** "7:30" / "07:30" -> { hour, minute }，非法返回 null */
export function parseTime(value: unknown): ParsedTime | null {
  if (typeof value !== 'string') return null;
  const matched = value.trim().match(alarmConfig.TIME_PATTERN);
  if (!matched) return null;
  return { hour: Number(matched[1]), minute: Number(matched[2]) };
}

export function formatTime(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}

/** 时间戳 / Date -> HH:mm */
export function formatClock(value: number | string | Date): string {
  const date = new Date(value);
  return formatTime(date.getHours(), date.getMinutes());
}

/** 时间归一化为 HH:mm，非法值回退 fallback */
export function normalizeTime(value: unknown, fallback?: string): string {
  const parsed = parseTime(value);
  if (!parsed) return fallback || '';
  return formatTime(parsed.hour, parsed.minute);
}

function startOfDay(value: number | string | Date): number {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** 自然日差值，避免直接除以 86400000 在夏令时下偏移 */
function dayDiff(from: number | string | Date, to: number | string | Date): number {
  return Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);
}

/** 星期下标：周一 = 0，周日 = 6 */
function dayIndex(value: number | string | Date): number {
  return (new Date(value).getDay() + 6) % 7;
}

/**
 * 下一次触发时间戳：严格晚于 now，且命中所选星期。
 * 一周内一定有一次机会（最多遍历 8 天），无可用时间返回 0。
 */
export function nextOccurrence(time: unknown, selectedDays: unknown, now?: number | Date): number {
  const parsed = parseTime(time);
  if (!parsed) return 0;
  if (!Array.isArray(selectedDays) || selectedDays.length !== 7) return 0;
  if (!selectedDays.some(Boolean)) return 0;

  const base = now === undefined ? new Date() : new Date(now);
  const baseTime = base.getTime();
  if (isNaN(baseTime)) return 0;

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + offset,
      parsed.hour,
      parsed.minute,
      0,
      0,
    );
    if (candidate.getTime() <= baseTime) continue;
    if (!selectedDays[dayIndex(candidate)]) continue;
    return candidate.getTime();
  }

  return 0;
}

/** 重复文案：每天 / 工作日 / 周末 / 周一、周三 */
export function daysLabel(selectedDays?: unknown): string {
  const days =
    Array.isArray(selectedDays) && selectedDays.length === 7
      ? selectedDays.map(Boolean)
      : alarmConfig.DEFAULT_ALARM.selectedDays.slice();

  const selectedCount = days.filter(Boolean).length;
  if (selectedCount === 0) return '未选择';
  if (selectedCount === 7) return '每天';

  const workdays = days.slice(0, 5);
  if (workdays.every(Boolean) && !days[5] && !days[6]) return '工作日';
  if (!workdays.some(Boolean) && days[5] && days[6]) return '周末';

  return days
    .map((active, index) => (active ? `周${alarmConfig.WEEKDAYS[index]}` : ''))
    .filter(Boolean)
    .join('、');
}

/** 今天 23:00 / 明天 07:30 / 周三 07:30 / 12 月 9 日 07:30 */
export function describeNext(timestamp: number, now?: number): string {
  if (!timestamp) return '';

  const target = new Date(timestamp);
  const diff = dayDiff(now === undefined ? Date.now() : now, timestamp);
  const clock = formatClock(timestamp);

  if (diff === 0) return `今天 ${clock}`;
  if (diff === 1) return `明天 ${clock}`;
  if (diff > 1 && diff < 7) return `周${alarmConfig.WEEKDAYS[dayIndex(target)]} ${clock}`;
  return `${target.getMonth() + 1} 月 ${target.getDate()} 日 ${clock}`;
}

/** 单条闹钟的展示摘要，供列表与首页复用 */
export function summarize(alarm?: Partial<Alarm> | null, now?: number): AlarmSummaryFields {
  const source = alarm || {};
  const enabled = source.enabled !== false;
  const days =
    Array.isArray(source.selectedDays) && source.selectedDays.length === 7
      ? source.selectedDays.map(Boolean)
      : alarmConfig.DEFAULT_ALARM.selectedDays.slice();

  const nextBedAt = enabled ? nextOccurrence(source.bedTime, days, now) : 0;
  const nextWakeAt = enabled ? nextOccurrence(source.wakeTime, days, now) : 0;
  const nextBedText = nextBedAt ? describeNext(nextBedAt, now) : '';
  const nextWakeText = nextWakeAt ? describeNext(nextWakeAt, now) : '';

  return {
    id: String(source.id || ''),
    label: String(source.label || ''),
    enabled,
    daysText: daysLabel(days),
    ringtoneName: alarmConfig.getRingtoneName(source.ringtone),
    nextBedAt,
    nextWakeAt,
    nextBedText,
    nextWakeText,
    wakeText: nextWakeText ? `${nextWakeText} 提醒记梦` : '已关闭',
  };
}
