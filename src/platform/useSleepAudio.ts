import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fadeOutSleepSound,
  isSleepAudioSupported,
  setSleepVolume,
  startSleepSound,
  stopSleepSound,
} from './sleepAudio';

const DEFAULT_VOLUME = 0.6;
/** 定时到点后的淡出时长（秒） */
const FADE_SECONDS = 10;

export type SleepTimerMinutes = 0 | 15 | 30 | 60;

/**
 * 助眠音频控制：把平台的合成引擎包成页面可直接用的状态与动作。
 * 不支持 Web Audio 时 supported 为 false，所有动作静默失败。
 */
export function useSleepAudio() {
  const [supported] = useState(() => isSleepAudioSupported());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [timerMinutes, setTimerMinutes] = useState<SleepTimerMinutes>(0);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const armTimer = useCallback(
    (minutes: SleepTimerMinutes) => {
      clearTimer();
      if (minutes <= 0) return;

      timerRef.current = window.setTimeout(
        () => {
          timerRef.current = null;
          fadeOutSleepSound(FADE_SECONDS);
          setPlayingId(null);
          setTimerMinutes(0);
        },
        minutes * 60 * 1000,
      );
    },
    [clearTimer],
  );

  const stop = useCallback(() => {
    clearTimer();
    stopSleepSound();
    setPlayingId(null);
    setTimerMinutes(0);
  }, [clearTimer]);

  const play = useCallback(
    (id: string) => {
      if (!startSleepSound(id, volume)) return false;
      setPlayingId(id);
      armTimer(timerMinutes);
      return true;
    },
    [armTimer, timerMinutes, volume],
  );

  /** 修改定时：正在播放时立即重新计时 */
  const selectTimer = useCallback(
    (minutes: SleepTimerMinutes) => {
      setTimerMinutes(minutes);
      if (playingId) armTimer(minutes);
    },
    [armTimer, playingId],
  );

  const changeVolume = useCallback((next: number) => {
    const clamped = Math.min(1, Math.max(0, next));
    setVolume(clamped);
    setSleepVolume(clamped);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      stopSleepSound();
    },
    [],
  );

  return {
    supported,
    playingId,
    volume,
    timerMinutes,
    play,
    stop,
    changeVolume,
    selectTimer,
  };
}
