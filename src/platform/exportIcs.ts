/**
 * 导出 .ics 日历文件：支持多条事件、多条提醒与 RRULE 重复规则。
 * 时间为本地墙上时间；空列表或失败返回 false，不抛错。
 */
import { download } from './download';

export type IcsEvent = {
  uid?: string;
  summary: string;
  description?: string;
  startAt: number | Date;
  durationMinutes?: number;
  rrule?: string;
};

export type IcsExportOptions = {
  calendarName?: string;
  reminders?: number[];
  rrule?: string;
  filename?: string;
};

const WEEKDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const DEFAULT_DURATION_MINUTES = 15;
const LINE_BYTES = 75;

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** 本地墙上时间：20261206T073000 */
function formatLocal(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  );
}

/** UTC 时间戳：20261206T120000Z */
function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function utf8ByteLength(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  if (code < 0x10000) return 3;
  return 4;
}

/** ICS 单行不超过 75 字节，超出部分用 CRLF + 空格折行 */
function foldLine(line: string): string {
  const segments: string[] = [];
  let current = '';
  let bytes = 0;

  for (const char of line) {
    const size = utf8ByteLength(char);
    const limit = segments.length === 0 ? LINE_BYTES : LINE_BYTES - 1;
    if (bytes + size > limit) {
      segments.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }

  segments.push(current);
  return segments.join('\r\n ');
}

function normalizeRrule(rrule?: string): string {
  const value = (rrule || '').trim().replace(/^RRULE:/i, '');
  return value ? `RRULE:${value}` : '';
}

/** 由周一开头的 7 天布尔数组生成重复规则；全不选返回 undefined */
export function weeklyRrule(selectedDays: boolean[]): string | undefined {
  if (!Array.isArray(selectedDays) || selectedDays.length !== 7) return undefined;

  const days = WEEKDAY_CODES.map((code, index) => (selectedDays[index] ? code : '')).filter(
    Boolean,
  );
  if (days.length === 0) return undefined;
  if (days.length === WEEKDAY_CODES.length) return 'FREQ=DAILY';
  return `FREQ=WEEKLY;BYDAY=${days.join(',')}`;
}

export function buildIcs(events: IcsEvent[], options: IcsExportOptions = {}): string {
  const calendarName = options.calendarName || 'MyDream';
  const reminders =
    Array.isArray(options.reminders) && options.reminders.length > 0 ? options.reminders : [0];
  const stamp = formatUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MyDream//Alarm Export//CN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ];

  events.forEach((event, index) => {
    const start = new Date(event.startAt);
    if (isNaN(start.getTime())) return;

    const summary = event.summary || 'Dream Reminder';
    const duration =
      event.durationMinutes && event.durationMinutes > 0
        ? Math.round(event.durationMinutes)
        : DEFAULT_DURATION_MINUTES;
    const rrule = normalizeRrule(event.rrule || options.rrule);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeText(event.uid || `alarm-${index}@mydream.app`)}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${formatLocal(start)}`);
    lines.push(`DURATION:PT${duration}M`);
    lines.push(`SUMMARY:${escapeText(summary)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    if (rrule) lines.push(rrule);

    reminders.forEach((minutes) => {
      const offset =
        Number.isFinite(minutes) && minutes > 0 ? `-PT${Math.round(minutes)}M` : 'PT0M';
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeText(summary)}`);
      lines.push(`TRIGGER:${offset}`);
      lines.push('END:VALARM');
    });

    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export function exportIcs(events: IcsEvent[], options: IcsExportOptions = {}): boolean {
  if (!Array.isArray(events) || events.length === 0) return false;

  const blob = new Blob([buildIcs(events, options)], {
    type: 'text/calendar;charset=utf-8',
  });
  return download(blob, options.filename || 'mydream-alarms.ics');
}
