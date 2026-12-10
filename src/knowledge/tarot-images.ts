/**
 * 牌面图地址：按「前缀 + {cardId}.webp」拼出来，不需要逐张登记 fileID。
 *
 * 解析顺序：
 *   1. .env 的 VITE_TAROT_IMAGE_BASE（静态 CDN，形如 https://cdn.example.com/tarot）
 *   2. config/features.ts 的 cloudFileBase（旧的云存储前缀）
 *   3. 随包资源 public/tarot（默认，部署后即 `${BASE_URL}tarot`）
 *
 * 开关见 features.tarotImageEnabled；关闭时返回空串，页面回退到
 * tarot-cards.ts 的 symbol 字符，因此断网、图片 404 都不会白屏。
 */
import { cloudFileBase, tarotImageEnabled } from '../config/features';

export const IMAGE_DIR = 'tarot';
export const IMAGE_EXT = 'webp';

/** 静态站优先使用 .env 里的 CDN 前缀，其次回退到旧的云存储前缀 */
const envBase = String(import.meta.env.VITE_TAROT_IMAGE_BASE || '').trim();

function resolveBase(): string {
  const remote = (envBase || String(cloudFileBase)).replace(/\/+$/, '');
  if (remote) return remote;

  // 随包资源：public/tarot 在构建后位于站点根目录，BASE_URL 兼容子路径部署
  const baseUrl = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return `${baseUrl}/${IMAGE_DIR}`;
}

export function enabled(): boolean {
  return tarotImageEnabled;
}

export function getImage(cardId?: string | null): string {
  if (!enabled() || !cardId) return '';
  return `${resolveBase()}/${cardId}.${IMAGE_EXT}`;
}
