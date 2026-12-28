import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import Button from '../Button/Button';
import './modal.css';

type ModalProps = {
  open: boolean;
  title?: string;
  /** 在标题上方展示圆形品牌徽章，用于登录 / 注册等品牌场景 */
  brand?: boolean;
  children?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  /** 仅处理 Esc / 遮罩关闭、不渲染默认底部按钮时使用；未传时沿用 onCancel */
  onDismiss?: () => void;
  closeOnMask?: boolean;
};

export default function Modal({
  open,
  title,
  brand = false,
  children,
  confirmText = '确定',
  cancelText = '取消',
  onConfirm,
  onCancel,
  onDismiss,
  closeOnMask = true,
}: ModalProps) {
  const dismiss = onDismiss ?? onCancel;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, dismiss]);

  if (!open) return null;

  return createPortal(
    <div className="modal-layer" role="presentation" onClick={closeOnMask ? dismiss : undefined}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        {brand ? (
          <div className="modal__brand" aria-hidden="true">
            <img className="modal__brand-mark" src="/brand/mark.png" alt="" />
          </div>
        ) : null}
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
