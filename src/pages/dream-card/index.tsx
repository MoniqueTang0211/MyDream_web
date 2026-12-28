import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Page, useToast } from '@/components';
import { download } from '@/platform';
import { card, dream as dreamService, quota } from '@/services';
import type { Dream, QuotaStatus } from '@/services/types';
import { draw, getCanvasContext, loadAssets, loadBackground } from '@/utils/dream-card-canvas';
import './page.css';

function resolveDream(idParam: string, themeParam: string): Dream | null {
  if (idParam) return dreamService.get(idParam);
  if (themeParam) {
    const theme = dreamService.getTheme(themeParam);
    if (theme) return theme.latest;
  }
  return dreamService.list()[0] || null;
}

export default function DreamCardPage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [searchParams] = useSearchParams();
  const idParam = searchParams.get('id') ?? '';
  const themeParam = searchParams.get('theme') ?? '';

  const dream = useMemo(() => resolveDream(idParam, themeParam), [idParam, themeParam]);
  const [templateId, setTemplateId] = useState('night-sea');
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatus>(() => quota.getStatus());
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const spec = useMemo(() => card.buildSpec(dream, templateId), [dream, templateId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = getCanvasContext(canvas);
    if (!ctx) return;

    let cancelled = false;
    void Promise.all([loadAssets(canvas, spec), loadBackground(spec)]).then(
      ([images, background]) => {
        if (cancelled) return;
        draw(ctx, spec, images, background);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [spec]);

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!dream || !canvas) return;

    if (!quotaStatus.allowed) {
      show(`今日次数已用完，${quotaStatus.nextAvailable} 后可再生成`, { type: 'error' });
      return;
    }

    setExporting(true);
    canvas.toBlob((blob) => {
      setExporting(false);
      if (!blob) {
        show('生成失败，请重试', { type: 'error' });
        return;
      }
      if (download(blob, `dream-${dream.id}.png`)) {
        setQuotaStatus(quota.consume());
        show('梦境卡已保存', { type: 'success' });
      } else {
        show('保存失败，当前浏览器不支持下载', { type: 'error' });
      }
    }, 'image/png');
  };

  if (!dream) {
    return (
      <Page className="dream-card-page" title="梦境卡" showBack>
        <div className="card-empty">
          <div className="card-empty-icon" aria-hidden="true" />
          <p className="card-empty-title">还没有可以生成卡片的梦</p>
          <p className="card-empty-note">先记录一个梦，就能为它生成一张梦境卡。</p>
          <Button
            variant="secondary"
            className="card-empty-cta"
            onClick={() => navigate('/dream-record')}
          >
            记录一个梦
          </Button>
        </div>
      </Page>
    );
  }

  return (
    <Page className="dream-card-page" title="梦境卡" showBack>
      <div className="card-main">
        <section className="template-picker" aria-label="选择模板">
          {card.TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className={`template-chip${template.id === templateId ? ' is-active' : ''}`}
              aria-pressed={template.id === templateId}
              onClick={() => setTemplateId(template.id)}
            >
              {template.name}
            </button>
          ))}
        </section>

        <div className="card-soon" role="note">
          <span className="card-soon__icon" aria-hidden="true">
            ✦
          </span>
          <span className="card-soon__text">
            <span className="card-soon__title">AI 意象生成 · 即将上线</span>
            <span className="card-soon__note">很快就能根据你的梦境生成专属插画，敬请期待</span>
          </span>
        </div>

        <div className="card-preview">
          <canvas ref={canvasRef} aria-label="梦境卡预览" />
        </div>

        <p className="card-quota">
          {quotaStatus.allowed
            ? `今日还可生成 ${quotaStatus.remaining} 张`
            : `今日次数已用完，${quotaStatus.nextAvailable} 后可再生成`}
        </p>

        <Button variant="primary" block loading={exporting} onClick={handleExport}>
          保存梦境卡
        </Button>
      </div>
    </Page>
  );
}
