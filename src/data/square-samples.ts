/**
 * 梦境广场只读示例：全部为虚构内容，标注「示例」。
 * 不包含任何真实用户数据，也不提供发布/点赞/评论写入。
 */
export type SquareSample = {
  id: string;
  nickname: string;
  initial: string;
  time: string;
  mood: string;
  summary: string;
  likes: number;
  comments: number;
};

export const SQUARE_SAMPLES: SquareSample[] = [
  {
    id: 's1',
    nickname: '夜航的鲸',
    initial: '鲸',
    time: '昨天 23:41',
    mood: '平静',
    summary:
      '梦见自己坐在一艘没有桨的小船上。海面很平，远处有一盏灯一直亮着。船慢慢漂过去，才发现那盏灯挂在一座很小的灯塔上，塔下有人在向我招手。',
    likes: 128,
    comments: 12,
  },
  {
    id: 's5',
    nickname: '月亮邮差',
    initial: '月',
    time: '11 月 23 日',
    mood: '喜悦',
    summary:
      '梦见把一封信投进一个很旧的邮筒。抬头时，月亮低得像挂在树梢上。我沿着小路往回走，路灯一盏一盏亮起来，像有人提前替我把夜路铺好。',
    likes: 152,
    comments: 21,
  },
  {
    id: 's3',
    nickname: '旧书店',
    initial: '书',
    time: '11 月 24 日',
    mood: '困惑',
    summary:
      '在一座陌生城市里找一家书店。地图上的路一直在变，拐过第三个路口后，书店出现在桥下。店主没有抬头，只把一本没有书名的书推到我面前。',
    likes: 74,
    comments: 5,
  },
  {
    id: 's7',
    nickname: '空白页',
    initial: '页',
    time: '11 月 21 日',
    mood: '恐惧',
    summary:
      '站在一间很亮的教室里，所有人都在写同一张卷子。只有我的桌面是空的。铃声响起时，大家把卷子翻过来，背面写着同一个问题：你昨晚梦见了什么？',
    likes: 41,
    comments: 14,
  },
];
