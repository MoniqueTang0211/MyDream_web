/**
 * AI 服务占位：个人主体阶段默认关闭（features.aiEnabled = false）。
 * 未来接入云函数 aiProxy 时，只需在这里替换实现，页面与 insight/tarot 不用改。
 * 约束：密钥只能存在于云函数或服务端，禁止写入前端。
 */
import * as features from '../config/features';

export const enabled = !!features.aiEnabled;

function disabledError(method: string): Error & { code: string } {
  const error = new Error(`AI 能力未启用：${method}`) as Error & { code: string };
  error.code = 'AI_DISABLED';
  return error;
}

export function interpretDream(): Promise<never> {
  return Promise.reject(disabledError('interpretDream'));
}

export function readTarot(): Promise<never> {
  return Promise.reject(disabledError('readTarot'));
}
