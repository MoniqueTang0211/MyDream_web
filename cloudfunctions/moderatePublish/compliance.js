/**
 * 云函数侧权威审核规则（与前端 src/services/moderation.service.ts 保持同一口径）。
 * 词表与 src/config/compliance.ts 的 UGC_BANNED_WORDS 同步维护，修改时两边一起改。
 */

const UGC_BANNED_WORDS = [
  // 色情低俗
  '色情',
  '裸聊',
  '裸照',
  '约炮',
  '援交',
  '卖淫',
  '嫖娼',
  '招嫖',
  '黄片',
  '成人视频',
  '迷药',
  '催情',
  // 暴力血腥
  '杀人',
  '砍人',
  '分尸',
  '碎尸',
  '虐杀',
  '血腥',
  '虐童',
  '自杀教程',
  // 自伤自杀风险
  '自杀',
  '自残',
  '轻生',
  '不想活',
  '活不下去',
  '结束生命',
  // 毒品、赌博、诈骗
  '毒品',
  '冰毒',
  '海洛因',
  '大麻',
  '摇头丸',
  '贩毒',
  '吸毒',
  '赌博',
  '博彩',
  '网赌',
  '诈骗',
  '洗钱',
  '刷单',
  '高利贷',
  '裸贷',
  // 违禁品与非法交易
  '枪支',
  '买枪',
  '卖枪',
  '炸药',
  '制造炸弹',
  '爆炸物',
  '办证',
  '代开发票',
  '买卖身份证',
  // 极端与恐怖
  '恐怖袭击',
  '极端组织',
  '邪教',
];

const BLANK_PATTERN = /[\s\u200b-\u200f\u202a-\u202e]+/g;
const PUNCTUATION_PATTERN =
  /[-_*.,，。!！?？:：;；'"“”‘’()（）【】[\]{}<>《》|/\\·•~`^&%$#@+=]+/g;

function normalize(input) {
  return String(input || '').normalize('NFKC');
}

function compact(input) {
  return normalize(input).toLowerCase().replace(BLANK_PATTERN, '').replace(PUNCTUATION_PATTERN, '');
}

const CONTACT_RULES = [
  { name: '手机号', pattern: /(?:^|[^0-9])1[3-9][0-9]{9}(?![0-9])/ },
  { name: '座机', pattern: /(?:^|[^0-9])0[0-9]{2,3}[0-9]{7,8}(?![0-9])/ },
  { name: 'QQ', pattern: /(?:qq号|qq|扣扣号|扣扣|q号|扣号)[0-9]{5,11}/i },
];

function audit(input) {
  const source = input || {};
  const text = compact([source.title, source.summary, source.content, source.nickname].join(' '));
  if (!text) return { ok: true };

  const contacts = [];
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

module.exports = { UGC_BANNED_WORDS, audit };
