import type { CSSProperties } from 'react';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Page from '@/components/Page/Page';
import { copy } from '@/config/copy';
import { tarot as tarotService } from '@/services';
import type { Spread } from '@/services/types';
import './page.css';

/* ---------------- 时序常量：集中在这里，便于调仪式感 ---------------- */
const CONNECT_DURATION = 5200;
const SPREAD_SELECT_DELAY = 420;
const NAVIGATE_DELAY = 260;
const PARTICLE_DIRECTIONS = 8;

/* 抽牌页把整副牌铺开，扇形弧度由牌数均分 */
const FAN_MAX_ANGLE = 80;
const FAN_DELAY_STEP = 0.028;

/* 牌阵卡片里的牌面预览：一张单卡，三张微扇形 */
const PREVIEW_ANGLES: Record<number, number[]> = {
  1: [0],
  3: [-20, 0, 20],
};

type Phase = 'initial' | 'connecting' | 'spread' | 'fanOut';

interface FanCard {
  id: string;
  cardId: string;
  rotate: number;
  delay: number;
  zIndex: number;
  selected: boolean;
}

interface SpreadPreview {
  id: number;
  rotate: number;
}
type SpreadWithPreview = Spread & { preview: SpreadPreview[] };

interface Star {
  id: number;
  size: number;
  left: number;
  top: number;
  opacity: number;
  delay: number;
  gold: boolean;
  animated: boolean;
}

interface BurstParticle {
  id: number;
  dir: number;
  delay: number;
  size: number;
  gold: boolean;
}

interface InflowParticle {
  id: number;
  dir: number;
  delay: number;
  size: number;
  pink: boolean;
}

interface State {
  phase: Phase;
  topic: string;
  activeSpread: string;
  pendingSpread: string;
  selectedSpread: string;
  requiredCount: number;
  fanCards: FanCard[];
  selectedIds: string[];
}

type Action =
  | { type: 'CONNECT' }
  | { type: 'CONNECT_DONE' }
  | { type: 'SELECT_TOPIC'; topic: string }
  | { type: 'SELECT_SPREAD'; spreadId: string }
  | { type: 'COMMIT_SPREAD'; spreadId: string; requiredCount: number; fanCards: FanCard[] }
  | { type: 'PICK_CARD'; index: number };

const INITIAL_STATE: State = {
  phase: 'initial',
  topic: '',
  activeSpread: '',
  pendingSpread: '',
  selectedSpread: '',
  requiredCount: 1,
  fanCards: [],
  selectedIds: [],
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'CONNECT':
      if (state.phase !== 'initial') return state;
      return { ...state, phase: 'connecting' };

    case 'CONNECT_DONE':
      if (state.phase !== 'connecting') return state;
      return { ...state, phase: 'spread' };

    case 'SELECT_TOPIC':
      if (state.phase !== 'spread') return state;
      return { ...state, topic: action.topic };

    case 'SELECT_SPREAD':
      if (state.phase !== 'spread' || state.pendingSpread) return state;
      return { ...state, activeSpread: action.spreadId, pendingSpread: action.spreadId };

    case 'COMMIT_SPREAD':
      return {
        ...state,
        phase: 'fanOut',
        pendingSpread: '',
        selectedSpread: action.spreadId,
        activeSpread: action.spreadId,
        requiredCount: action.requiredCount,
        fanCards: action.fanCards,
        selectedIds: [],
      };

    case 'PICK_CARD': {
      if (state.phase !== 'fanOut') return state;
      if (state.selectedIds.length >= state.requiredCount) return state;
      const card = state.fanCards[action.index];
      if (!card || card.selected) return state;

      const fanCards = state.fanCards.slice();
      fanCards[action.index] = { ...card, selected: true };
      return {
        ...state,
        fanCards,
        selectedIds: [...state.selectedIds, card.cardId],
      };
    }

    default:
      return state;
  }
}

/* ---------------- 装饰数据：纯随机，挂载时生成一次 ---------------- */
function createStars(count: number): Star[] {
  return Array.from({ length: count }).map((_, index) => ({
    id: index,
    size: Number((2 + Math.random() * 4).toFixed(1)),
    left: Number((Math.random() * 100).toFixed(2)),
    top: Number((Math.random() * 100).toFixed(2)),
    opacity: Number((0.18 + Math.random() * 0.62).toFixed(2)),
    delay: Number((Math.random() * 4).toFixed(2)),
    gold: Math.random() > 0.72,
    animated: index % 3 === 0,
  }));
}

function createBurstParticles(count: number): BurstParticle[] {
  return Array.from({ length: count }).map((_, index) => ({
    id: index,
    dir: index % PARTICLE_DIRECTIONS,
    delay: Number((Math.random() * 0.35).toFixed(2)),
    size: Number((4 + Math.random() * 5).toFixed(1)),
    gold: Math.random() > 0.3,
  }));
}

function createInflowParticles(count: number): InflowParticle[] {
  return Array.from({ length: count }).map((_, index) => ({
    id: index,
    dir: index % PARTICLE_DIRECTIONS,
    delay: Number((Math.random() * 0.8).toFixed(2)),
    size: Number((4 + Math.random() * 4).toFixed(1)),
    pink: Math.random() > 0.4,
  }));
}

