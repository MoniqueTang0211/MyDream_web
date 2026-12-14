import { useMemo, useState } from 'react';
import { Button } from '@/components';
import Page from '@/components/Page/Page';
import { SLEEP_SOUNDS } from '@/config/sleep-sounds';
import type { SleepTimerMinutes } from '@/platform';
import { useSleepAudio } from '@/platform';
import './page.css';

const TIMER_OPTIONS: { value: SleepTimerMinutes; label: string }[] = [
  { value: 0, label: '不限' },
  { value: 15, label: '15 分钟' },
  { value: 30, label: '30 分钟' },
  { value: 60, label: '60 分钟' },
];

export default function SleepPage() {
  const { supported, playingId, volume, timerMinutes, play, stop, changeVolume, selectTimer } =
    useSleepAudio();
  const [lastId, setLastId] = useState(SLEEP_SOUNDS[0].id);

  const current = useMemo(() => {
    const id = playingId || lastId;
    return SLEEP_SOUNDS.find((sound) => sound.id === id) || SLEEP_SOUNDS[0];
  }, [lastId, playingId]);

  const handlePick = (id: string) => {
    if (!supported) return;

    if (playingId === id) {
      stop();
      return;
    }

    if (play(id)) setLastId(id);
  };

  const handleMain = () => {
    if (!supported) return;

    if (playingId) {
      stop();
      return;
    }

    play(lastId);
  };

  return (
    <Page className="sleep-page" title="助眠音乐" showBack backTo="/">
      <section className={`sleep-hero${playingId ? ' is-playing' : ''}`}>
        <p className="sleep-hero__kicker">{playingId ? '正在播放' : '准备入睡'}</p>
        <p className="sleep-hero__title">{current.name}</p>
        <p className="sleep-hero__note">{current.note}</p>

        <div className="sleep-hero__foot">
          <div className="sleep-hero__actions">
            <Button onClick={handleMain} disabled={!supported}>
              {playingId ? '停止播放' : '开始播放'}
            </Button>
          </div>
          {playingId ? (
            <span className="sleep-bars" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </div>
      </section>

      <section className="sleep-panel">
        <div className="sleep-panel__row">
          <span className="sleep-panel__label">音量</span>
          <input
            className="sleep-volume"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(volume * 100)}
            aria-label="音量"
            onChange={(event) => changeVolume(Number(event.target.value) / 100)}
          />
          <span className="sleep-panel__value">{Math.round(volume * 100)}%</span>
        </div>

        <div className="sleep-panel__row">
          <span className="sleep-panel__label">睡眠定时</span>
          <div className="sleep-timers">
            {TIMER_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`sleep-timer${timerMinutes === option.value ? ' is-active' : ''}`}
                aria-pressed={timerMinutes === option.value}
                onClick={() => selectTimer(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <p className="sleep-panel__note">定时结束前 10 秒音量会缓缓淡出，不会突然安静。</p>
      </section>

      <div className="sleep-grid">
        {SLEEP_SOUNDS.map((sound) => (
          <button
            key={sound.id}
            type="button"
            className={`sleep-card${playingId === sound.id ? ' is-playing' : ''}`}
            aria-pressed={playingId === sound.id}
            disabled={!supported}
            onClick={() => handlePick(sound.id)}
          >
            <span className="sleep-card__glyph" aria-hidden="true">
              {sound.glyph}
            </span>
            <span className="sleep-card__name">{sound.name}</span>
            <span className="sleep-card__note">{sound.note}</span>
            {playingId === sound.id ? (
              <span className="sleep-bars sleep-bars--sm" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <p className="sleep-footnote">
        {supported
          ? '声音由浏览器实时合成，不加载音频文件、不联网，切换或停止都不留缓存。'
          : '当前浏览器不支持 Web Audio，助眠声音暂时无法播放。'}
      </p>
    </Page>
  );
}
