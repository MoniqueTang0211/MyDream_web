import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setCurrentUserId } from '../adapters/session';
import * as cloud from '@/adapters/cloud.adapter';
import * as dreamService from './dream.service';
import * as squareService from './square.service';

vi.mock('@/adapters/cloud.adapter', () => ({
  listPosts: vi.fn().mockResolvedValue([]),
  publishPost: vi.fn(),
  listComments: vi.fn().mockResolvedValue([]),
  toggleLike: vi.fn(),
  addComment: vi.fn(),
  fetchNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markNotificationsRead: vi.fn().mockResolvedValue(undefined),
}));

describe('square.service 发布前审核', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
    vi.mocked(cloud.publishPost).mockReset();
  });

  it('未登录不能发布', async () => {
    const dream = dreamService.create({ title: '正常的梦', content: '海面很平，有一盏灯。' });
    const result = await squareService.publish(dream.id);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('NOT_LOGGED_IN');
  });

  it('包含手机号的梦境在前端预检被拦截，不调用云函数', async () => {
    setCurrentUserId('user_a');
    const dream = dreamService.create({ title: '梦', content: '有人留了电话 13800138000' });
    const result = await squareService.publish(dream.id);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('MODERATION_REJECTED');
      expect(result.error.message).toContain('联系方式');
    }
    expect(cloud.publishPost).not.toHaveBeenCalled();
  });

  it('预检通过后走云函数，云函数拒绝时返回失败但不抛错', async () => {
    setCurrentUserId('user_a');
    vi.mocked(cloud.publishPost).mockRejectedValueOnce(new Error('内容包含不符合社区规范的信息'));
    const dream = dreamService.create({ title: '梦', content: '海面很平，有一盏灯。' });
    const result = await squareService.publish(dream.id);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('PUBLISH_FAILED');
      expect(result.error.message).toContain('社区规范');
    }
    expect(cloud.publishPost).toHaveBeenCalledTimes(1);
  });
});

describe('square.service 点赞、评论与消息', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setCurrentUserId('');
    vi.mocked(cloud.toggleLike).mockReset();
    vi.mocked(cloud.addComment).mockReset();
  });

  it('未登录不能点赞与评论', async () => {
    const liked = await squareService.toggleLike('post_1');
    expect(liked.ok).toBe(false);
    if (!liked.ok) expect(liked.error.code).toBe('NOT_LOGGED_IN');
    expect(cloud.toggleLike).not.toHaveBeenCalled();

    const commented = await squareService.addComment('post_1', '写得真好');
    expect(commented.ok).toBe(false);
    if (!commented.ok) expect(commented.error.code).toBe('NOT_LOGGED_IN');
    expect(cloud.addComment).not.toHaveBeenCalled();
  });

  it('评论为空、超长或被审核拦截时不调用云函数', async () => {
    setCurrentUserId('user_a');

    const empty = await squareService.addComment('post_1', '   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe('EMPTY_COMMENT');

    const tooLong = await squareService.addComment('post_1', '字'.repeat(201));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error.code).toBe('COMMENT_TOO_LONG');

    const rejected = await squareService.addComment('post_1', '联系我 13800138000');
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.error.code).toBe('MODERATION_REJECTED');

    expect(cloud.addComment).not.toHaveBeenCalled();
  });

  it('评论审核通过后调用云函数并返回评论', async () => {
    setCurrentUserId('user_a');
    vi.mocked(cloud.addComment).mockResolvedValueOnce({
      comment: {
        id: 'comment_1',
        postId: 'post_1',
        userId: 'user_a',
        nickname: '梦境旅人',
        content: '写得真好',
        createdAt: 1,
      },
      commentCount: 1,
    });
    const result = await squareService.addComment('post_1', '写得真好');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.commentCount).toBe(1);
    expect(cloud.addComment).toHaveBeenCalledTimes(1);
  });

  it('游客读取消息返回空列表', async () => {
    const result = await squareService.getNotifications();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.unreadCount).toBe(0);
      expect(result.data.notifications).toEqual([]);
    }
    expect(cloud.fetchNotifications).not.toHaveBeenCalled();
  });
});
