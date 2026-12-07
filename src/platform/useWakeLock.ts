/**
 * 屏幕常亮锁：必须在点击等用户手势中调用 request()。
 * 页面离开时自动释放；不支持或失败时静默返回 false。
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type UseWakeLockResult = {
  supported: boolean;
  active: boolean;
  request: () => Promise<boolean>;
  release: () => Promise<void>;
};

function getWakeLock(): WakeLock | null {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return null;
  return navigator.wakeLock;
}

export function useWakeLock(): UseWakeLockResult {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const wantedRef = useRef(false);

  const release = useCallback(async () => {
    wantedRef.current = false;
    const sentinel = sentinelRef.current;
    sentinelRef.current = null;

    if (!sentinel) {
      setActive(false);
      return;
    }

    try {
      await sentinel.release();
    } catch {
      // 已释放或浏览器拒绝，忽略
    }
    setActive(false);
  }, []);

  const request = useCallback(async () => {
    const wakeLock = getWakeLock();
    if (!wakeLock) return false;
    if (sentinelRef.current) return true;

    wantedRef.current = true;
    try {
      const sentinel = await wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setActive(true);
      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setActive(false);
        }
      });
      return true;
    } catch {
      wantedRef.current = false;
      setActive(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!supported) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!wantedRef.current || sentinelRef.current) return;
      // 页面隐藏时浏览器会自动释放，回到前台后按此前的意图重新申请
      void request();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void release();
    };
  }, [supported, request, release]);

  return { supported, active, request, release };
}
