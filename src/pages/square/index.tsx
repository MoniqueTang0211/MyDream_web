import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal, useToast } from '@/components';
import Page from '@/components/Page/Page';
import { copy } from '@/config/copy';
import { squareMode } from '@/config/features';
import { SQUARE_SAMPLES } from '@/data/square-samples';
import { getAuthState, subscribeAuth, type AuthState } from '@/services/auth.service';
import { square as squareService } from '@/services';
import type { SquareComment, SquareNotification, SquarePost } from '@/services/types';
import { formatDate } from '@/utils/date';
import './page.css';

const SORTS = [
  { id: 'latest', label: '最新' },
  { id: 'liked', label: '共鸣最多' },
] as const;

type SortId = (typeof SORTS)[number]['id'];

type PostView = {
  id: string;
  nickname: string;
  initial: string;
  time: string;
  mood: string;
  title: string;
  content: string;
  badge?: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
};

function toInitial(name: string): string {
  return name.trim().slice(0, 1) || '梦';
}

function formatNotice(n: SquareNotification): string {
  const target = n.postTitle ? `《${n.postTitle}》` : '你的梦';
  if (n.type === 'like') return `${n.actorNickname || '梦境旅人'} 赞了${target}`;
  return `${n.actorNickname || '梦境旅人'} 评论了${target}`;
}

