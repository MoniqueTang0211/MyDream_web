import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import Button from '../Button/Button';
import './modal.css';

type ModalProps = {
  open: boolean;
  title?: string;
  children?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  closeOnMask?: boolean;
};

export default function Modal({
  open,
  title,
  children,
  confirmText = '确定',
  cancelText = '取消',
  onConfirm,
  onCancel,
  closeOnMask = true,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div className="modal-layer" role="presentation" onClick={closeOnMask ? onCancel : undefined}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        {title ? <h2 className="modal__title">{title}</h2> : null}
        {children ? <div className="modal__body">{children}</div> : null}
        {onCancel || onConfirm ? (
          <div className="modal__footer">
            {onCancel ? (
              <Button variant="secondary" size="sm" onClick={onCancel}>
                {cancelText}
              </Button>
            ) : null}
            {onConfirm ? (
              <Button variant="primary" size="sm" onClick={onConfirm}>
                {confirmText}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
