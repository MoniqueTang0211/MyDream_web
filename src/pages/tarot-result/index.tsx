import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Page } from '@/components';
import { copy } from '@/config/copy';
import { tarot as tarotService } from '@/services';
import type { TarotDetail } from '@/services/types';
import './page.css';

export default function TarotResultPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const id = params.get('id') || '';

  const [detail, setDetail] = useState<TarotDetail | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!id) {
      setMissing(true);
      return;
    }
    const reading = tarotService.get(id);
    if (!reading) {
      setMissing(true);
      return;
    }
    setDetail(tarotService.detail(reading));
    setMissing(false);
  }, [id]);

  const dateText = useMemo(() => {
    if (!detail) return '';
    return new Date(detail.createdAt).toLocaleString();
  }, [detail]);

  return (
    <Page className="tarot-result" title={copy.tarot.resultNav} showBack backTo="/tarot">
      {missing || !detail ? (
        <div className="tarot-result__empty">
          <p className="tarot-result__empty-text">{missing ? '没有找到这次抽牌记录。' : '读取中…'}</p>
          <Button onClick={() => navigate('/tarot')}>{copy.tarot.connect}</Button>
        </div>
      ) : (
        <div className="result-body">
          <header className="result-head">
            <h1 className="tarot-result__title">{copy.tarot.resultTitle}</h1>
            <div className="result-meta">
              <span className="result-meta__pill">{detail.spreadName}</span>
              {detail.topicName ? (
                <span className="result-meta__pill result-meta__pill--muted">{detail.topicName}</span>
              ) : null}
              <time className="result-meta__time">{dateText}</time>
            </div>
          </header>

          {detail.summary ? <p className="result-summary">{detail.summary}</p> : null}

          <section className="result-section">
            <h2 className="result-section__title">抽到的牌</h2>
            <ul className="card-list">
              {detail.cards.map((card) => {
                // detail 阶段已由 service 拼好完整地址，这里直接用，避免二次拼接
                const imgSrc = card.image || '';
                return (
                <li key={card.position} className="card-item">
                  <div className="card-item__thumb">
                    <span className="card-item__placeholder" aria-hidden="true">
                      {card.symbol}
                    </span>
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={card.name}
                        loading="lazy"
                        className={card.reversed ? 'is-reversed' : undefined}
                        onError={(event) => {
                          (event.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : null}
                    {card.reversed ? (
                      <span className="card-item__reversed">{copy.tarot.reversedTag}</span>
                    ) : null}
                  </div>
                  <div className="card-item__body">
                    <h3 className="card-item__name">{card.name}</h3>
                    <p className="card-item__pos">{card.positionLabel}</p>
                    {card.keywords.length ? (
                      <div className="card-item__tags">
                        {card.keywords.map((word) => (
                          <span key={word} className="card-item__tag">
                            {word}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
                );
              })}
            </ul>
          </section>

          <section className="result-section">
            <h2 className="result-section__title">{copy.tarot.closingTitle}</h2>
            <ol className="interp-list">
              {detail.interpretation.cards.map((item, index) => (
                <li key={index} className="interp-item">
                  <p className="interp-item__label">{item.positionLabel}</p>
                  <p className="interp-item__text">{item.text}</p>
                  <p className="interp-item__caution">{item.caution}</p>
                </li>
              ))}
            </ol>
            <p className="result-closing">{detail.interpretation.closing}</p>
          </section>

          <p className="result-disclaimer">{copy.disclaimer}</p>

          <footer className="result-foot">
            <p className="result-foot__line">{copy.tarot.notice}</p>
            <p className="result-foot__line result-foot__line--muted">{copy.tarot.sourceLocal}</p>
            <p className="result-foot__line result-foot__line--muted">{copy.tarot.sourceAi}</p>
          </footer>

          <div className="result-actions">
            <Button
              variant="primary"
              onClick={() =>
                navigate('/tarot', { state: { resume: { spreadId: detail.spreadId, topic: detail.topic } } })
              }
            >
              {copy.tarot.again}
            </Button>
            <Button onClick={() => navigate('/')}>{copy.tarot.home}</Button>
          </div>
        </div>
      )}
    </Page>
  );
}
