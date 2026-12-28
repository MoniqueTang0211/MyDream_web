import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, TourModal } from '@/components';
import SiteHeader from '@/components/Layout/SiteHeader';
import { WAKE_GREETINGS } from '@/config/alarm';
import { copy } from '@/config/copy';
import {
  alarm as alarmService,
  dream as dreamService,
  profile as profileService,
  square as squareService,
  tour as tourService,
} from '@/services';
import { getAuthState, subscribeAuth, type AuthState } from '@/services/auth.service';
import type { Dream, KeywordType } from '@/services/types';
import './page.css';

const RANGES = [
  { id: 'week', label: '本周' },
  { id: 'month', label: '本月' },
  { id: 'all', label: '全部' },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

const KEYWORD_TABS: { id: KeywordType; name: string }[] = [
  { id: 'scene', name: '意境' },
  { id: 'object', name: '物品' },
  { id: 'person', name: '人' },
];

type RecentDream = Dream & {
  themeName: string;
};

type HomeData = {
  recentDreams: RecentDream[];
  dreamCount: number;
  hasDreams: boolean;
  alarmActive: boolean;
  alarmNote: string;
  morningGreeting: string;
  displayName: string;
};

/** 早上打开应用时的问候窗口，仅用于记梦引导，不做定时响铃 */
const MORNING_START = 5;
const MORNING_END = 11;

function loadHome(): HomeData {
  const dreams = dreamService.list();
  const alarm = alarmService.summary();
  const summary = alarm.ok ? alarm.data : null;
  const alarmActive = Boolean(summary && summary.nextWakeAt);

  const plans = alarmService.list();
  const todayIndex = (new Date().getDay() + 6) % 7;
  const hour = new Date().getHours();
  const todayPlan = plans.ok
    ? plans.data.find((plan) => plan.enabled && plan.selectedDays[todayIndex])
    : undefined;
  const isMorning = hour >= MORNING_START && hour < MORNING_END;
  const morningGreeting =
    todayPlan && isMorning
      ? WAKE_GREETINGS[new Date().getDate() % WAKE_GREETINGS.length]
      : '';

  return {
    recentDreams: dreams.slice(0, 5).map((dream) => ({
      ...dream,
      themeName: dreamService.getThemeForDream(dream)?.name || '未命名主题',
    })),
    dreamCount: dreams.length,
    hasDreams: dreams.length > 0,
    alarmActive,
    alarmNote: alarmActive && summary ? summary.wakeText : '设一个醒来计划',
    morningGreeting,
    displayName: profileService.getDisplayName(),
  };
}

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [home, setHome] = useState<HomeData>(loadHome);
  const [range, setRange] = useState<RangeId>('week');
  const [activeType, setActiveType] = useState<KeywordType>('scene');
  const [morningDismissed, setMorningDismissed] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => !tourService.hasSeenTour());
  const [authState, setAuthState] = useState<AuthState>(() => getAuthState());
  const [unreadCount, setUnreadCount] = useState(0);

  const closeTour = () => {
    tourService.markTourSeen();
    setTourOpen(false);
  };

  useEffect(() => {
    setHome(loadHome());
  }, [location.key]);

  useEffect(() => subscribeAuth(setAuthState), []);

  // 登录后拉取广场消息未读数，用于左侧「梦境广场」卡片亮点提醒
  useEffect(() => {
    if (!authState.user) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    squareService.getNotifications().then((result) => {
      if (cancelled) return;
      setUnreadCount(result.ok ? result.data.unreadCount : 0);
    });
    return () => {
      cancelled = true;
    };
  }, [authState, location.key]);

  const keywordStats = dreamService.statsByType(range, 5);
  const keywordList = keywordStats[activeType] || [];
  const maxKeywordCount = keywordList.reduce((max, item) => Math.max(max, item.count), 0) || 1;

  const tools = [
    {
      id: 'alarm',
      icon: '◷',
      name: '醒来计划',
      note: home.alarmNote,
      active: home.alarmActive,
      onClick: () => navigate('/alarm'),
    },
    {
      id: 'sleep',
      icon: '♪',
      name: '助眠音乐',
      note: '10 种合成音色',
      active: false,
      onClick: () => navigate('/sleep'),
    },
    {
      id: 'square',
      icon: '✧',
      name: copy.home.squareTitle,
      note: unreadCount > 0 ? `${unreadCount} 条新消息` : '去看看别人分享的梦境吧！',
      active: unreadCount > 0,
      onClick: () => navigate('/square'),
    },
  ];

  const quickEntries = [
    {
      id: 'archive',
      icon: '▤',
      name: '梦境档案',
      note: home.dreamCount ? `${home.dreamCount} 条梦境记录` : '还没有梦境记录',
      to: '/archive',
    },
    {
      id: 'tarot',
      icon: '✦',
      name: copy.home.tarotTitle,
      note: copy.home.tarotNote,
      to: '/tarot',
    },
    {
      id: 'alarm',
      icon: '◷',
      name: '醒来计划',
      note: home.alarmNote,
      to: '/alarm',
    },
    {
      id: 'square',
      icon: '✧',
      name: copy.home.squareTitle,
      note: copy.home.squareNote,
      to: '/square',
    },
  ];

  return (
    <div className="home-page">
      <div className="home-stars" aria-hidden="true" />

      <SiteHeader />

      <div className="home-inner">
        {home.morningGreeting && !morningDismissed ? (
          <section className="morning-prompt">
            <div className="morning-prompt__copy">
              <p className="morning-prompt__title">早安</p>
              <p className="morning-prompt__note">{home.morningGreeting}</p>
            </div>
            <div className="morning-prompt__actions">
              <Button size="sm" onClick={() => navigate('/dream-record')}>
                记下昨晚的梦
              </Button>
              <button
                type="button"
                className="morning-prompt__close"
                onClick={() => setMorningDismissed(true)}
              >
                稍后
              </button>
            </div>
          </section>
        ) : null}

        <div className="home-layout">
          <aside className="home-rail" aria-label="工具">
            <button type="button" className="tarot-banner" onClick={() => navigate('/tarot')}>
              <span className="tarot-symbol" aria-hidden="true">
                ✦
              </span>
              <span className="tarot-copy">
                <span className="tarot-title">{copy.home.tarotTitle}</span>
                <span className="tarot-note">{copy.home.tarotNote}</span>
              </span>
              <span className="tarot-arrow" aria-hidden="true">
                ›
              </span>
            </button>

            <div className="rail-tools">
              {tools.map((tool) => (
                <button
                  type="button"
                  className="tool-card"
                  key={tool.id}
                  onClick={tool.onClick}
                >
                  {tool.active ? <span className="tool-dot" aria-hidden="true" /> : null}
                  <span className="tool-icon" aria-hidden="true">
                    {tool.icon}
                  </span>
                  <span className="tool-copy">
                    <span className="tool-name">{tool.name}</span>
                    <span className="tool-note">{tool.note}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="rail-foot">
              <button type="button" className="rail-link" onClick={() => navigate('/privacy')}>
                隐私与数据
              </button>
              <span>本地保存 · 无需登录</span>
            </div>
          </aside>

          <main className="home-main">
            <section className="home-greeting">
              <p className="home-greeting__kicker">{copy.home.kicker}</p>
              <h1 className="home-greeting__title">
                {copy.home.greetHello}
                <span className="home-greeting__name">{home.displayName}</span>
              </h1>
            </section>

            <div className="home-overview">
              <section className="record-card">
                <div className="record-moon" aria-hidden="true">
                  <span className="record-moon__disc" />
                  <span className="record-moon__stars" />
                </div>
                <div className="record-copy">
                  <p className="record-title">{copy.home.recordCardTitle}</p>
                  <p className="record-note">{copy.home.recordNote}</p>
                </div>
                <Button className="record-button" onClick={() => navigate('/dream-record')}>
                  <span className="record-pen" aria-hidden="true">
                    ✦
                  </span>
                  {copy.home.recordCta}
                </Button>
              </section>

              <section className="keyword-card">
                <div className="keyword-head">
                  <h2 className="keyword-title">{copy.home.keywordTitle}</h2>
                  <div className="range-row">
                    {RANGES.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={`range-item${range === item.id ? ' is-active' : ''}`}
                        aria-pressed={range === item.id}
                        onClick={() => setRange(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="keyword-tabs" role="tablist" aria-label="关键词类型">
                  {KEYWORD_TABS.map((tab) => (
                    <button
                      type="button"
                      role="tab"
                      key={tab.id}
                      className={`keyword-tab${activeType === tab.id ? ' is-active' : ''}`}
                      aria-selected={activeType === tab.id}
                      onClick={() => setActiveType(tab.id)}
                    >
                      {tab.name}
                    </button>
                  ))}
                </div>

                {keywordList.length ? (
                  <div className="keyword-chart">
                    {keywordList.map((item, index) => (
                      <button
                        type="button"
                        className={`keyword-bar keyword-bar--tone-${index % 5}`}
                        key={item.word}
                        aria-label={`${item.word}，出现 ${item.count} 次`}
                        onClick={() =>
                          navigate(`/archive?keyword=${encodeURIComponent(item.word)}`)
                        }
                      >
                        <span className="keyword-bar__plot">
                          <span
                            className="keyword-bar__fill"
                            style={{
                              height: `${Math.max(12, Math.round((item.count / maxKeywordCount) * 80))}%`,
                            }}
                          >
                            <span className="keyword-bar__count">{item.count}</span>
                            <span className="keyword-bar__gloss" aria-hidden="true" />
                            <span className="keyword-bar__sparkle" aria-hidden="true" />
                          </span>
                        </span>
                        <span className="keyword-bar__word">{item.word}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="keyword-empty">
                    {home.hasDreams
                      ? '这段时间还没有重复出现的意象。'
                      : '记下几个梦，这里会慢慢长出线索。'}
                  </p>
                )}
              </section>
            </div>

            <section className="home-quick" aria-label="常用功能">
              <div className="section-heading">
                <h2>常用功能</h2>
                <span className="section-hint">从这里开始</span>
              </div>
              <div className="home-quick__grid">
                {quickEntries.map((item) => (
                  <button
                    type="button"
                    className="quick-tile"
                    key={item.id}
                    onClick={() => navigate(item.to)}
                  >
                    <span className="quick-tile__icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="quick-tile__copy">
                      <span className="quick-tile__name">{item.name}</span>
                      <span className="quick-tile__note">{item.note}</span>
                    </span>
                    <span className="quick-tile__arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="recent-section">
              <div className="section-heading">
                <h2>{copy.home.recent}</h2>
                <button type="button" className="section-link" onClick={() => navigate('/archive')}>
                  {copy.home.viewAll} <span aria-hidden="true">›</span>
                </button>
              </div>

              {home.hasDreams ? (
                <div className="recent-list">
                  {home.recentDreams.map((dream, index) => (
                    <button
                      type="button"
                      className={`dream-card dream-card--${index % 3}`}
                      key={dream.id}
                      onClick={() => navigate(`/dream-result?id=${encodeURIComponent(dream.id)}`)}
                    >
                      <span className="dream-date">{dream.dateLabel}</span>
                      <span className="dream-heading">
                        <span className="dream-theme">{dream.themeName}</span>
                        <span className="dream-title">{dream.title}</span>
                      </span>
                      <span className="dream-summary">{dream.summary}</span>
                      <span className="dream-footer">
                        <span className="dream-mood">{dream.mood}</span>
                        <span className="dream-arrow" aria-hidden="true">
                          ›
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="recent-empty">
                  <p className="recent-empty-note">{copy.dream.emptyNote}</p>
                  <button
                    type="button"
                    className="recent-empty-cta"
                    onClick={() => navigate('/dream-record')}
                  >
                    {copy.dream.emptyCta} ›
                  </button>
                </div>
              )}
            </section>
          </main>
        </div>
      </div>

      <TourModal open={tourOpen} onClose={closeTour} />
    </div>
  );
}
