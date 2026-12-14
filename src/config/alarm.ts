/**
 * 闹钟常量：铃声、重复星期、数量上限与默认值。
 * adapter / service / 页面共用，避免三处各维护一份。
 */

export const STORAGE_KEY = 'alarms';
export const LEGACY_STORAGE_KEY = 'alarm';

export const MAX_ALARMS = 10;

/** 周一至周日 */
export const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export type Ringtone = {
  id: string;
  name: string;
  note: string;
};

export const RINGTONES: Ringtone[] = [
  { id: 'rain', name: '细雨', note: '持续的雨声，适合慢慢入睡' },
  { id: 'bowl', name: '颂钵', note: '低频共鸣，把身体放沉' },
  { id: 'dawn', name: '晨光', note: '由弱渐强的柔和铃声' },
];

/** 醒来计划的问候语：早上打开应用时随机取一条，替代系统响铃 */
export const BED_GREETINGS = [
  '晚安，把今天的疲惫留在被子外面。',
  '月亮已经替你关掉了白天的灯。',
  '房间很暖，梦可以慢慢来。',
  '就到这里吧，剩下的明天再说。',
  '让呼吸慢一点，睡意会自己找到你。',
  '愿你被柔软的夜色轻轻接住。',
];

export const WAKE_GREETINGS = [
  '早安，窗帘缝里的光已经等了一会儿。',
  '慢慢睁眼，今天不用一下子准备好。',
  '被子还想留你一会儿，先伸个懒腰吧。',
  '早安，把今天过成一小步一小步。',
  '天亮了，昨晚的梦可以晚点再记。',
];

/** HH:mm，允许输入 7:30，由 utils/alarm 归一化 */
export const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export type AlarmDefaults = {
  bedTime: string;
  wakeTime: string;
  selectedDays: boolean[];
  ringtone: string;
  enabled: boolean;
};

export const DEFAULT_ALARM: AlarmDefaults = {
  bedTime: '23:00',
  wakeTime: '07:30',
  selectedDays: [true, true, true, true, true, false, false],
  ringtone: 'rain',
  enabled: true,
};

export function hasRingtone(id: unknown): boolean {
  return RINGTONES.some((item) => item.id === id);
}

export function getRingtone(id?: string | null): Ringtone {
  return RINGTONES.find((item) => item.id === id) || RINGTONES[0];
}

export function getRingtoneName(id?: string | null): string {
  return getRingtone(id).name;
}
