import { useCallback, useEffect, useState } from 'react';
import { Button, Modal, useToast } from '@/components';
import Page from '@/components/Page/Page';
import { DEFAULT_ALARM, MAX_ALARMS, WEEKDAYS } from '@/config/alarm';
import { alarm as alarmService } from '@/services';
import type { AlarmSummary } from '@/services/types';
import './page.css';

type Draft = {
  id: string;
  label: string;
  bedTime: string;
  wakeTime: string;
  selectedDays: boolean[];
  enabled: boolean;
};

function emptyDraft(): Draft {
  return {
    id: '',
    label: '',
    bedTime: DEFAULT_ALARM.bedTime,
    wakeTime: DEFAULT_ALARM.wakeTime,
    selectedDays: DEFAULT_ALARM.selectedDays.slice(),
    enabled: true,
  };
}

export default function AlarmPage() {
  const toast = useToast();
  const [plans, setPlans] = useState<AlarmSummary[]>([]);
  const [nextWakeText, setNextWakeText] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AlarmSummary | null>(null);

  const reload = useCallback(() => {
    const list = alarmService.list();
    setPlans(list.ok ? list.data : []);

    const summary = alarmService.summary();
    setNextWakeText(summary.ok ? summary.data.nextWakeText : '');
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleSave = () => {
    if (!draft) return;

    const input = {
      label: draft.label,
      bedTime: draft.bedTime,
      wakeTime: draft.wakeTime,
      selectedDays: draft.selectedDays,
      enabled: draft.enabled,
    };
    const result = draft.id
      ? alarmService.update(draft.id, input)
      : alarmService.create(input);

    if (!result.ok) {
      toast.show(result.error.message, { type: 'error' });
      return;
    }

    setDraft(null);
    reload();
    toast.show(draft.id ? '醒来计划已更新' : '醒来计划已保存', { type: 'success' });
  };

  const handleToggle = (plan: AlarmSummary) => {
    const result = alarmService.toggle(plan.id, !plan.enabled);
    if (!result.ok) {
      toast.show(result.error.message, { type: 'error' });
      return;
    }
    reload();
  };

  const handleDelete = () => {
    if (!pendingDelete) return;

    const result = alarmService.remove(pendingDelete.id);
    if (!result.ok) {
      toast.show(result.error.message, { type: 'error' });
      return;
    }

    setPendingDelete(null);
    reload();
    toast.show('醒来计划已删除', { type: 'success' });
  };

  const toggleDay = (index: number) => {
    if (!draft) return;
    const selectedDays = draft.selectedDays.map((day, item) => (item === index ? !day : day));
    setDraft({ ...draft, selectedDays });
  };

  return (
    <>
      <Page className="alarm-page" title="醒来计划" showBack backTo="/">
        <section className="wake-hero">
          <p className="wake-hero__kicker">下一次计划醒来</p>
          <p className="wake-hero__time">{nextWakeText || '还没安排'}</p>
          <p className="wake-hero__note">
            醒来计划不会在网页里响铃。它只记下你想什么时候醒，早上打开这里时，提醒你把梦留下来。
          </p>
        </section>

        <div className="wake-head">
          <h2 className="wake-head__title">我的计划</h2>
          <button
            type="button"
            className="wake-head__add"
            disabled={plans.length >= MAX_ALARMS}
            onClick={() => setDraft(emptyDraft())}
          >
            + 新建计划
          </button>
        </div>

        {plans.length ? (
          <div className="wake-list">
            {plans.map((plan) => (
              <article className={`wake-card${plan.enabled ? '' : ' is-paused'}`} key={plan.id}>
                <header className="wake-card__head">
                  <div className="wake-card__time-wrap">
                    <p className="wake-card__time">{plan.wakeTime}</p>
                    <p className="wake-card__label">{plan.label || '醒来计划'}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={plan.enabled}
                    aria-label={plan.enabled ? '暂停这条计划' : '启用这条计划'}
                    className={`wake-switch${plan.enabled ? ' is-on' : ''}`}
                    onClick={() => handleToggle(plan)}
                  >
                    <span className="wake-switch__knob" aria-hidden="true" />
                  </button>
                </header>

                <p className="wake-card__meta">
                  就寝 {plan.bedTime} · {plan.daysText}
                </p>
                <p className="wake-card__next">
                  {plan.enabled ? `下一次 ${plan.nextWakeText}` : '已暂停提醒'}
                </p>

                <footer className="wake-card__actions">
                  <button
                    type="button"
                    className="wake-link"
                    onClick={() =>
                      setDraft({
                        id: plan.id,
                        label: plan.label,
                        bedTime: plan.bedTime,
                        wakeTime: plan.wakeTime,
                        selectedDays: plan.selectedDays.slice(),
                        enabled: plan.enabled,
                      })
                    }
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    className="wake-link wake-link--danger"
                    onClick={() => setPendingDelete(plan)}
                  >
                    删除
                  </button>
                </footer>
              </article>
            ))}
          </div>
        ) : (
          <div className="wake-empty">
            <p className="wake-empty__title">还没有醒来计划</p>
            <p className="wake-empty__note">
              定一个想醒来的时间，明早打开这里时，我们提醒你留住梦的尾巴。
            </p>
            <Button onClick={() => setDraft(emptyDraft())}>设一个醒来计划</Button>
          </div>
        )}
      </Page>

      <Modal
        open={Boolean(draft)}
        title={draft && draft.id ? '编辑醒来计划' : '新的醒来计划'}
        confirmText="保存"
        onConfirm={handleSave}
        onCancel={() => setDraft(null)}
        closeOnMask={false}
      >
        {draft ? (
          <div className="wake-form">
            <label className="wake-field">
              <span className="wake-field__label">计划名称（可选）</span>
              <input
                className="wake-input"
                type="text"
                maxLength={12}
                value={draft.label}
                placeholder="例如：工作日"
                onChange={(event) => setDraft({ ...draft, label: event.target.value })}
              />
            </label>

            <div className="wake-time-row">
              <label className="wake-field">
                <span className="wake-field__label">就寝时间</span>
                <input
                  className="wake-input"
                  type="time"
                  value={draft.bedTime}
                  onChange={(event) => setDraft({ ...draft, bedTime: event.target.value })}
                />
              </label>
              <label className="wake-field">
                <span className="wake-field__label">期望起床</span>
                <input
                  className="wake-input"
                  type="time"
                  value={draft.wakeTime}
                  onChange={(event) => setDraft({ ...draft, wakeTime: event.target.value })}
                />
              </label>
            </div>

            <div className="wake-field">
              <span className="wake-field__label">重复</span>
              <div className="wake-days">
                {WEEKDAYS.map((day, index) => (
                  <button
                    type="button"
                    key={day}
                    className={`wake-day${draft.selectedDays[index] ? ' is-on' : ''}`}
                    aria-pressed={Boolean(draft.selectedDays[index])}
                    onClick={() => toggleDay(index)}
                  >
                    周{day}
                  </button>
                ))}
              </div>
            </div>

            <p className="wake-field__note">
              网页不会按时响铃，也不会申请通知权限；它只在你早上打开时提醒记梦。
            </p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(pendingDelete)}
        title="删除醒来计划"
        confirmText="删除"
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
        closeOnMask={false}
      >
        <p>删除后这条计划不会保留，确定继续吗？</p>
      </Modal>
    </>
  );
}
