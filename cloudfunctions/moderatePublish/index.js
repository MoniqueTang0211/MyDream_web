/**
 * 云函数 moderatePublish：梦境广场互动（列表、发布、点赞、评论、消息通知）。
 * 发布流程：校验入参 → 同份词表与联系方式正则审核 → 写入公开集合 posts → 返回帖子。
 * 列表流程：action = 'listPosts' 时由管理端读取 posts，游客无登录态也能查看广场。
 * 互动流程：点赞 / 评论 / 消息通知均通过云函数管理端读写，客户端不直接访问集合。
 * 集合权限建议：posts 设为「所有用户可读，客户端不可写」，
 * likes / comments / notifications 设为客户端不可读写（仅管理端可读写）。
 */
const cloudbase = require('@cloudbase/node-sdk');
const { audit } = require('./compliance');

const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV });
const db = app.database();

const MAX_TITLE = 40;
const MAX_CONTENT = 2000;
const MAX_NICKNAME = 24;
const MAX_MOOD = 10;
const MAX_POSTS = 100;
const MAX_COMMENTS = 100;
const MAX_COMMENT = 200;
const MAX_NOTIFICATIONS = 100;

/** 版本标记：探测脚本据此判断线上云函数是否为最新上传版本 */
const FUNCTION_VERSION = '2026-12-23.2';

function fail(message) {
  return { ok: false, message };
}

function cleanText(value, max) {
  return String(value || '')
    .trim()
    .slice(0, max);
}

/**
 * 通知是点赞/评论的附属能力，集合缺失或写入失败时只记录日志并降级，
 * 不能让主操作（点赞写入、评论写入、计数更新）整体失败。
 */
async function safeNotify(task, label) {
  try {
    await task();
  } catch (error) {
    console.error(`[moderatePublish] ${label} failed:`, error);
  }
}

/** 控制台手动新建的帖子 _id 可能与业务字段 id 不一致，更新时必须优先使用真实 _id */
function docIdOf(record, fallbackId) {
  return (record && (record._id || record.id)) || fallbackId;
}

/** 当前登录用户 ID：由云函数调用上下文解析，不信任前端传入的 userId */
function getCurrentUid() {
  try {
    const auth = app.auth();
    if (auth && typeof auth.getUserInfo === 'function') {
      const info = auth.getUserInfo() || {};
      const uid = info.uid || info.customUserId || info.openId;
      if (uid) return String(uid);
    }
  } catch (error) {
    // 继续尝试从调用上下文获取
  }
  try {
    if (typeof cloudbase.getCloudbaseContext === 'function') {
      const ctx = cloudbase.getCloudbaseContext() || {};
      const uid = ctx.UID || ctx.uid || ctx.CUSTOM_USER_ID || ctx.OPENID || ctx.openId;
      if (uid) return String(uid);
    }
  } catch (error) {
    // 无登录态时返回空
  }
  return '';
}

function stripId(item) {
  const copy = { ...item };
  delete copy._id;
  return copy;
}

async function findPost(postId) {
  const res = await db.collection('posts').where({ id: postId }).limit(1).get();
  return (res.data && res.data[0]) || null;
}

async function listPosts() {
  const uid = getCurrentUid();
  const res = await db.collection('posts').limit(MAX_POSTS).get();
  const posts = (res.data || []).map((item) => {
    const post = stripId(item);
    post.likeCount = Number(post.likeCount) || 0;
    post.commentCount = Number(post.commentCount) || 0;
    post.likedByMe = false;
    return post;
  });

  if (uid && posts.length) {
    const likedRes = await db.collection('likes').where({ userId: uid }).limit(MAX_POSTS).get();
    const likedIds = new Set((likedRes.data || []).map((item) => item.postId));
    posts.forEach((post) => {
      post.likedByMe = likedIds.has(post.id);
    });
  }

  posts.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  return { ok: true, posts, version: FUNCTION_VERSION };
}