export default function SquarePage() {
  const isLive = squareMode === 'live';
  const { show } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const sort: SortId = searchParams.get('sort') === 'liked' ? 'liked' : 'latest';
  const [authState, setAuthState] = useState<AuthState>(() => getAuthState());
  const isLoggedIn = Boolean(authState.user);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [livePosts, setLivePosts] = useState<SquarePost[] | null>(isLive ? null : []);
  const [loadError, setLoadError] = useState('');
  const [likingId, setLikingId] = useState('');
  const [commentsOpenId, setCommentsOpenId] = useState('');
  const [commentsMap, setCommentsMap] = useState<Record<string, SquareComment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [notifications, setNotifications] = useState<SquareNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => subscribeAuth(setAuthState), []);

  async function loadPosts() {
    if (!isLive) return;
    const result = await squareService.list();
    if (result.ok) {
      setLivePosts(result.data);
      setLoadError('');
    } else {
      setLivePosts([]);
      setLoadError(result.error.message);
    }
  }

  async function loadUnread() {
    if (!isLive) return;
    const result = await squareService.getNotifications();
    if (result.ok) setUnreadCount(result.data.unreadCount);
  }

  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
    squareService.list().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setLivePosts(result.data);
        setLoadError('');
      } else {
        setLivePosts([]);
        setLoadError(result.error.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLive]);

  // 登录态变化时刷新点赞状态与未读消息数
  useEffect(() => {
    if (!isLive) return;
    void loadPosts();
    if (isLoggedIn) {
      void loadUnread();
    } else {
      setUnreadCount(0);
      setNotifications([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, isLoggedIn]);

  const posts = useMemo<PostView[]>(() => {
    if (!isLive) {
      const list = SQUARE_SAMPLES.slice();
      if (sort === 'liked') list.sort((a, b) => b.likes - a.likes);
      return list.map((sample) => ({
        id: sample.id,
        nickname: sample.nickname,
        initial: sample.initial,
        time: sample.time,
        mood: sample.mood,
        title: '',
        content: sample.summary,
        badge: copy.square.badge,
        likeCount: 0,
        commentCount: 0,
        likedByMe: false,
      }));
    }
    return (livePosts || []).map((post) => ({
      id: post.id,
      nickname: post.nickname || '梦境旅人',
      initial: toInitial(post.nickname || '梦境旅人'),
      time: formatDate(post.createdAt),
      mood: post.mood,
      title: post.title,
      content: post.content,
      likeCount: Number(post.likeCount) || 0,
      commentCount: Number(post.commentCount) || 0,
      likedByMe: Boolean(post.likedByMe),
    }));
  }, [isLive, livePosts, sort]);

  const switchSort = (next: SortId) => {
    setSearchParams(next === 'liked' ? { sort: 'liked' } : {}, { replace: true });
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  async function handleLike(post: PostView) {
    if (!isLive) return;
    if (!isLoggedIn) {
      show('登录后才能点赞', { type: 'error' });
      return;
    }
    if (likingId) return;
    setLikingId(post.id);
    const result = await squareService.toggleLike(post.id);
    setLikingId('');
    if (!result.ok) {
      show(result.error.message, { type: 'error' });
      return;
    }
    setLivePosts((prev) =>
      (prev || []).map((item) =>
        item.id === post.id
          ? { ...item, likedByMe: result.data.liked, likeCount: result.data.likeCount }
          : item,
      ),
    );
  }

  async function toggleComments(post: PostView) {
    if (!isLive) return;
    if (commentsOpenId === post.id) {
      setCommentsOpenId('');
      return;
    }
    setCommentsOpenId(post.id);
    setCommentDraft('');
    if (commentsMap[post.id]) return;
    setCommentsLoading(true);
    const result = await squareService.listComments(post.id);
    setCommentsLoading(false);
    if (result.ok) {
      setCommentsMap((prev) => ({ ...prev, [post.id]: result.data }));
    } else {
      show(result.error.message, { type: 'error' });
    }
  }

  async function handleSubmitComment(post: PostView) {
    if (commentSubmitting) return;
    if (!isLoggedIn) {
      show('登录后才能评论', { type: 'error' });
      return;
    }
    const text = commentDraft.trim();
    if (!text) {
      show('请输入评论内容', { type: 'error' });
      return;
    }
    setCommentSubmitting(true);
    const result = await squareService.addComment(post.id, text);
    setCommentSubmitting(false);
    if (!result.ok) {
      show(result.error.message, { type: 'error' });
      return;
    }
    setCommentDraft('');
    setCommentsMap((prev) => ({
      ...prev,
      [post.id]: [...(prev[post.id] || []), result.data.comment],
    }));
    setLivePosts((prev) =>
      (prev || []).map((item) =>
        item.id === post.id ? { ...item, commentCount: result.data.commentCount } : item,
      ),
    );
    show('评论已发布');
  }

  async function openMessages() {
    setMessagesOpen(true);
    setMessagesLoading(true);
    const result = await squareService.getNotifications();
    setMessagesLoading(false);
    if (!result.ok) {
      show(result.error.message, { type: 'error' });
      return;
    }
    setNotifications(result.data.notifications);
    setUnreadCount(result.data.unreadCount);
    if (result.data.unreadCount > 0) {
      const marked = await squareService.markNotificationsRead();
      if (marked.ok) {
        setUnreadCount(0);
        setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      }
    }
  }

  const loading = isLive && livePosts === null;

  return (
    <>
      <Page className="square-page" title={copy.square.title} showBack backTo="/" width="wide">
        <header className="square-head">
          <div className="square-head__top">
            <h2 className="square-title">别人的梦，也是一面镜子</h2>
            {isLive && isLoggedIn ? (
              <button type="button" className="square-msg-btn" onClick={openMessages}>
                消息
                {unreadCount > 0 ? (
                  <span className="square-msg-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                ) : null}
              </button>
            ) : null}
          </div>
          <p className="square-intro">{isLive ? copy.square.liveIntro : copy.square.intro}</p>
        </header>

        {isLive ? null : (
          <div className="sort-row">
            {SORTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sort-item${sort === item.id ? ' active' : ''}`}
                onClick={() => switchSort(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <p className="square-empty">正在加载…</p>
        ) : loadError ? (
          <p className="square-empty">{loadError}</p>
        ) : posts.length === 0 ? (
          <p className="square-empty">还没有公开的梦。在梦境回看页可以把你的梦发布到这里。</p>
        ) : (
          <div className="post-list">
            {posts.map((post) => {
              const expanded = expandedIds.has(post.id);
              const commentsOpen = commentsOpenId === post.id;
              const comments = commentsMap[post.id] || [];
              return (
                <article key={post.id} className="post-card">
                  <button
                    type="button"
                    className="post-main"
                    aria-expanded={expanded}
                    onClick={() => toggleExpanded(post.id)}
                  >
                    <span className="post-top">
                      <span className="post-avatar" aria-hidden="true">
                        {post.initial}
                      </span>
                      <span className="post-meta">
                        <span className="post-name">{post.nickname}</span>
                        <span className="post-time">{post.time}</span>
                      </span>
                      {post.badge ? <span className="post-badge">{post.badge}</span> : null}
                    </span>

                    {post.title ? <span className="post-title">{post.title}</span> : null}

                    <span className={`post-summary${expanded ? ' is-expanded' : ''}`}>
                      {post.content}
                    </span>
                  </button>

                  <div className="post-footer">
                    <span className="post-tag">{post.mood}</span>
                    {isLive ? (
                      <span className="post-actions">
                        <button
                          type="button"
                          className={`post-action post-like${post.likedByMe ? ' is-liked' : ''}`}
                          aria-pressed={post.likedByMe}
                          disabled={likingId === post.id}
                          onClick={() => handleLike(post)}
                        >
                          {post.likedByMe ? '♥' : '♡'} {post.likeCount}
                        </button>
                        <button
                          type="button"
                          className={`post-action${commentsOpen ? ' is-active' : ''}`}
                          aria-expanded={commentsOpen}
                          onClick={() => toggleComments(post)}
                        >
                          评论 {post.commentCount}
                        </button>
                        <button
                          type="button"
                          className="post-action post-toggle"
                          onClick={() => toggleExpanded(post.id)}
                        >
                          {expanded ? '收起' : '展开'}
                        </button>
                      </span>
                    ) : (
                      <span className="post-counts">
                        <span className="post-toggle">{expanded ? '收起' : '展开'}</span>
                      </span>
                    )}
                  </div>

                  {isLive && commentsOpen ? (
                    <div className="post-comments">
                      {commentsLoading ? (
                        <p className="comment-empty">正在加载评论…</p>
                      ) : comments.length === 0 ? (
                        <p className="comment-empty">还没有评论，来说说你的感受吧。</p>
                      ) : (
                        <div className="comment-list">
                          {comments.map((comment) => (
                            <div key={comment.id} className="comment-item">
                              <span className="comment-avatar" aria-hidden="true">
                                {toInitial(comment.nickname || '梦境旅人')}
                              </span>
                              <div className="comment-body">
                                <span className="comment-head">
                                  <span className="comment-name">
                                    {comment.nickname || '梦境旅人'}
                                  </span>
                                  <span className="comment-time">{formatDate(comment.createdAt)}</span>
                                </span>
                                <p className="comment-text">{comment.content}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="comment-form">
                        <input
                          type="text"
                          className="comment-input"
                          value={commentDraft}
                          maxLength={squareService.MAX_COMMENT_LENGTH}
                          onChange={(event) => setCommentDraft(event.target.value)}
                          placeholder={
                            isLoggedIn ? '写下你的评论，发布前会经过审核' : '登录后才能评论'
                          }
                          disabled={commentSubmitting}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void handleSubmitComment(post);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="comment-submit"
                          disabled={commentSubmitting || !commentDraft.trim()}
                          onClick={() => handleSubmitComment(post)}
                        >
                          {commentSubmitting ? '发送中…' : '发送'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        <p className="square-foot">
          {isLive ? '公开内容均经过发布前审核' : '只读示例 · 真实发布与评论将在后续版本开放'}
        </p>
      </Page>

      <Modal
        open={messagesOpen}
        title="消息"
        confirmText="知道了"
        onConfirm={() => setMessagesOpen(false)}
        onCancel={() => setMessagesOpen(false)}
      >
        {messagesLoading ? (
          <p className="square-empty">正在加载…</p>
        ) : notifications.length === 0 ? (
          <p className="square-empty">还没有收到消息。</p>
        ) : (
          <div className="notice-list">
            {notifications.map((item) => (
              <div key={item.id} className={`notice-item${item.read ? '' : ' is-unread'}`}>
                <p className="notice-text">{formatNotice(item)}</p>
                {item.type === 'comment' && item.content ? (
                  <p className="notice-quote">“{item.content}”</p>
                ) : null}
                <p className="notice-time">{formatDate(item.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
