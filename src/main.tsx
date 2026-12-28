import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import ErrorBoundary from '@/components/ErrorBoundary/ErrorBoundary';
import Splash from '@/components/Splash/Splash';
import { ToastProvider } from '@/components/Toast/ToastProvider';
import { readSplashSeen, writeSplashSeen } from '@/adapters/local.adapter';
import { router } from '@/router';
import { bootstrapAuth } from '@/services/auth.service';
import '@/styles/index.css';

/** 首次启动时至少停留的时长，让品牌页完整呈现 */
const FIRST_LAUNCH_SPLASH_MS = 1400;

async function start() {
  const root = createRoot(document.getElementById('root')!);
  const firstLaunch = !readSplashSeen();
  const startedAt = Date.now();

  // 启动期间先展示品牌页，登录态恢复后再切到应用
  root.render(<Splash />);

  // P1：先恢复登录态并切换本地命名空间，再一次性补齐旧数据
  await bootstrapAuth();

  if (firstLaunch) {
    const remaining = FIRST_LAUNCH_SPLASH_MS - (Date.now() - startedAt);
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
    writeSplashSeen();
  }

  root.render(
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