async function listComments(payload) {
  const postId = cleanText(payload.postId, 64);
  if (!postId) return fail('缺少帖子信息');
  const res = await db.collection('comments').where({ postId }).limit(MAX_COMMENTS).get();
  const comments = (res.data || [])
    .map(stripId)
    .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  return { ok: true, comments };
}

async function addNotification(data) {
  const now = Date.now();
  const notice = {
    id: `notice_${now}_${Math.random().toString(36).slice(2, 8)}`,
    userId: data.userId,
    type: data.type,
    postId: data.postId,
    postTitle: data.postTitle || '',
    actorId: data.actorId,
    actorNickname: data.actorNickname || '梦境旅人',
    content: data.content || '',
    createdAt: now,
    read: false,
  };
  await db.collection('notifications').doc(notice.id).set(notice);
}

async function hasUnreadLikeNotice(recipientId, actorId, postId) {
  const res = await db
    .collection('notifications')
    .where({ userId: recipientId, type: 'like', actorId, postId, read: false })
    .limit(1)
    .get();
  return Boolean(res.data && res.data.length);
}

async function removeUnreadLikeNotice(recipientId, actorId, postId) {
  const res = await db
    .collection('notifications')
    .where({ userId: recipientId, type: 'like', actorId, postId, read: false })
    .limit(10)
    .get();
  const list = res.data || [];
  await Promise.all(
    list.map((item) => db.collection('notifications').doc(item._id || item.id).remove()),
  );
}

async function toggleLike(payload) {
  const uid = getCurrentUid();
  if (!uid) return fail('登录后才能点赞');
  const postId = cleanText(payload.postId, 64);
  if (!postId) return fail('缺少帖子信息');
  const post = await findPost(postId);
  if (!post) return fail('没有找到这段梦境');

  const likeId = `${postId}__${uid}`;
  const postDocId = docIdOf(post, postId);
  const likes = db.collection('likes');
  const existedRes = await likes.where({ postId, userId: uid }).limit(1).get();
  const existed = existedRes.data && existedRes.data[0];
  let likeCount = Number(post.likeCount) || 0;
  let liked = false;

  if (existed) {
    await likes.doc(existed._id || existed.id || likeId).remove();
    likeCount = Math.max(0, likeCount - 1);
    if (post.userId && post.userId !== uid) {
      await safeNotify(
        () => removeUnreadLikeNotice(post.userId, uid, postId),
        'removeUnreadLikeNotice',
      );
    }
  } else {
    await likes.doc(likeId).set({ id: likeId, postId, userId: uid, createdAt: Date.now() });
    likeCount += 1;
    liked = true;
    if (post.userId && post.userId !== uid) {
      const actorNickname = cleanText(payload.nickname, MAX_NICKNAME) || '梦境旅人';
      await safeNotify(async () => {
        const duplicated = await hasUnreadLikeNotice(post.userId, uid, postId);
        if (!duplicated) {
          await addNotification({
            userId: post.userId,
            type: 'like',
            postId,
            postTitle: post.title || '',
            actorId: uid,
            actorNickname,
          });
        }
      }, 'addLikeNotification');
    }
  }

  await db.collection('posts').doc(postDocId).update({ likeCount });
  return { ok: true, liked, likeCount };
}

async function addComment(payload) {
  const uid = getCurrentUid();
  if (!uid) return fail('登录后才能评论');
  const postId = cleanText(payload.postId, 64);
  const content = cleanText(payload.content, MAX_COMMENT);
  const nickname = cleanText(payload.nickname, MAX_NICKNAME) || '梦境旅人';
  if (!postId) return fail('缺少帖子信息');
  if (!content) return fail('评论内容不能为空');

  // 云函数侧二次审核，防止绕过前端预检
  const checked = audit({ content, nickname });
  if (!checked.ok) return fail(checked.reason || '内容未通过审核');

  const post = await findPost(postId);
  if (!post) return fail('没有找到这段梦境');

  const now = Date.now();
  const comment = {
    id: `comment_${now}_${Math.random().toString(36).slice(2, 8)}`,
    postId,
    userId: uid,
    nickname,
    content,
    createdAt: now,
  };
  await db.collection('comments').doc(comment.id).set(comment);

  const commentCount = (Number(post.commentCount) || 0) + 1;
  await db.collection('posts').doc(docIdOf(post, postId)).update({ commentCount });

  if (post.userId && post.userId !== uid) {
    await safeNotify(
      () =>
        addNotification({
          userId: post.userId,
          type: 'comment',
          postId,
          postTitle: post.title || '',
          actorId: uid,
          actorNickname: nickname,
          content: content.slice(0, 60),
        }),
      'addCommentNotification',
    );
  }

  return { ok: true, comment, commentCount };
}

