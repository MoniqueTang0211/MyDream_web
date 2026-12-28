import * as dict from '../knowledge/keyword-dict';
import type {
  Dream,
  Keyword,
  KeywordCount,
  KeywordStatsOptions,
  KeywordType,
} from '../services/types';
import * as date from './date';

/** 「一个 / 一只 / 一条… + 名词」短语，用于兜底抽取词典没收录的具体意象 */
const MEASURE_PATTERN_SOURCE =
  '(?:一|两|二|三|四|五|六|七|八|九|十|几|半|满|整|每)(?:个|只|条|座|片|朵|棵|辆|架|艘|块|张|本|把|杯|碗|件|双|群|场|束|根|台|部|间|所|位|名)([\\u4e00-\\u9fa5]{1,3})';

// 候选词尾部常见动词 / 虚词，逐字裁掉后再判断
const CANDIDATE_TRIM_CHARS =
  '的了着过吗呢吧啊呀哦嗯在是有和跟与把被给让就都也还又很太更最不没会能要想说看走来去吃喝玩买卖拿放带找等叫使请帮陪送做干弄跑跳唱听写读画睡醒哭累怕觉得知道见闻问答讲谈聊喊骂求收发开关进出上下回起落飞游骑坐站躺住停留离穿戴洗刷擦扫修建种养生爱恨喜欢难易好飘';
const CANDIDATE_TRIM = new Set(CANDIDATE_TRIM_CHARS.split(''));
const CANDIDATE_GENERIC = new Set([
  '人',
  '事',
  '事情',
  '东西',
  '地方',
  '时候',
  '时间',
  '感觉',
  '样子',
  '声音',
  '问题',
  '世界',
  '部分',
  '梦',
  '梦境',
  '会儿',
  '下子',
  '空白',
  '刻',
]);
const CANDIDATE_PERSON_SUFFIX = /[人友师爸妈哥姐弟妹爷奶叔姨舅婆公孩]$/;
const CANDIDATE_SCENE_SUFFIX = /[场馆园店室房间山海河湖林路街桥站校院楼台村城市国堡角]$/;

function extractCandidates(source: string, existing: Keyword[]): Keyword[] {
  const pattern = new RegExp(MEASURE_PATTERN_SOURCE, 'g');
  const found: Keyword[] = [];
  const seen: Record<string, boolean> = {};
  let match = pattern.exec(source);

  while (match && found.length < 4) {
    let candidate = match[1];
    while (candidate.length && CANDIDATE_TRIM.has(candidate[candidate.length - 1])) {
      candidate = candidate.slice(0, -1);
    }

    const chars = Array.from(candidate);
    const valid =
      chars.length >= 1 &&
      chars.length <= 3 &&
      !CANDIDATE_GENERIC.has(candidate) &&
      !seen[candidate] &&
      !dict.ALIAS_MAP[candidate] &&
      !chars.some((char) => CANDIDATE_TRIM.has(char)) &&
      !existing.some(
        (item) =>
          item.word === candidate ||
          item.word.indexOf(candidate) >= 0 ||
          candidate.indexOf(item.word) >= 0,
      );

    if (valid) {
      seen[candidate] = true;
      const type: KeywordType = CANDIDATE_PERSON_SUFFIX.test(candidate)
        ? 'person'
        : CANDIDATE_SCENE_SUFFIX.test(candidate)
          ? 'scene'
          : 'object';
      found.push({ word: candidate, type });
    }
    match = pattern.exec(source);
  }

  return found;
}

/**
 * 最长匹配抽取：从文本中找出词典命中的象征词，并按类型归一；
 * 词典未覆盖时，再用「数量词 + 名词」短语补充具体意象。
 * 复杂度 O(文本长度 × 最长词长)，本地 500 条梦境量级可忽略。
 */
export function extract(text?: unknown): Keyword[] {
  if (!text) return [];
  const source = String(text);
  const result: Keyword[] = [];
  const seen: Record<string, boolean> = {};

  let index = 0;
  while (index < source.length) {
    const maxLen = Math.min(dict.MAX_TERM_LEN, source.length - index);
    let matched = '';
    for (let len = maxLen; len >= 1; len--) {
      const term = source.slice(index, index + len);
      if (dict.ALIAS_MAP[term]) {
        matched = term;
        break;
      }
    }

    if (!matched) {
      index += 1;
      continue;
    }

    const word = dict.ALIAS_MAP[matched];
    if (!seen[word]) {
      seen[word] = true;
      result.push({
        word,
        type: dict.TYPE_MAP[word] || 'scene',
      });
    }
    index += matched.length;
  }

  extractCandidates(source, result).forEach((item) => {
    if (seen[item.word]) return;
    seen[item.word] = true;
    result.push(item);
  });

  return result;
}

export function getTheme(word: string): string {
  return dict.THEME_MAP[word] || '';
}

/**
 * 按范围与类型聚合格关键词。
 * dreams 需包含 createdAt 与 keywords。
 */
export function stats(
  dreams: Dream[] | null | undefined,
  options?: KeywordStatsOptions,
): KeywordCount[] {
  const opts = options || {};
  const range = opts.range || 'all';
  const type: KeywordType = opts.type || 'scene';
  const limit = opts.limit || 5;
  const now = opts.now || Date.now();
  const from = date.rangeStart(range, now);

  const counts: Record<string, number> = {};
  (dreams || []).forEach((dream) => {
    if (from && (dream.createdAt || 0) < from) return;
    (dream.keywords || []).forEach((item) => {
      if (!item || item.type !== type) return;
      counts[item.word] = (counts[item.word] || 0) + 1;
    });
  });

  return Object.keys(counts)
    .map((word) => ({ word, type, count: counts[word] }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit);
}

/** 三类一起返回，供首页关键词卡使用 */
export function statsByType(
  dreams: Dream[] | null | undefined,
  range?: string,
  limit?: number,
): Record<KeywordType, KeywordCount[]> {
  return {
    scene: stats(dreams, { range, type: 'scene', limit }),
    object: stats(dreams, { range, type: 'object', limit }),
    person: stats(dreams, { range, type: 'person', limit }),
  };
}
