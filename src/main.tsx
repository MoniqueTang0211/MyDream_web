import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import ErrorBoundary from '@/components/ErrorBoundary/ErrorBoundary';
import { ToastProvider } from '@/components/Toast/ToastProvider';
import { router } from '@/router';
import { bootstrapAuth } from '@/services/auth.service';
import '@/styles/index.css';

async function start() {
  // P1：先恢复登录态并切换本地命名空间，再一次性补齐旧数据
  await bootstrapAuth();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void start();
