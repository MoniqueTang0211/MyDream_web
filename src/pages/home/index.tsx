import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components';
import { copy } from '@/config/copy';
import { alarm as alarmService, dream as dreamService } from '@/services';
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
  hasDreams: boolean;
  alarmActive: boolean;
  alarmNote: string;
};

function loadHome(): HomeData {
  const dreams = dreamService.list();
  const alarm = alarmService.summary();
  const summary = alarm.ok ? alarm.data : null;
  const alarmActive = Boolean(summary && summary.nextWakeAt);

  return {
    recentDreams: dreams.slice(0, 5).map((dream) => ({
      ...dream,
      themeName: dreamService.getThemeForDream(dream)?.name || '未命名主题',
    })),
    hasDreams: dreams.length > 0,
    alarmActive,
    alarmNote: alarmActive && summary ? summary.wakeText : '设一个温柔的提醒',
  };
}

function CloudLayer({ variant }: { variant: 'back' | 'front' }) {
  return (
    <span className={`profile-cloud profile-cloud--${variant}`} aria-hidden="true">
      <span className="profile-cloud__base" />
      {[1, 2, 3, 4].map((item) => (
        <span key={item} className={`profile-cloud__lobe profile-cloud__lobe--${item}`} />
      ))}
    </span>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [home, setHome] = useState<HomeData>(loadHome);
  const [range, setRange] = useState<RangeId>('week');
  const [activeType, setActiveType] = useState<KeywordType>('scene');

  useEffect(() => {
    setHome(loadHome());
  }, [location.key]);

  const keywordStats = dreamService.statsByType(range, 5);
  const keywordList = keywordStats[activeType] || [];

  const tools = [
    {
      id: 'alarm',
      icon: '◷',
      name: '睡前闹钟',
      note: home.alarmNote,
      active: home.alarmActive,
      onClick: () => navigate('/alarm'),
    },
    {
      id: 'sleep',
      icon: '♪',
      name: '助眠音乐',
      note: '雨夜与海',
      active: false,
      onClick: () => navigate('/sleep'),
    },
    {
      id: 'square',
      icon: '✧',
      name: copy.home.squareTitle,
      note: '示例梦境',
      active: false,
      onClick: () => navigate('/square'),
    },
  ];

  return (
    <div className="home-page">
      <div className="home-stars" aria-hidden="true" />

      <div className="home-topbar-wrap">
        <header className="home-topbar">
          <div className="home-brand">
            <span className="home-eyebrow">{copy.brand.journal}</span>
            <span className="home-brand-name">{copy.brand.archive}</span>
          </div>

          <nav className="home-nav" aria-label="主导航">
            <button type="button" className="home-nav__item is-active" aria-current="page">
              首页
            </button>
            <button type="button" className="home-nav__item" onClick={() => navigate('/archive')}>
              梦境档案
            </button>
            <button type="button" className="home-nav__item" onClick={() => navigate('/square')}>
              梦境广场
            </button>
            <button type="button" className="home-nav__item" onClick={() => navigate('/tarot')}>
              {copy.home.tabTarot}
            </button>
          </nav>

          <div className="home-actions">
            <Button size="sm" className="home-record-cta" onClick={() => navigate('/dream-record')}>
              记录梦境
            </Button>
            <button
              type="button"
              className="home-profile"
              onClick={() => navigate('/profile')}
              aria-label="我的"
            >
              <CloudLayer variant="back" />
              <CloudLayer variant="front" />
              <span className="profile-label">我</span>
            </button>
          </div>
        </header>
      </div>

      <div className="home-inner">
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
            <section className="home-hero-row">
              <div className="home-hero">
                <p className="home-hero__kicker">{copy.home.kicker}</p>
                <h1 className="home-hero__title">
                  <span>{copy.home.greetHello}</span>
                  <span className="home-hero__name">{copy.home.greetName}</span>
                </h1>
              </div>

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
                <div className="keyword-grid">
                  {keywordList.map((item) => (
                    <button
                      type="button"
                      className="keyword-pill"
                      key={item.word}
                      onClick={() =>
                        navigate(`/archive?keyword=${encodeURIComponent(item.word)}`)
                      }
                    >
                      <span className="keyword-word">{item.word}</span>
                      <span className="keyword-count">{item.count}</span>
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
          </main>
        </div>
      </div>

      <nav className="home-tabbar" aria-label="底部导航">
        <button type="button" className="home-tab is-active" aria-current="page">
          <span className="home-tab__icon" aria-hidden="true">
            ⌂
          </span>
          <span>首页</span>
        </button>
        <button type="button" className="home-tab" onClick={() => navigate('/archive')}>
          <span className="home-tab__icon" aria-hidden="true">
            ▣
          </span>
          <span>梦境</span>
        </button>
        <button type="button" className="home-tab" onClick={() => navigate('/tarot')}>
          <span className="home-tab__icon" aria-hidden="true">
            ✦
          </span>
          <span>{copy.home.tabTarot}</span>
        </button>
        <button type="button" className="home-tab" onClick={() => navigate('/profile')}>
          <span className="person-icon" aria-hidden="true" />
          <span>我的</span>
        </button>
      </nav>
    </div>
  );
}
