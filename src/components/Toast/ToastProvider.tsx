import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { ToastContext, type ToastOptions, type ToastType } from './toast-context';
import './toast.css';

type ToastState = {
  id: number;
  message: string;
  type: ToastType;
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      clearTimer();
      setToast({ id: Date.now(), message, type: options.type ?? 'info' });
      timerRef.current = window.setTimeout(
        () => {
          setToast(null);
          timerRef.current = null;
        },
        options.duration ?? 2400,
      );
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-layer" aria-live="polite" aria-atomic="true">
          {toast ? (
            <div key={toast.id} className={`toast toast--${toast.type}`} role="status">
              {toast.message}
            </div>
          ) : null}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
