import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import RouteError from '@/components/ErrorBoundary/RouteError';
import RouteLoading from '@/components/ErrorBoundary/RouteLoading';
import HomePage from '@/pages/home';

// 首页是首屏，保持同步加载；其余页面按路由拆包，进入时才下载。
const TarotPage = lazy(() => import('@/pages/tarot'));
const TarotResultPage = lazy(() => import('@/pages/tarot-result'));
const AlarmPage = lazy(() => import('@/pages/alarm'));
const AlarmRingPage = lazy(() => import('@/pages/alarm-ring'));
const DreamCardPage = lazy(() => import('@/pages/dream-card'));
const DreamRecordPage = lazy(() => import('@/pages/dream-record'));
const DreamResultPage = lazy(() => import('@/pages/dream-result'));
const ArchivePage = lazy(() => import('@/pages/archive'));
const SquarePage = lazy(() => import('@/pages/square'));
const SleepPage = lazy(() => import('@/pages/sleep'));
const ProfilePage = lazy(() => import('@/pages/profile'));
const PrivacyPage = lazy(() => import('@/pages/privacy'));

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <Suspense fallback={<RouteLoading />}>
        <Outlet />
      </Suspense>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'tarot', element: <TarotPage /> },
      { path: 'tarot-result', element: <TarotResultPage /> },
      { path: 'alarm', element: <AlarmPage /> },
      { path: 'alarm-ring', element: <AlarmRingPage /> },
      { path: 'dream-card', element: <DreamCardPage /> },
      { path: 'dream-record', element: <DreamRecordPage /> },
      { path: 'dream-result', element: <DreamResultPage /> },
      { path: 'archive', element: <ArchivePage /> },
      { path: 'square', element: <SquarePage /> },
      { path: 'sleep', element: <SleepPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'privacy', element: <PrivacyPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