async function getNotifications() {
  const uid = getCurrentUid();
  if (!uid) return { ok: true, notifications: [], unreadCount: 0 };
  try {
    const res = await db
      .collection('notifications')
      .where({ userId: uid })
      .limit(MAX_NOTIFICATIONS)
      .get();
    const notifications = (res.data || [])
      .map(stripId)
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const unreadCount = notifications.filter((item) => !item.read).length;
    return { ok: true, notifications, unreadCount, degraded: false };
  } catch (error) {
    // notifications 集合尚未创建等情况：按“没有消息”处理，避免前端入口整体报错
    console.error('[moderatePublish] getNotifications failed:', error);
    return { ok: true, notifications: [], unreadCount: 0, degraded: true };
  }
}

async function markNotificationsRead() {
  const uid = getCurrentUid();
  if (!uid) return { ok: true, unreadCount: 0 };
  try {
    const res = await db
      .collection('notifications')
      .where({ userId: uid, read: false })
      .limit(MAX_NOTIFICATIONS)
      .get();
    const list = res.data || [];
    await Promise.all(
      list.map((item) =>
        db.collection('notifications').doc(item._id || item.id).update({ read: true }),
      ),
    );
  } catch (error) {
    console.error('[moderatePublish] markNotificationsRead failed:', error);
  }
  return { ok: true, unreadCount: 0 };
}

exports.main = async (event) => {
  const payload = event || {};

  try {
    if (payload.action === 'listPosts') return await listPosts();
    if (payload.action === 'listComments') return await listComments(payload);
    if (payload.action === 'toggleLike') return await toggleLike(payload);
    if (payload.action === 'addComment') return await addComment(payload);
    if (payload.action === 'getNotifications') return await getNotifications();
    if (payload.action === 'markNotificationsRead') return await markNotificationsRead();
  } catch (error) {
    console.error('[moderatePublish] action failed:', payload && payload.action, error);
    return fail('操作失败，请稍后再试');
  }

  // 默认按发布流程处理
  const title = cleanText(payload.title, MAX_TITLE);
  const content = cleanText(payload.content, MAX_CONTENT);
  const nickname = cleanText(payload.nickname, MAX_NICKNAME);
  const mood = cleanText(payload.mood, MAX_MOOD);
  const userId = cleanText(payload.userId, 64);
  const dreamId = cleanText(payload.dreamId, 64);

  if (!userId || !dreamId) return fail('缺少发布信息，请登录后重试');
  if (!content) return fail('梦境内容不能为空');

  const checked = audit({ title, content, nickname });
  if (!checked.ok) return fail(checked.reason || '内容未通过审核');

  const posts = db.collection('posts');

  // 同一段梦重复发布时返回已有帖子，避免重复写入
  const existed = await posts.where({ userId, dreamId }).limit(1).get();
  if (existed.data && existed.data.length) {
    const post = stripId(existed.data[0]);
    post.likeCount = Number(post.likeCount) || 0;
    post.commentCount = Number(post.commentCount) || 0;
    return { ok: true, post };
  }

  const now = Date.now();
  const post = {
    id: `post_${now}_${Math.random().toString(36).slice(2, 8)}`,
    dreamId,
    userId,
    nickname: nickname || '梦境旅人',
    title,
    content,
    mood,
    likeCount: 0,
    commentCount: 0,
    createdAt: now,
  };

  await posts.doc(post.id).set(post);
  return { ok: true, post };
};
