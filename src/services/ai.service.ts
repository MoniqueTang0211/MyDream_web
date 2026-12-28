/**
 * AI 服务占位：个人主体阶段默认关闭（features.aiEnabled = false）。
 * 未来接入云函数 aiProxy 时，只需在这里替换实现，页面与 insight/tarot 不用改。
 * 约束：密钥只能存在于云函数或服务端，禁止写入前端。
 */
import * as features from '../config/features';
import type { Keyword } from './types';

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

/**
 * 第一段：象征兜底抽取（LLM）。
 * 本地词典命中不足时调用，返回结构化象征；未启用时抛 AI_DISABLED，调用方需降级回词典结果。
 */
export async function interpretDreamSymbols(text: string): Promise<Keyword[]> {
  void text;
  throw disabledError('interpretDreamSymbols');
}

/**
 * 第二段：象征 → 梦境卡背景图（图像模型）。
 * 输入结构化象征与风格锚点，返回背景图地址；密钥只在云函数，前端不持有。
 */
export async function generateCardBackground(
  symbols: Keyword[],
  styleAnchor: string,
): Promise<string> {
  void symbols;
  void styleAnchor;
  throw disabledError('generateCardBackground');
}
