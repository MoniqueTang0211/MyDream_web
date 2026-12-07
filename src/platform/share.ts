/**
 * 系统分享：优先 navigator.share，不可用时回退为下载。
 * 用户主动取消返回 cancelled；全程不抛错。
 */
import { download } from './download';

export type SharePayload = {
  title?: string;
  text?: string;
  url?: string;
  files?: File[];
};

export type ShareOutcome = 'shared' | 'cancelled' | 'fallback-download' | 'unsupported';

function canNativeShare(payload: SharePayload): boolean {
  if (typeof navigator === 'undefined') return false;
  if (!('share' in navigator) || typeof navigator.share !== 'function') return false;

  const files = payload.files;
  if (!files || files.length === 0) return true;
  if (typeof navigator.canShare !== 'function') return false;

  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

function downloadFallback(payload: SharePayload): ShareOutcome {
  const files = payload.files;
  if (files && files.length > 0) {
    const file = files[0];
    return download(file, file.name || 'share') ? 'fallback-download' : 'unsupported';
  }

  const text = [payload.title, payload.text, payload.url].filter(Boolean).join('\n');
  if (!text) return 'unsupported';

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  return download(blob, `${payload.title || 'share'}.txt`) ? 'fallback-download' : 'unsupported';
}

export async function share(payload: SharePayload): Promise<ShareOutcome> {
  if (canNativeShare(payload)) {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      // 其他异常继续走下载兜底
    }
  }

  return downloadFallback(payload);
}
