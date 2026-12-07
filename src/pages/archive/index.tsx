import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components';
import Page from '@/components/Page/Page';
import { copy } from '@/config/copy';
import { dream as dreamService } from '@/services';
import type { DreamThemeSummary } from '@/services/types';
import './page.css';

export default function ArchivePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = searchParams.get('keyword') ?? '';
  const [themes, setThemes] = useState<DreamThemeSummary[]>([]);

  useEffect(() => {
    setThemes(dreamService.listThemes());
  }, [keyword, location.key]);

  const visibleThemes = useMemo(() => {
    if (!keyword) return themes;
    return themes.filter((theme) =>
      theme.segments.some((segment) =>
        (segment.keywords || []).some((item) => item.word === keyword),
      ),
    );
  }, [themes, keyword]);

  const totalSegments = themes.reduce((sum, theme) => sum + theme.segmentCount, 0);
  const hasKeyword = Boolean(keyword);
  const empty = visibleThemes.length === 0;
  const countText = hasKeyword
    ? `筛选到 ${visibleThemes.length} 个主题`
    : `共 ${themes.length} 个梦主题 · ${totalSegments} 段记录`;

  return (
    <Page className="archive-page" title="梦境档案" showBack backTo="/" width="wide">
      <header className="archive-head">
        <h2 className="archive-title">梦境日记</h2>
        <p className="archive-count">{countText}</p>
      </header>

      {hasKeyword ? (
        <div className="filter-row">
          <span className="filter-label">筛选：{keyword}</span>
          <button
            type="button"
            className="filter-clear"
            onClick={() => setSearchParams({}, { replace: true })}
          >
            清除
          </button>
        </div>
      ) : null}

      {empty ? (
        <div className="archive-empty">
          <div className="archive-empty-icon" aria-hidden="true" />
          <p className="archive-empty-title">
            {hasKeyword ? '没有找到相关的梦' : '还没有梦境记录'}
          </p>
          <p className="archive-empty-note">
            {hasKeyword ? '换一个关键词试试，或者先记录新的梦。' : copy.dream.emptyNote}
          </p>
          {hasKeyword ? null : (
            <Button
              variant="secondary"
              className="archive-empty-cta"
              onClick={() => navigate('/dream-record')}
            >
              {copy.dream.emptyCta}
            </Button>
          )}
        </div>
      ) : (
        <div className="archive-list">
          {visibleThemes.map((theme) => (
            <article className="theme-card" key={theme.id}>
              <button
                type="button"
                className="theme-card__main"
                onClick={() => navigate(`/dream-result?theme=${encodeURIComponent(theme.id)}`)}
              >
                <span className="theme-name">{theme.name}</span>
                <span className="theme-meta">
                  {theme.segmentCount} 段 · 最近 {theme.latest.dateLabel}
                </span>
                {theme.segmentCount > 1 || theme.latest.title !== theme.name ? (
                  <span className="theme-latest">最近一段：{theme.latest.title}</span>
                ) : null}
                <span className="theme-summary">{theme.latest.summary}</span>
              </button>
              <div className="theme-actions">
                <button
                  type="button"
                  className="theme-action"
                  onClick={() => navigate(`/dream-record?id=${encodeURIComponent(theme.latest.id)}`)}
                >
                  编辑最近一段
                </button>
                <button
                  type="button"
                  className="theme-action theme-action--primary"
                  onClick={() =>
                    navigate(`/dream-record?continueFrom=${encodeURIComponent(theme.latest.id)}`)
                  }
                >
                  续梦
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </Page>
  );
}
