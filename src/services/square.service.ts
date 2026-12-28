/**
 * 梦境广场服务：
 * - list(): 读取公开投影集合 posts（只含审核通过的帖子）
 * - publish(): 前端预检 + 云函数 moderatePublish 二次审核后写入
 * - 点赞 / 评论 / 消息通知：需登录，身份由云函数上下文识别，评论发布前后端双重审核
 * 私有 dreams 集合与公开 posts 集合物理隔离，未发布内容不会进入广场。
 */
import { getCurrentUserId } from '@/adapters/session';
import { squareMode } from '@/config/features';
import * as dreamService from './dream.service';
import * as moderation from './moderation.service';
import * as profile from './profile.service';
import type {
  ApiError,
  ApiResult,
  SquareComment,
  SquareNotification,
  SquarePost,
} from './types';

export const MAX_COMMENT_LENGTH = 200;

function fail(code: string, message: string): { ok: false; error: ApiError } {
  return { ok: false, error: { code, message } };
}

export async function list(): Promise<ApiResult<SquarePost[]>> {
  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const posts = await cloud.listPosts();
    return { ok: true, data: posts };
  } catch {
    return fail('LIST_FAILED', '暂时无法加载广场内容，请稍后再试');
  }
}

export async function publish(dreamId: string): Promise<ApiResult<SquarePost>> {
  if (squareMode !== 'live') return fail('SQUARE_READONLY', '广场暂未开放发布');

  const userId = getCurrentUserId();
  if (!userId) return fail('NOT_LOGGED_IN', '登录后才能发布到广场');

  const dream = dreamService.get(dreamId);
  if (!dream) return fail('DREAM_NOT_FOUND', '没有找到这段梦境');

  const nickname = profile.getDisplayName();
  const checked = moderation.audit({
    title: dream.title,
    content: dream.content,
    summary: dream.summary,
    nickname,
  });
  if (!checked.ok) return fail('MODERATION_REJECTED', checked.reason || '内容未通过审核');

  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const post = await cloud.publishPost({
      dreamId: dream.id,
      title: dream.title,
      content: dream.content,
      mood: dream.mood,
      nickname,
      userId,
    });
    return { ok: true, data: post };
  } catch (error) {
    return fail('PUBLISH_FAILED', error instanceof Error ? error.message : '发布失败，请稍后再试');
  }
}

/** 读取评论列表；游客也可查看 */
export async function listComments(postId: string): Promise<ApiResult<SquareComment[]>> {
  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const comments = await cloud.listComments(postId);
    return { ok: true, data: comments };
  } catch (error) {
    return fail(
      'COMMENTS_LOAD_FAILED',
      error instanceof Error ? error.message : '暂时无法加载评论，请稍后再试',
    );
  }
}

/** 点赞 / 取消点赞；需登录 */
export async function toggleLike(
  postId: string,
  nickname?: string,
): Promise<ApiResult<{ liked: boolean; likeCount: number }>> {
  if (!getCurrentUserId()) return fail('NOT_LOGGED_IN', '登录后才能点赞');

  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const data = await cloud.toggleLike(postId, nickname || profile.getDisplayName());
    return { ok: true, data };
  } catch (error) {
    return fail('LIKE_FAILED', error instanceof Error ? error.message : '点赞失败，请稍后再试');
  }
}

/** 发布评论；需登录，前端预检 + 云函数二次审核 */
export async function addComment(
  postId: string,
  content: string,
): Promise<ApiResult<{ comment: SquareComment; commentCount: number }>> {
  if (!getCurrentUserId()) return fail('NOT_LOGGED_IN', '登录后才能评论');

  const text = String(content || '').trim();
  if (!text) return fail('EMPTY_COMMENT', '请输入评论内容');
  if (text.length > MAX_COMMENT_LENGTH) {
    return fail('COMMENT_TOO_LONG', `评论最多 ${MAX_COMMENT_LENGTH} 个字`);
  }

  const nickname = profile.getDisplayName();
  const checked = moderation.audit({ content: text, nickname });
  if (!checked.ok) return fail('MODERATION_REJECTED', checked.reason || '内容未通过审核');

  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const data = await cloud.addComment(postId, text, nickname);
    return { ok: true, data };
  } catch (error) {
    return fail(
      'COMMENT_FAILED',
      error instanceof Error ? error.message : '评论失败，请稍后再试',
    );
  }
}

/** 读取当前用户的消息通知；游客返回空 */
export async function getNotifications(): Promise<
  ApiResult<{ notifications: SquareNotification[]; unreadCount: number }>
> {
  if (!getCurrentUserId()) {
    return { ok: true, data: { notifications: [], unreadCount: 0 } };
  }
  try {
    const cloud = await import('@/adapters/cloud.adapter');
    const data = await cloud.fetchNotifications();
    return { ok: true, data };
  } catch (error) {
    return fail(
      'NOTIFICATIONS_LOAD_FAILED',
      error instanceof Error ? error.message : '暂时无法加载消息',
    );
  }
}

/** 将当前用户的消息全部标记为已读；游客静默跳过 */
export async function markNotificationsRead(): Promise<ApiResult<null>> {
  if (!getCurrentUserId()) return { ok: true, data: null };
  try {
    const cloud = await import('@/adapters/cloud.adapter');
    await cloud.markNotificationsRead();
    return { ok: true, data: null };
  } catch (error) {
    return fail(
      'NOTIFICATIONS_READ_FAILED',
      error instanceof Error ? error.message : '消息状态更新失败',
    );
  }
}