function spreadsWithPreview(): SpreadWithPreview[] {
  return tarotService.SPREADS.map((spread) => {
    const angles = PREVIEW_ANGLES[spread.cards] || PREVIEW_ANGLES[1];
    return { ...spread, preview: angles.map((rotate, index) => ({ id: index, rotate })) };
  });
}

/** 抽牌页铺开整副牌，扇形弧度由牌数均分；只暴露 id，不把牌义带到页面数据里 */
function buildFanCards(spreadId: string): FanCard[] {
  const dealt = tarotService.deck();
  const total = dealt.length;
  const step = total > 1 ? FAN_MAX_ANGLE / (total - 1) : 0;

  return dealt.map((item, index) => ({
    id: `${spreadId}-${index}`,
    cardId: item.cardId,
    selected: false,
    rotate: Number((-FAN_MAX_ANGLE / 2 + step * index).toFixed(2)),
    delay: Number((index * FAN_DELAY_STEP).toFixed(3)),
    zIndex: index + 1,
  }));
}

export default function TarotPage() {
  const navigate = useNavigate();
  const location = useLocation();

  /* 「再抽一次」从结果页带状态回来：直接进 fanOut，保留牌阵/话题，清空已选 */
  const resume = (location.state as { resume?: { spreadId: string; topic: string } } | null)?.resume;

  const initialState = useMemo<State>(() => {
    if (resume?.spreadId) {
      const spread =
        tarotService.SPREADS.find((item) => item.id === resume.spreadId) || tarotService.SPREADS[0];
      return {
        phase: 'fanOut',
        topic: resume.topic || '',
        activeSpread: resume.spreadId,
        pendingSpread: '',
        selectedSpread: resume.spreadId,
        requiredCount: spread.cards,
        fanCards: buildFanCards(resume.spreadId),
        selectedIds: [],
      };
    }
    return INITIAL_STATE;
  }, [resume]);

  const [state, dispatch] = useReducer(reducer, initialState);
  const [stars] = useState(() => createStars(28));
  const [burstParticles] = useState(() => createBurstParticles(45));
  const [inflowParticles] = useState(() => createInflowParticles(32));
  const spreads = useMemo(() => spreadsWithPreview(), []);

  const compact = state.phase === 'spread' || state.phase === 'fanOut';
  const complete =
    state.phase === 'fanOut' &&
    state.requiredCount > 0 &&
    state.selectedIds.length >= state.requiredCount;

  const savedRef = useRef(false);

  /* 连接：5.2s 后自动进入牌阵 */
  useEffect(() => {
    if (state.phase !== 'connecting') return;
    const timer = window.setTimeout(() => dispatch({ type: 'CONNECT_DONE' }), CONNECT_DURATION);
    return () => window.clearTimeout(timer);
  }, [state.phase]);

  /* 选牌阵：420ms 高亮缓冲后铺开牌堆 */
  useEffect(() => {
    if (!state.pendingSpread) return;
    const id = state.pendingSpread;
    const timer = window.setTimeout(() => {
      const spread = tarotService.SPREADS.find((item) => item.id === id) || tarotService.SPREADS[0];
      dispatch({
        type: 'COMMIT_SPREAD',
        spreadId: id,
        requiredCount: spread.cards,
        fanCards: buildFanCards(id),
      });
    }, SPREAD_SELECT_DELAY);
    return () => window.clearTimeout(timer);
  }, [state.pendingSpread]);

  /* 选满：260ms 后落库并跳转 */
  useEffect(() => {
    if (!complete) return;
    if (savedRef.current) return;
    savedRef.current = true;
    const timer = window.setTimeout(() => {
      const reading = tarotService.save({
        spreadId: state.selectedSpread,
        cardIds: state.selectedIds,
        topic: state.topic,
      });
      navigate(`/tarot-result?id=${reading.id}`);
    }, NAVIGATE_DELAY);
    return () => window.clearTimeout(timer);
  }, [complete, state.selectedSpread, state.selectedIds, state.topic, navigate]);

  const heading =
    state.phase === 'initial'
      ? copy.tarot.headingInitial
      : state.phase === 'spread'
        ? copy.tarot.headingSpread
        : state.phase === 'fanOut'
          ? copy.tarot.headingFan
          : '';

  return (
    <Page
      className="tarot-page"
      width="wide"
      showBack
      backTo="/"
      showHeader={false}
    >
      <div className="tarot-page__bg" aria-hidden="true">
        {stars.map((star) => (
          <span
            key={star.id}
            className={`tarot-star${star.gold ? ' is-gold' : ''}${star.animated ? '' : ' is-static'}`}
            style={
              {
                width: `${star.size}px`,
                height: `${star.size}px`,
                left: `${star.left}%`,
                top: `${star.top}%`,
                opacity: star.opacity,
                '--delay': `${star.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="tarot-page__stage" data-phase={state.phase}>
        <section className="tarot-rail">
          <h1 key={state.phase} className="tarot-heading" aria-live="polite">
            {heading}
          </h1>

          <div className={`orb-stage${compact ? ' is-compact' : ''}`}>
            <div className="orb-scale">
              <div className="orb-halo" />
              <div className="orb-glow" />
              <div className={`orb-float${state.phase === 'connecting' ? ' is-connecting' : ''}`}>
                <div className="orb-core">
                  {state.phase === 'connecting' && (
                    <div className="orb-vortex">
                      <span className="orb-vortex__blob orb-vortex__blob--pink" />
                      <span className="orb-vortex__blob orb-vortex__blob--gold" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {state.phase === 'connecting' && (
              <div className="orb-particles">
                {burstParticles.map((p) => (
                  <span
                    key={`b-${p.id}`}
                    className="particle particle--burst"
                    data-dir={p.dir}
                    style={{ ['--delay' as string]: `${p.delay}s` } as CSSProperties}
                  >
                    <span
                      className={`particle-dot${p.gold ? ' is-gold' : ''}`}
                      style={{ width: `${p.size}px`, height: `${p.size}px` }}
                    />
                  </span>
                ))}
                {inflowParticles.map((p) => (
                  <span
                    key={`i-${p.id}`}
                    className="particle particle--inflow"
                    data-dir={p.dir}
                    style={{ ['--delay' as string]: `${p.delay}s` } as CSSProperties}
                  >
                    <span
                      className={`particle-dot${p.pink ? ' is-pink' : ' is-gold'}`}
                      style={{ width: `${p.size}px`, height: `${p.size}px` }}
                    />
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="tarot-panel">
          {state.phase === 'initial' && (
            <div className="panel panel--initial">
              <button
                type="button"
                className="tarot-connect"
                onClick={() => dispatch({ type: 'CONNECT' })}
              >
                {copy.tarot.connect}
              </button>
            </div>
          )}

          {state.phase === 'connecting' && (
            <div className="panel panel--connecting">
              <p className="connecting-note">{copy.tarot.connecting}</p>
              <button type="button" className="tarot-skip" onClick={() => dispatch({ type: 'CONNECT_DONE' })}>
                {copy.tarot.skip}
              </button>
            </div>
          )}

          {state.phase === 'spread' && (
            <div className="panel panel--spread">
              <p className="tarot-field-label">{copy.tarot.topicLabel}</p>
              <div className="topic-row" role="radiogroup" aria-label={copy.tarot.topicLabel}>
                {tarotService.TOPICS.map((topic) => (
                  <button
                    key={topic.id || 'any'}
                    type="button"
                    className={`topic-chip${state.topic === topic.id ? ' is-active' : ''}`}
                    role="radio"
                    aria-checked={state.topic === topic.id}
                    onClick={() => dispatch({ type: 'SELECT_TOPIC', topic: topic.id })}
                  >
                    {topic.name}
                  </button>
                ))}
              </div>

              <div className="spread-list">
                {spreads.map((spread) => (
                  <button
                    key={spread.id}
                    type="button"
                    className={`spread-card${state.activeSpread === spread.id ? ' is-active' : ''}${
                      spread.cards === 1 ? ' is-single' : ' is-fan'
                    }`}
                    aria-pressed={state.activeSpread === spread.id}
                    onClick={() => dispatch({ type: 'SELECT_SPREAD', spreadId: spread.id })}
                  >
                    <span className="spread-illustration">
                      <span className="spread-glow" />
                      {spread.preview.map((preview) => (
                        <span
                          key={preview.id}
                          className="mini-card"
                          style={{ transform: `translateX(-50%) rotate(${preview.rotate}deg)` }}
                        />
                      ))}
                    </span>
                    <span className="spread-name">{spread.name}</span>
                    <span className="spread-desc">{spread.desc}</span>
                    <span className="spread-check" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {state.phase === 'fanOut' && (
            <div className="panel panel--fan">
              <div className="fan-stage">
                <div className="fan-progress" role="status" aria-live="polite">
                  {state.selectedIds.length} / {state.requiredCount}
                </div>
                <div className="fan-deck">
                  {state.fanCards.map((card, index) => (
                    <span
                      key={card.id}
                      className={`fan-slot${card.selected ? ' is-selected' : ''}`}
                      style={
                        {
                          '--rot': `${card.rotate}deg`,
                          '--z': card.zIndex,
                        } as CSSProperties
                      }
                    >
                      <button
                        type="button"
                        className="fan-card"
                        style={{ ['--delay' as string]: `${card.delay}s` } as CSSProperties}
                        onClick={() => dispatch({ type: 'PICK_CARD', index })}
                        disabled={card.selected || complete}
                        aria-pressed={card.selected}
                        aria-label={`第 ${index + 1} 张牌`}
                      >
                        <span className="fan-card__inner">
                          <span className="fan-card__ring" />
                        </span>
                      </button>
                    </span>
                  ))}
                </div>
                <p className="fan-hint">
                  {state.requiredCount > 1 ? copy.tarot.hintThree : copy.tarot.hintOne}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
