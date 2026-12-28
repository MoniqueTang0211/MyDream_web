import { callFunction, getDatabase } from '@/services/auth.service';
import type {
  Alarm,
  Dream,
  DreamTheme,
  SquareComment,
  SquareNotification,
  SquarePost,
  TarotReading,
} from '@/services/types';

export type CloudData = {
  dreams: Dream[];
  themes: DreamTheme[];
  alarms: Alarm[];
  readings: TarotReading[];
};

const COLLECTIONS = {
  dreams: 'dreams',
  themes: 'themes',
  alarms: 'alarms',
  readings: 'readings',
} as const;

export type CloudCollectionName = keyof typeof COLLECTIONS;

/** 广场公开投影集合：只放审核通过的帖子，客户端仅读，写入只走云函数 */
const POSTS_COLLECTION = 'posts';

/** CloudBase Web 端单次查询上限保守取 20，避免不同环境限制差异导致漏数据 */
const PAGE_SIZE = 20;
const WRITE_CONCURRENCY = 8;

function sanitize(item: object): Record<string, unknown> {
  const raw = JSON.parse(JSON.stringify(item)) as Record<string, unknown>;
  Object.keys(raw).forEach((key) => {
    if (key.startsWith('_')) delete raw[key];
  });
  return raw;
}

async function writeCollection(name: string, items: object[]): Promise<void> {
  if (!items.length) return;
  const db = await getDatabase();
  if (!db) throw new Error('未配置 CloudBase 环境');

  const collection = db.collection(name);
  for (let index = 0; index < items.length; index += WRITE_CONCURRENCY) {
    const chunk = items.slice(index, index + WRITE_CONCURRENCY);
    await Promise.all(
      chunk.map((item) => {
        const id = String((item as { id?: string }).id || '');
        if (!id) return Promise.resolve();
        return collection.doc(id).set(sanitize(item));
      }),
    );
  }
}

async function readCollection<T>(name: string): Promise<T[]> {
  const db = await getDatabase();
  if (!db) throw new Error('未配置 CloudBase 环境');

  const collection = db.collection<T>(name);
  const all: T[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await collection.skip(offset).limit(PAGE_SIZE).get();
    const page = Array.isArray(result.data) ? result.data : [];

    page.forEach((item) => {
      const raw = { ...(item as Record<string, unknown>) };
      Object.keys(raw).forEach((key) => {
        if (key.startsWith('_')) delete raw[key];
      });
      all.push(raw as T);
    });

    if (page.length < PAGE_SIZE) break;
    if (typeof result.total === 'number' && all.length >= result.total) break;
  }

  return all;
}

export async function uploadAll(data: CloudData): Promise<void> {
  await writeCollection(COLLECTIONS.dreams, data.dreams);
  await writeCollection(COLLECTIONS.themes, data.themes);
  await writeCollection(COLLECTIONS.alarms, data.alarms);
  await writeCollection(COLLECTIONS.readings, data.readings);
}

/** 单条/少量记录增量写入，按 id 覆盖，供保存时自动同步使用 */
export async function upsertRecords(name: CloudCollectionName, items: object[]): Promise<void> {
  await writeCollection(COLLECTIONS[name], items);
}

/** 删除云端记录，供本机删除时同步清理使用 */
export async function deleteRecords(name: CloudCollectionName, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDatabase();
  if (!db) throw new Error('未配置 CloudBase 环境');

  const collection = db.collection(COLLECTIONS[name]);
  await Promise.all(ids.map((id) => collection.doc(id).remove()));
}

export async function fetchAll(): Promise<CloudData> {
  const [dreams, themes, alarms, readings] = await Promise.all([
    readCollection<Dream>(COLLECTIONS.dreams),
    readCollection<DreamTheme>(COLLECTIONS.themes),
    readCollection<Alarm>(COLLECTIONS.alarms),
    readCollection<TarotReading>(COLLECTIONS.readings),
  ]);

  return { dreams, themes, alarms, readings };
}

type SquareActionResponse = {
  ok?: boolean;
  message?: string;
};

type ListPostsResponse = SquareActionResponse & {
  posts?: SquarePost[];
};

type ListCommentsResponse = SquareActionResponse & {
  comments?: SquareComment[];
};

type ToggleLikeResponse = SquareActionResponse & {
  liked?: boolean;
  likeCount?: number;
};

type AddCommentResponse = SquareActionResponse & {
  comment?: SquareComment;
  commentCount?: number;
};

