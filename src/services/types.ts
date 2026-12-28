/**
 * 领域类型：迁移自原生小程序的运行时数据契约。
 * 这里只放类型，不产生任何运行时依赖。
 */

export type KeywordType = 'scene' | 'object' | 'person';

export type Keyword = {
  word: string;
  type: KeywordType;
};

export type DreamSymbol = {
  word: string;
  aliases: string[];
  type: KeywordType;
  theme: string;
  reading: string;
};

export type Dream = {
  id: string;
  title: string;
  content: string;
  summary: string;
  mood: string;
  tags: string[];
  visibility: string;
  createdAt: number;
  updatedAt: number;
  themes: string[];
  symbols: string[];
  reading: string;
  readingSource: string;
  keywords: Keyword[];
  dateLabel?: string;
  /** 所属梦主题；旧数据读取时会自动补齐 */
  themeId?: string;
  /** 续梦来源段落；空表示主题根梦 */
  parentId?: string;
  /** 归属用户；游客为空字符串 */
  userId?: string;
  /** 服务端同步版本号，0 表示尚未同步 */
  serverVersion?: number;
  /** 软删除时间戳，0 表示未删除 */
  deletedAt?: number;
};

export type DreamInput = {
  title?: string;
  content?: string;
  mood?: string;
  tags?: string[];
  /** 独立主题名；不传时沿用原主题名 */
  themeName?: string;
};

export type DreamTheme = {
  id: string;
  name: string;
  rootId: string;
  createdAt: number;
  updatedAt: number;
  /** 归属用户；游客为空字符串 */
  userId?: string;
  /** 服务端同步版本号，0 表示尚未同步 */
  serverVersion?: number;
  /** 软删除时间戳，0 表示未删除 */
  deletedAt?: number;
};

export type DreamThemeSummary = DreamTheme & {
  segments: Dream[];
  segmentCount: number;
  latest: Dream;
};

export type DreamDraftMode = 'new' | 'edit' | 'continue';

export type DreamDraft = {
  mode: DreamDraftMode;
  targetId: string;
  themeName: string;
  title: string;
  content: string;
  mood: string;
  savedAt: number;
};

export type DreamInsight = {
  summary: string;
  themes: string[];
  symbols: string[];
  reading: string;
  readingSource: string;
  keywords: Keyword[];
  care?: boolean;
};

export type TarotCardMeaning = {
  keywords: string[];
  light: string;
  shadow: string;
};

export type TarotCardReversedMeaning = Partial<TarotCardMeaning>;

export type TarotCard = {
  id: string;
  number: string;
  name: string;
  image: string;
  keywords: string[];
  light: string;
  shadow: string;
  symbol?: string;
  professional?: {
    element: string;
    planet: string;
    symbols: string[];
    uprightText: string;
    reversedText: string;
  };
  meanings?: {
    reversed?: TarotCardReversedMeaning;
  };
};

export type TarotTopic = {
  id: string;
  name: string;
  lead: string;
  hints: Record<string, string>;
  closing: string;
};

export type Spread = {
  id: string;
  name: string;
  desc: string;
  cards: number;
  positions: string[];
};

export type TarotSelection = {
  cardId: string;
  position: number;
  positionLabel: string;
  reversed: boolean;
};

export type TarotInterpretationCard = {
  positionLabel: string;
  cardId: string;
  name: string;
  keywords: string[];
  reversed?: boolean;
  text: string;
  caution: string;
};

export type TarotInterpretation = {
  lead: string;
  cards: TarotInterpretationCard[];
  closing: string;
};

export type TarotReading = {
  id: string;
  spreadId: string;
  topic: string;
  cards: TarotSelection[];
  summary: string;
  reading: TarotInterpretation | null;
  readingSource: string;
  readingVersion: number;
  readingKey: string;
  readingAt: number;
  createdAt: number;
  /** 归属用户；游客为空字符串 */
  userId?: string;
  /** 服务端同步版本号，0 表示尚未同步 */
  serverVersion?: number;
  /** 软删除时间戳，0 表示未删除 */
  deletedAt?: number;
};

export type TarotDetailCard = TarotSelection & {
  number?: string;
  name: string;
  symbol: string;
  image?: string;
  keywords: string[];
  light: string;
  shadow: string;
};

export type TarotDetail = {
  id: string;
  spreadId: string;
  spreadName: string;
  topic: string;
  topicName: string;
  createdAt: number;
  summary: string;
  interpretation: TarotInterpretation;
  readingSource: string;
  cards: TarotDetailCard[];
};

export type Alarm = {
  id: string;
  label: string;
  bedTime: string;
  wakeTime: string;
  selectedDays: boolean[];
  ringtone: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  /** 归属用户；游客为空字符串 */
  userId?: string;
  /** 服务端同步版本号，0 表示尚未同步 */
  serverVersion?: number;
  /** 软删除时间戳，0 表示未删除 */
  deletedAt?: number;
};

export type AlarmSummaryFields = {
  id: string;
  label: string;
  enabled: boolean;
  daysText: string;
  ringtoneName: string;
  nextBedAt: number;
  nextWakeAt: number;
  nextBedText: string;
  nextWakeText: string;
  wakeText: string;
};

export type AlarmSummary = Alarm & AlarmSummaryFields;

export type AlarmInput = Partial<Omit<Alarm, 'createdAt' | 'updatedAt'>> & {
  id?: string;
};

export type QuotaRecord = {
  key: string;
  used: number;
};

/** 账号在本机保存的资料；当前只有昵称，归属按 userId 隔离 */
export type UserProfile = {
  name: string;
  /** 昵称修改时间戳，用于「30 天内最多 2 次」的限制 */
  nameChanges: number[];
  updatedAt: number;
};

export type QuotaStatus = {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  nextAvailable: string;
};

export type ApiError = {
  code: string;
  message: string;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/** 发布前审核结果；hits 仅用于调试与测试，不直接展示给用户 */
export type ModerationResult = {
  ok: boolean;
  reason?: string;
  hits?: string[];
};

/** 广场公开帖子：写入公开投影集合 posts，只包含审核通过的字段 */
export type SquarePost = {
  id: string;
  dreamId: string;
  userId: string;
  nickname: string;
  title: string;
  content: string;
  mood: string;
  likeCount?: number;
  commentCount?: number;
  likedByMe?: boolean;
  createdAt: number;
};

export type SquareComment = {
  id: string;
  postId: string;
  userId: string;
  nickname: string;
  content: string;
  createdAt: number;
};

export type SquareNotification = {
  id: string;
  /** 接收通知的用户 ID */
  userId: string;
  type: 'like' | 'comment';
  postId: string;
  postTitle: string;
  actorId: string;
  actorNickname: string;
  /** 评论通知的评论摘要 */
  content: string;
  createdAt: number;
  read: boolean;
};

export type KeywordCount = {
  word: string;
  type: KeywordType;
  count: number;
};

export type KeywordStatsOptions = {
  range?: string;
  type?: KeywordType;
  limit?: number;
  now?: number;
};

export type CardPalette = {
  top: string;
  mid: string;
  bottom: string;
  glow: string;
  moon: string;
  text: string;
  sub: string;
  accent: string;
  chip: string;
  chipBorder: string;
  line: string;
};

export type DreamCardTemplate = {
  id: string;
  name: string;
  motif: 'waves' | 'clouds' | 'trees';
  assets: string[];
  palette: CardPalette;
};

export type CardSpec = {
  title: string;
  dateLabel: string;
  keywords: string[];
  template: DreamCardTemplate;
  seed: number;
  /** AI 背景图地址；为空表示纯模板合成 */
  background?: string;
};
