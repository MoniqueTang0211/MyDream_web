/**
 * 牌面图地址：由「云存储前缀 + 固定路径」拼出来，不需要逐张登记 fileID。
 *
 * 配置步骤（Web 静态站）：
 *   1. 把 {cardId}.webp 上传到 CDN 的 tarot 目录，
 *      cardId 取 tarot-cards.ts 的 id，例如 fool.webp / high-priestess.webp
 *   2. 在 .env 中填写 VITE_TAROT_IMAGE_BASE=https://cdn.example.com/tarot
 *      （也可沿用 config/features.ts 的 cloudFileBase）
 *   3. 把 features.tarotImageEnabled 改为 true
 *
 * 未配置或未开启时返回空串，页面自动回退到 tarot-cards.ts 的 symbol 字符，
 * 因此本地开发、断网、图片 404 都不会白屏。
 */
import { cloudFileBase, tarotImageEnabled } from '../config/features';

export const IMAGE_DIR = 'tarot';
export const IMAGE_EXT = 'webp';

/** 静态站优先使用 .env 里的 CDN 前缀，其次回退到旧的云存储前缀 */
const envBase = String(import.meta.env.VITE_TAROT_IMAGE_BASE || '').trim();

function resolveBase(): string {
  return (envBase || String(cloudFileBase)).replace(/\/+$/, '');
}

export function enabled(): boolean {
  return !!tarotImageEnabled && !!resolveBase();
}

export function getImage(cardId?: string | null): string {
  if (!enabled() || !cardId) return '';
  return `${resolveBase()}/${IMAGE_DIR}/${cardId}.${IMAGE_EXT}`;
}
