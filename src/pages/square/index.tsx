import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Page from '@/components/Page/Page';
import { copy } from '@/config/copy';
import { SQUARE_SAMPLES } from '@/data/square-samples';
import './page.css';

const SORTS = [
  { id: 'latest', label: '最新' },
  { id: 'liked', label: '共鸣最多' },
] as const;

type SortId = (typeof SORTS)[number]['id'];

export default function SquarePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sort: SortId = searchParams.get('sort') === 'liked' ? 'liked' : 'latest';
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const samples = useMemo(() => {
    const list = SQUARE_SAMPLES.slice();
    if (sort === 'liked') list.sort((a, b) => b.likes - a.likes);
    return list;
  }, [sort]);

  const switchSort = (next: SortId) => {
    setSearchParams(next === 'liked' ? { sort: 'liked' } : {}, { replace: true });
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <Page className="square-page" title={copy.square.title} showBack backTo="/" width="wide">
      <header className="square-head">
        <h2 className="square-title">别人的梦，也是一面镜子</h2>
        <p className="square-intro">{copy.square.intro}</p>
      </header>

      <div className="sort-row">
        {SORTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`sort-item${sort === item.id ? ' active' : ''}`}
            onClick={() => switchSort(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="post-list">
        {samples.map((sample) => {
          const expanded = expandedIds.has(sample.id);
          return (
            <button
              key={sample.id}
              type="button"
              className="post-card"
              aria-expanded={expanded}
              onClick={() => toggleExpanded(sample.id)}
            >
              <span className="post-top">
                <span className="post-avatar" aria-hidden="true">
                  {sample.initial}
                </span>
                <span className="post-meta">
                  <span className="post-name">{sample.nickname}</span>
                  <span className="post-time">{sample.time}</span>
                </span>
                <span className="post-badge">{copy.square.badge}</span>
              </span>

              <span className={`post-summary${expanded ? ' is-expanded' : ''}`}>
                {sample.summary}
              </span>

              <span className="post-footer">
                <span className="post-tag">{sample.mood}</span>
                <span className="post-counts">
                  <span className="post-count" aria-hidden="true">
                    ♡
                  </span>
                  <span className="post-count" aria-hidden="true">
                    ◌
                  </span>
                  <span className="post-toggle">{expanded ? '收起' : '展开'}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="square-foot">只读示例 · 真实发布与评论将在后续版本开放</p>
    </Page>
  );
}
