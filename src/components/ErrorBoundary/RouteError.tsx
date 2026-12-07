import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import ErrorScreen from './ErrorScreen';

function describeError(error: unknown): string {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`.trim();
  if (error instanceof Error && error.message) return error.message;
  return '';
}

/** 路由级错误页：兜住页面渲染异常与懒加载 chunk 失败 */
export default function RouteError() {
  const error = useRouteError();

  return (
    <ErrorScreen
      title="页面没能打开"
      description="可能是网络波动或页面资源加载失败。你的梦境仍保存在本机，刷新后可以继续。"
      detail={describeError(error)}
    />
  );
}
