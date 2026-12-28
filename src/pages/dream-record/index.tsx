import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Modal } from '@/components';
import Page from '@/components/Page/Page';
import { useToast } from '@/components/Toast/useToast';
import { copy } from '@/config/copy';
import { data as dataService, dream as dreamService } from '@/services';
import type { Dream, DreamDraftMode } from '@/services/types';
import './page.css';

const MOODS = ['平静', '喜悦', '困惑', '焦虑', '恐惧'];
const DRAFT_DELAY = 400;

function resolveInitial(mode: DreamDraftMode, targetId: string) {
  if (mode === 'new') {
    return {
      valid: true,
      dream: null as Dream | null,
      themeName: '',
      title: '',
      content: '',
      mood: '平静',
    };
  }

  const dream = dreamService.get(targetId);
  if (!dream) {
    return {
      valid: false,
      dream: null as Dream | null,
      themeName: '',
      title: '',
      content: '',
      mood: '平静',
    };
  }

  const themeName = dreamService.getThemeForDream(dream)?.name || dream.title;
  if (mode === 'edit') {
    return {
      valid: true,
      dream,
      themeName,
      title: dream.title,
      content: dream.content,
      mood: dream.mood,
    };
  }

  return { valid: true, dream, themeName, title: '', content: '', mood: '平静' };
}

export default function DreamRecordPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('id') ?? '';
  const continueFrom = editId ? '' : (searchParams.get('continueFrom') ?? '');
  const mode: DreamDraftMode = editId ? 'edit' : continueFrom ? 'continue' : 'new';
  const targetId = editId || continueFrom;
  const draftKey = `${mode}:${targetId || 'new'}`;

  const initial = useMemo(() => resolveInitial(mode, targetId), [mode, targetId]);
  const draft = useMemo(() => dataService.readDrafts()[draftKey], [draftKey]);
  const resolved = useMemo(() => {
    if (!initial.valid || !draft) return initial;
    return {
      ...initial,
      themeName: draft.themeName,
      title: draft.title,
      content: draft.content,
      mood: draft.mood,
    };
  }, [initial, draft]);

  const [themeName, setThemeName] = useState(resolved.themeName);
  const [title, setTitle] = useState(resolved.title);
  const [content, setContent] = useState(resolved.content);
  const [mood, setMood] = useState(resolved.mood);
  const [ready, setReady] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!initial.valid) return;
    savingRef.current = false;
    setThemeName(resolved.themeName);
    setTitle(resolved.title);
    setContent(resolved.content);
    setMood(resolved.mood);
    setReady(true);
  }, [initial, resolved]);

  useEffect(() => {
    if (initial.valid) return;
    toast.show('没有找到这段梦', { type: 'warn' });
    navigate('/archive', { replace: true });
  }, [initial.valid, navigate, toast]);

  useEffect(() => {
    if (!ready || !initial.valid) return;
    const timer = window.setTimeout(() => {
      if (savingRef.current) return;
      dataService.writeDraft(draftKey, {
        mode,
        targetId,
        themeName,
        title,
        content,
        mood,
        savedAt: Date.now(),
      });
    }, DRAFT_DELAY);
    return () => window.clearTimeout(timer);
  }, [ready, initial.valid, draftKey, mode, targetId, themeName, title, content, mood]);

  if (!initial.valid) return null;

  const navTitle =
    mode === 'edit' ? '编辑梦境' : mode === 'continue' ? '续梦' : copy.dream.recordNav;
  const submitLabel = mode === 'edit' ? '保存修改' : copy.dream.saveAndRead;
  const themeFallback = mode === 'new' ? '给这个梦主题起个名字' : '梦主题名称';

  const handleSave = () => {
    if (savingRef.current) return;
    const trimmed = content.trim();
    if (!trimmed) {
      toast.show('先写下一点梦境片段', { type: 'info' });
      return;
    }

    savingRef.current = true;
    let saved: Dream | null = null;
    if (mode === 'edit') {
      saved = dreamService.update(targetId, { title, content: trimmed, mood, themeName });
    } else if (mode === 'continue') {
      saved = dreamService.continueDream(targetId, { title, content: trimmed, mood, themeName });
    } else {
      saved = dreamService.create({ title, content: trimmed, mood, themeName });
    }

    if (!saved) {
      savingRef.current = false;
      toast.show('保存失败，请稍后再试', { type: 'error' });
      return;
    }

    dataService.clearDraft(draftKey);
    navigate(`/dream-result?id=${encodeURIComponent(saved.id)}`, { replace: true });
  };

  const handleDelete = () => {
    if (savingRef.current) return;
    savingRef.current = true;
    dreamService.remove(targetId);
    if (dreamService.get(targetId)) {
      savingRef.current = false;
      toast.show('删除失败，请稍后再试', { type: 'error' });
      return;
    }
    dataService.clearDraft(`edit:${targetId}`);
    dataService.clearDraft(`continue:${targetId}`);
    setDeleteOpen(false);
    toast.show('这段梦境已删除', { type: 'success' });
    navigate('/archive', { replace: true });
  };

  return (
    <>
      <Page className="dream-record-page" title={navTitle} showBack backTo="/">
        <div className="form">
          {mode === 'continue' && initial.dream ? (
            <div className="record-banner">
              <p className="record-banner__title">续写《{themeName || initial.dream.title}》</p>
              <p className="record-banner__note">
                接在「{initial.dream.title}」之后 · {initial.dream.dateLabel}
              </p>
            </div>
          ) : null}

          <label className="field-label" htmlFor="record-theme">
            梦主题
          </label>
          <input
            id="record-theme"
            className="title-input"
            value={themeName}
            maxLength={20}
            placeholder={themeFallback}
            onChange={(event) => setThemeName(event.target.value)}
          />
          <p className="field-note">同一主题下的续梦会放在一起；留空时使用这段梦的标题。</p>

          <label className="field-label" htmlFor="record-title">
            {copy.dream.titleLabel}
          </label>
          <input
            id="record-title"
            className="title-input"
            value={title}
            maxLength={20}
            placeholder={copy.dream.titlePlaceholder}
            onChange={(event) => setTitle(event.target.value)}
          />

          <label className="field-label" htmlFor="record-content">
            {copy.dream.contentLabel}
          </label>
          <textarea
            id="record-content"
            className="dream-input"
            value={content}
            maxLength={500}
            placeholder={copy.dream.contentPlaceholder}
            onChange={(event) => setContent(event.target.value)}
          />
          <p className="privacy-note">默认仅自己可见；登录后会同步到你的云端账号。</p>

          <div className="field-label">{copy.dream.moodLabel}</div>
          <div className="moods" role="group" aria-label={copy.dream.moodLabel}>
            {MOODS.map((item) => (
              <button
                key={item}
                type="button"
                className={`mood-chip${mood === item ? ' is-selected' : ''}`}
                aria-pressed={mood === item}
                onClick={() => setMood(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <Button variant="primary" block className="record-submit" onClick={handleSave}>
          {submitLabel}
        </Button>
        {mode === 'edit' ? (
          <button type="button" className="record-delete" onClick={() => setDeleteOpen(true)}>
            删除这段梦
          </button>
        ) : null}
      </Page>

      {mode === 'edit' ? (
        <Modal
          open={deleteOpen}
          title="删除这段梦"
          confirmText="确认删除"
          onConfirm={handleDelete}
          onCancel={() => setDeleteOpen(false)}
          closeOnMask={false}
        >
          <p>删除后不可恢复，这段梦境将从你的记录中永久移除，确定继续吗？</p>
        </Modal>
      ) : null}
    </>
  );
}
