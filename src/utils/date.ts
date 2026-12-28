export function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

type DateInput = Date | number | string | null | undefined;

function toDate(value?: DateInput): Date {
  if (value instanceof Date) return value;
  return new Date(value || Date.now());
}

/** 11 月 23 日 */
export function formatDate(value?: DateInput): string {
  const date = toDate(value);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

/** 2026-11-26 */
export function formatISO(value?: DateInput): string {
  const date = toDate(value);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 周一 00:00 */
export function startOfWeek(value?: DateInput): number {
  const date = toDate(value);
  const day = date.getDay() || 7;
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - (day - 1));
  return start.getTime();
}

/** 下周一 00:00 */
export function nextWeekStart(value?: DateInput): number {
  return startOfWeek(value) + 7 * 24 * 60 * 60 * 1000;
}

/** 本月 1 日 00:00 */
export function startOfMonth(value?: DateInput): number {
  const date = toDate(value);
  return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

/** 范围起点：week / month / all */
export function rangeStart(range?: string, now?: number): number {
  if (range === 'week') return startOfWeek(now);
  if (range === 'month') return startOfMonth(now);
  return 0;
}

/** ISO 周键，如 2026-W48，用于本地配额 */
export function weekKey(value?: DateInput): string {
  const date = toDate(value);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${pad2(week)}`;
}

/** 当天 00:00 */
export function startOfDay(value?: DateInput): number {
  const date = toDate(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** 明天 00:00 */
export function nextDayStart(value?: DateInput): number {
  return startOfDay(value) + 24 * 60 * 60 * 1000;
}

/** 当天键，如 2026-12-21，用于本地配额 */
export function dayKey(value?: DateInput): string {
  return formatISO(value);
}
