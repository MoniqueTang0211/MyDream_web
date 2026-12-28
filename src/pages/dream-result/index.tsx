import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Modal, useToast } from '@/components';
import Page from '@/components/Page/Page';
import { copy } from '@/config/copy';
import { squareMode } from '@/config/features';
import { dream as dreamService, square as squareService } from '@/services';
import type { Dream, DreamThemeSummary } from '@/services/types';
import './page.css';

type ResultState = {
  dream: Dream | null;
  theme: DreamThemeSummary | null;
};

function loadResult(idParam: string, themeParam: string): ResultState {
  let dream: Dream | null = null;

  if (idParam) {
    dream = dreamService.ensureReading(idParam);
  }
  if (!dream && themeParam) {
    const theme = dreamService.getTheme(themeParam);
    if (theme) dream = dreamService.ensureReading(theme.latest.id);
  }

  return {
    dream,
    theme: dream ? dreamService.getTheme(dream.themeId) : null,
  };
}

export default function DreamResultPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const idParam = searchParams.get('id') ?? '';
  const themeParam = searchParams.get('theme') ?? '';
  const [result, setResult] = useState<ResultState>(() => loadResult(idParam, themeParam));
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    setResult(loadResult(idParam, themeParam));
  }, [idParam, themeParam, location.key]);

  const dream = result.dream;

  if (!dream) {
    return (
      <Page className="dream-result-page" title={copy.dream.resultNav} showBack>
        <div className="result-empty">
          <div className="result-empty-icon" aria-hidden="true" />
          <p className="result-empty-title">还没有可以回看的梦</p>
          <p className="result-empty-note">先记录一个梦，这里会出现它的线索。</p>
          <Button
            variant="secondary"
            className="result-empty-cta"
            onClick={() => navigate('/dream-record')}
          >
            记录一个梦
          </Button>
        </div>
      </Page>
    );
  }

  const theme = result.theme;
  const themePanel = theme ? (
    <section className="theme-panel" aria-label="梦主题时间线">
      <p className="theme-eyebrow">梦主题</p>
      <h2 className="theme-panel__name">{theme.name}</h2>
      <p className="theme-panel__meta">
        {theme.segmentCount} 段 · 最近 {theme.latest.dateLabel}
      </p>

      <ol className="theme-timeline">
        {theme.segments.map((segment) => {
          const current = segment.id === dream.id;
          return (
            <li className={`theme-segment${current ? ' is-current' : ''}`} key={segment.id}>
              <button
                type="button"
                className="theme-segment__btn"
                aria-current={current ? 'true' : undefined}
                onClick={() => navigate(`/dream-result?id=${encodeURIComponent(segment.id)}`)}
              >
                <span className="theme-segment__date">
                  {segment.dateLabel}
                  {current ? ' · 当前' : ''}
                </span>
                <span className="theme-segment__title">{segment.title}</span>
                <span className="theme-segment__summary">{segment.summary}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="theme-panel__hint">点击任意一段，查看当时的梦。</p>
    </section>
  ) : undefined;

  const hasInsight = dream.themes.length > 0 || dream.symbols.length > 0;

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    const response = await squareService.publish(dream.id);
    setPublishing(false);
    if (!response.ok) {
      toast.show(response.error.message, { type: 'error' });
      return;
    }
    setPublishOpen(false);
    toast.show('已发布到梦境广场', { type: 'success' });
  };

  return (
    <>
      <Page className="dream-result-page" title={copy.dream.resultNav} showBack aside={themePanel}>
        <div className="result-main">
          <section className="result-summary">
            <p className="result-date">{dream.dateLabel}</p>
            <h2 className="result-title">{dream.title}</h2>
            <p className="result-summary__text">{dream.content || dream.summary}</p>
          </section>

          {hasInsight ? (
            <section className="insight-card">
              {dream.themes.length ? (
                <div className="insight-section">
                  <p className="block-label">{copy.dream.themeLabel}</p>
                  <div className="theme-row">
                    {dream.themes.map((item) => (
                      <span className="theme-chip" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {dream.symbols.length ? (
                <div className="insight-section">
                  <p className="block-label">梦里的意象</p>
                  <div className="symbol-row">
                    {dream.symbols.map((item) => (
                      <span className="symbol-tag" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="reading-card">
            <h2 className="reading-title">{copy.dream.readingTitle}</h2>
            <p className="reading-copy">{dream.reading}</p>
            <p className="source-note">{copy.dream.sourceLocal}</p>
          </section>

          <p className="result-notice">{copy.disclaimer}</p>

          <section className="result-actions" aria-label="梦境操作">
            <Button
              size="sm"
              onClick={() => navigate(`/dream-card?id=${encodeURIComponent(dream.id)}`)}
            >
              {copy.dream.cardCta}
            </Button>
            {squareMode === 'live' ? (
              <Button size="sm" variant="secondary" onClick={() => setPublishOpen(true)}>
                发布到广场
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/dream-record?id=${encodeURIComponent(dream.id)}`)}
            >
              编辑梦境
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/dream-record?continueFrom=${encodeURIComponent(dream.id)}`)}
            >
              续梦
            </Button>
            <div className="result-links">
              <button
                type="button"
                className="result-link"
                onClick={() => navigate('/dream-record', { replace: true })}
              >
                {copy.dream.recordAgain}
              </button>
              <span className="result-link-sep" aria-hidden="true">
                ·
              </span>
              <button type="button" className="result-link" onClick={() => navigate('/')}>
                {copy.dream.backHome}
              </button>
            </div>
          </section>
        </div>
      </Page>

      <Modal
        open={publishOpen}
        title="发布到广场"
        confirmText={publishing ? '发布中…' : '确认发布'}
        onConfirm={handlePublish}
        onCancel={() => {
          if (!publishing) setPublishOpen(false);
        }}
        closeOnMask={!publishing}
      >
        <p>发布后，这段梦境的标题与正文会公开展示，其他用户都能看到。</p>
        <p>发布前会进行内容审核：包含手机号、QQ 等联系方式或违规词的内容会被拦截。</p>
      </Modal>
    </>
  );
}
