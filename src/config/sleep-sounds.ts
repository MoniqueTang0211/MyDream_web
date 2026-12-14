/**
 * 助眠音色清单：只放展示信息，具体声路由 platform/sleepAudio 合成。
 * id 在引擎里一一对应，新增音色需要两边同时补充。
 */

export type SleepSound = {
  id: string;
  name: string;
  note: string;
  glyph: string;
};

export const SLEEP_SOUNDS: SleepSound[] = [
  { id: 'white', name: '白噪音', note: '均匀的沙沙底噪，最快盖住环境杂音', glyph: '◌' },
  { id: 'pink', name: '粉红噪音', note: '比白噪音柔和，适合整夜播放', glyph: '◍' },
  { id: 'brown', name: '棕噪音', note: '低沉厚实，像远处夜里的轰鸣', glyph: '◉' },
  { id: 'rain', name: '细雨', note: '雨点落在窗台上，密度轻缓', glyph: '☂' },
  { id: 'thunder', name: '远雷', note: '雨夜远处的滚雷，偶尔响起', glyph: 'ϟ' },
  { id: 'waves', name: '海浪', note: '一波一波上来又退去的潮声', glyph: '≋' },
  { id: 'rainforest', name: '热带雨林', note: '雨林底噪里偶尔传来鸟鸣', glyph: '❧' },
  { id: 'stream', name: '山涧溪流', note: '不间断的流水，节奏比雨声快', glyph: '≈' },
  { id: 'fire', name: '篝火', note: '木柴低鸣，夹杂细碎爆响', glyph: '✧' },
  { id: 'night', name: '夏夜虫鸣', note: '蟋蟀的短促鸣叫与夜风', glyph: '☾' },
];
