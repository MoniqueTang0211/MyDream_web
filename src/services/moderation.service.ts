/**
 * 广场发布前审核（纯函数，不依赖浏览器与网络）。
 * 规则：
 * - 违禁词：UGC_BANNED_WORDS（先做空白/符号混淆归一化）
 * - 联系方式：手机号、座机、带前缀的 QQ 号
 * - 普通数字（日期、时间、数量等）不拦截
 * 前端审核只做即时拦截，最终以云函数 moderatePublish 的二次审核为准。
 */
import { UGC_BANNED_WORDS } from '../config/compliance';
import type { ModerationResult } from './types';

export type ModerationInput = {
  title?: string;
  content?: string;
  summary?: string;
  nickname?: string;
};

const BLANK_PATTERN = /[\s\u200b-\u200f\u202a-\u202e]+/g;
const PUNCTUATION_PATTERN =
  /[-_*.,，。!！?？:：;；'"“”‘’()（）【】[\]{}<>《》|/\\·•~`^&%$#@+=]+/g;

function normalize(input: unknown): string {
  return String(input || '').normalize('NFKC');
}

/** 去空白与常见符号并转小写，用于识别「138 0013 8000」「赌 博」这类规避写法 */
function compact(input: string): string {
  return normalize(input).toLowerCase().replace(BLANK_PATTERN, '').replace(PUNCTUATION_PATTERN, '');
}

const CONTACT_RULES: Array<{ name: string; pattern: RegExp }> = [
  { name: '手机号', pattern: /(?:^|[^0-9])1[3-9][0-9]{9}(?![0-9])/ },
  { name: '座机', pattern: /(?:^|[^0-9])0[0-9]{2,3}[0-9]{7,8}(?![0-9])/ },
  { name: 'QQ', pattern: /(?:qq号|qq|扣扣号|扣扣|q号|扣号)[0-9]{5,11}/i },
];

export function audit(input?: ModerationInput | null): ModerationResult {
  const source = input || {};
  const text = compact([source.title, source.summary, source.content, source.nickname].join(' '));
  if (!text) return { ok: true };

  const contacts: string[] = [];
  CONTACT_RULES.forEach((rule) => {
    if (rule.pattern.test(text)) contacts.push(rule.name);
  });
  if (contacts.length) {
    return {
      ok: false,
      reason: '内容包含手机号、QQ 等联系方式，请删除后再发布',
      hits: contacts,
    };
  }

  const banned = UGC_BANNED_WORDS.filter((word) => {
    const key = compact(word);
    return Boolean(key) && text.indexOf(key) >= 0;
  });
  if (banned.length) {
    return {
      ok: false,
      reason: '内容包含不符合社区规范的信息，请修改后再发布',
      hits: banned,
    };
  }

  return { ok: true };
}