type NotificationsResponse = SquareActionResponse & {
  notifications?: SquareNotification[];
  unreadCount?: number;
};

function normalizePost(post: SquarePost): SquarePost {
  return {
    ...post,
    likeCount: Number(post.likeCount) || 0,
    commentCount: Number(post.commentCount) || 0,
    likedByMe: Boolean(post.likedByMe),
  };
}

async function callSquareAction<T extends SquareActionResponse>(
  data: Record<string, unknown>,
): Promise<T> {
  const result = await callFunction<T>('moderatePublish', data);
  if (!result) throw new Error('未配置云端服务，请稍后再试');
  return result;
}

/**
 * 读取广场公开投影集合（只含审核通过的帖子）。
 * 优先走云函数读取，游客没有登录态也能看广场；云函数不可用时回退直连读取（登录用户可用）。
 */
export async function listPosts(): Promise<SquarePost[]> {
  try {
    const result = await callSquareAction<ListPostsResponse>({ action: 'listPosts' });
    if (result.ok && Array.isArray(result.posts)) {
      return result.posts
        .map(normalizePost)
        .sort((a, b) => b.createdAt - a.createdAt);
    }
  } catch {
    // 云函数暂不可用时回退到直连读取
  }
  const posts = await readCollection<SquarePost>(POSTS_COLLECTION);
  return posts.map(normalizePost).sort((a, b) => b.createdAt - a.createdAt);
}

/** 读取某条帖子的评论（公开可读） */
export async function listComments(postId: string): Promise<SquareComment[]> {
  const result = await callSquareAction<ListCommentsResponse>({
    action: 'listComments',
    postId,
  });
  if (!result.ok) throw new Error(result.message || '暂时无法加载评论');
  return Array.isArray(result.comments) ? result.comments : [];
}

/** 点赞 / 取消点赞（需登录，身份由云函数上下文识别） */
export async function toggleLike(
  postId: string,
  nickname: string,
): Promise<{ liked: boolean; likeCount: number }> {
  const result = await callSquareAction<ToggleLikeResponse>({
    action: 'toggleLike',
    postId,
    nickname,
  });
  if (!result.ok) throw new Error(result.message || '点赞失败，请稍后再试');
  return { liked: Boolean(result.liked), likeCount: Number(result.likeCount) || 0 };
}

/** 发布评论（需登录，云函数二次审核） */
export async function addComment(
  postId: string,
  content: string,
  nickname: string,
): Promise<{ comment: SquareComment; commentCount: number }> {
  const result = await callSquareAction<AddCommentResponse>({
    action: 'addComment',
    postId,
    content,
    nickname,
  });
  if (!result.ok || !result.comment) {
    throw new Error(result.message || '评论失败，请稍后再试');
  }
  return { comment: result.comment, commentCount: Number(result.commentCount) || 0 };
}

/** 读取当前登录用户的消息通知 */
export async function fetchNotifications(): Promise<{
  notifications: SquareNotification[];
  unreadCount: number;
}> {
  const result = await callSquareAction<NotificationsResponse>({
    action: 'getNotifications',
  });
  if (!result.ok) throw new Error(result.message || '暂时无法加载消息');
  const notifications = Array.isArray(result.notifications) ? result.notifications : [];
  return {
    notifications,
    unreadCount: Number(result.unreadCount) || 0,
  };
}

/** 将当前登录用户的通知全部标记为已读 */
export async function markNotificationsRead(): Promise<void> {
  const result = await callSquareAction<SquareActionResponse>({
    action: 'markNotificationsRead',
  });
  if (!result.ok) throw new Error(result.message || '消息状态更新失败');
}

export type PublishPostPayload = {
  dreamId: string;
  title: string;
  content: string;
  mood: string;
  nickname: string;
  userId: string;
};

type PublishPostResponse = {
  ok?: boolean;
  message?: string;
  post?: SquarePost;
};

/** 通过云函数发布：云函数做权威审核并写入 posts 集合，客户端不直接写库 */
export async function publishPost(payload: PublishPostPayload): Promise<SquarePost> {
  const result = await callFunction<PublishPostResponse>(
    'moderatePublish',
    payload as unknown as Record<string, unknown>,
  );
  if (!result) throw new Error('未配置云端服务，暂无法发布');
  if (!result.ok || !result.post) throw new Error(result.message || '发布失败，请稍后再试');
  return result.post;
}
