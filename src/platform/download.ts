/**
 * 浏览器下载能力：把 Blob 交给 a[download] 保存到本地。
 * 不支持或失败时返回 false，不抛错。
 */

const ILLEGAL_FILENAME = /[\\/:*?"<>|\r\n]/g;

function sanitizeFilename(filename: string): string {
  const cleaned = filename.replace(ILLEGAL_FILENAME, '_').trim();
  return cleaned || 'download';
}

export function download(blob: Blob, filename: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  if (!('download' in HTMLAnchorElement.prototype)) return false;
  if (typeof URL.createObjectURL !== 'function') return false;

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = sanitizeFilename(filename);
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  } finally {
    // 留出时间让浏览器真正开始下载，再释放临时地址
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
