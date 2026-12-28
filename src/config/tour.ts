/**
 * 首次进入导览内容：每步最多 3 条要点，短句化，手机弹窗里也不挤压。
 * 涉及塔罗 / 广场的称呼引用 copy，切换文案包时同步生效。
 */
import { copy } from './copy';

export type TourStep = {
  id: string;
  icon: string;
  title: string;
  description: string;
  points: string[];
};

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'record',
    icon: '✦',
    title: '记录昨晚的梦',
    description: '醒来还记得多少就写多少，不用完整，一句话也可以。',
    points: [
      '在首页点「开始记录梦境」，或点顶部「记录梦境」',
      '写下还记得的画面，选一下此刻的情绪',
      '保存后自动整理梦的主题与线索',
    ],
  },
  {
    id: 'review',
    icon: '☾',
    title: '回看、梦境卡与档案',
    description: '每个梦都会留下来，慢慢连成只属于你的线索。',
    points: [
      '回看页可以继续编辑梦境，或生成一张梦境卡',
      '所有梦境收进「梦境档案」，随时翻看',
      '首页「梦境关键词」按本周、本月、全部统计高频意象，点柱子查看相关梦境',
    ],
  },
  {
    id: 'night',
    icon: '◷',
    title: '睡前的陪伴',
    description: '从入睡到醒来，这里有几个安静的小工具。',
    points: [
      copy.home.tarotTitle,
      '醒来计划：记下你想几点醒，不在网页响铃；早上打开首页会收到一句早安提醒',
      '助眠音乐：10 种合成音色，陪你慢慢安静下来',
    ],
  },
  {
    id: 'share',
    icon: '✧',
    title: '分享与数据',
    description: '想分享或换设备时，再往下走。',
    points: [
      `${copy.home.squareTitle}：可以公开分享你的梦，发布前会审核，请勿写手机号、QQ 等联系方式`,
      '数据默认只保存在本机；登录后可备份、恢复并自动同步',
      '在「我的 → 隐私与数据」可以查看和清除本机数据',
    ],
  },
];
