import { createContext } from 'react';

export type ToastType = 'info' | 'success' | 'warn' | 'error';

export type ToastOptions = {
  type?: ToastType;
  duration?: number;
};

export type ToastContextValue = {
  show: (message: string, options?: ToastOptions) => void;
  hide: () => void;
};

export const ToastContext = createContext<ToastContextValue | null>(null);
