import { useState } from 'react';
import { TOUR_STEPS } from '@/config/tour';
import Button from '../Button/Button';
import Modal from '../Modal/Modal';
import './tour.css';

type TourMode = 'first' | 'replay';

type TourModalProps = {
  open: boolean;
  /** first：首次进入，完成或跳过都记录已看过；replay：手动重看，不写标记 */
  mode?: TourMode;
  onClose: () => void;
};

type TourContentProps = {
  mode: TourMode;
  onClose: () => void;
};

/** 多步欢迎导览：复用 Modal 的徽章、遮罩、Esc 与锁滚动 */
export default function TourModal({ open, mode = 'first', onClose }: TourModalProps) {
  // 关闭时卸载内容，重新打开自然回到第一步
  if (!open) return null;
  return <TourContent mode={mode} onClose={onClose} />;
}

function TourContent({ mode, onClose }: TourContentProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const stepCount = TOUR_STEPS.length;
  const step = TOUR_STEPS[Math.min(stepIndex, stepCount - 1)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex >= stepCount - 1;

  return (
    <Modal open brand title={step.title} onDismiss={onClose}>
      <div className="tour">
        <span className="tour__icon" aria-hidden="true">
          {step.icon}
        </span>
        <p className="tour__lead">{step.description}</p>
        <ul className="tour__points">
          {step.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>

        <div className="tour__actions">
          <button
            type="button"
            className={`tour__skip${isLastStep ? ' is-hidden' : ''}`}
            onClick={onClose}
            disabled={isLastStep}
            aria-hidden={isLastStep || undefined}
            tabIndex={isLastStep ? -1 : undefined}
          >
            {mode === 'replay' ? '关闭' : '跳过'}
          </button>

          <div className="tour__progress" role="status" aria-live="polite">
            <span className="tour__dots" aria-hidden="true">
              {TOUR_STEPS.map((item, index) => (
                <span
                  key={item.id}
                  className={`tour__dot${index === stepIndex ? ' is-active' : ''}`}
                />
              ))}
            </span>
            <span className="tour__count" aria-hidden="true">
              {stepIndex + 1} / {stepCount}
            </span>
            <span className="tour__sr">
              第 {stepIndex + 1} 步，共 {stepCount} 步
            </span>
          </div>

          <div className="tour__nav">
            {!isFirstStep ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setStepIndex((index) => index - 1)}
              >
                上一步
              </Button>
            ) : null}
            <Button
              size="sm"
              onClick={isLastStep ? onClose : () => setStepIndex((index) => index + 1)}
            >
              {isLastStep ? (mode === 'replay' ? '知道了' : '开始使用') : '下一步'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
