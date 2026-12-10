import * as adapter from '@/adapters/local.adapter';
import { getCurrentUserId, setCurrentUserId } from '@/adapters/session';
import { cloudEnv } from '@/config/features';
import { migrateLegacyData } from './dream.service';

export type VerificationInfo = {
  verification_id?: string;
  is_user?: boolean;
};

export type AuthUser = {
  uid: string;
  email: string;
  loginType: string;
};

export type AuthState = {
  configured: boolean;
  ready: boolean;
  user: AuthUser | null;
};

type CloudbaseUser = {
  uid?: string;
  email?: string;
  loginType?: string;
};

type CloudbaseAuth = {
  currentUser: CloudbaseUser | null;
  hasLoginState: () => { user: CloudbaseUser } | null;
  onLoginStateChanged: (callback: (params?: { data?: { eventType?: string } }) => void) => void;
  getVerification: (params: { email: string }) => Promise<VerificationInfo>;
  signInWithEmail: (params: {
    verificationInfo: { verification_id: string; is_user: boolean };
    verificationCode: string;
    email: string;
  }) => Promise<unknown>;
  signOut: () => Promise<unknown>;
};

type CloudbaseQuery<T> = {
  limit: (value: number) => CloudbaseQuery<T>;
  skip: (value: number) => CloudbaseQuery<T>;
  get: () => Promise<{ data: T[]; total?: number }>;
};

type CloudbaseCollection<T> = CloudbaseQuery<T> & {
  doc: (id: string) => {
    set: (data: Record<string, unknown>) => Promise<unknown>;
  };
};

export type CloudbaseDatabase = {
  collection: <T = Record<string, unknown>>(name: string) => CloudbaseCollection<T>;
};

type CloudbaseApp = {
  auth: (options: { persistence: 'local' }) => CloudbaseAuth;
  database: () => CloudbaseDatabase;
};

const envId = (
  (import.meta.env.VITE_CLOUDBASE_ENV_ID as string | undefined) ||
  cloudEnv ||
  ''
).trim();

let app: CloudbaseApp | null = null;
let auth: CloudbaseAuth | null = null;
let authPromise: Promise<CloudbaseAuth | null> | null = null;
let bootstrapPromise: Promise<string> | null = null;
let state: AuthState = { configured: Boolean(envId), ready: false, user: null };
const listeners = new Set<(next: AuthState) => void>();

function emit(): void {
  listeners.forEach((listener) => listener(state));
}

function toAuthUser(user?: CloudbaseUser | null): AuthUser | null {
  if (!user || !user.uid) return null;
  return {
    uid: user.uid,
    email: user.email || '',
    loginType: user.loginType || '',
  };
}

async function getAuth(): Promise<CloudbaseAuth | null> {
  if (!envId) return null;
  if (auth) return auth;
  if (!authPromise) {
    authPromise = import('@cloudbase/js-sdk')
      .then((module) => {
        app = module.default.init({ env: envId }) as unknown as CloudbaseApp;
        auth = app.auth({ persistence: 'local' });
        return auth;
      })
      .catch((error) => {
        console.error('[auth] CloudBase 加载失败', error);
        authPromise = null;
        return null;
      });
  }
  return authPromise;
}

/**
 * 登录态变化时切换本地存储命名空间。
 * 游客 -> 登录：先把游客数据复制到账号命名空间，再切 userId。
 */
function applyUser(user?: CloudbaseUser | null): void {
  const next = toAuthUser(user);
  const previousId = getCurrentUserId();

  if (next && next.uid !== previousId) {
    if (!previousId) {
      adapter.readAlarms();
      adapter.claimGuestData(next.uid);
    }
    setCurrentUserId(next.uid);
    migrateLegacyData();
  } else if (!next && previousId) {
    setCurrentUserId('');
    migrateLegacyData();
  }

  state = { configured: Boolean(envId), ready: true, user: next };
  emit();
}

/** 启动时恢复登录态；返回当前本地存储使用的 userId */
export function bootstrapAuth(): Promise<string> {
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const instance = await getAuth();
    if (!instance) {
      setCurrentUserId('');
      migrateLegacyData();
      state = { configured: false, ready: true, user: null };
      emit();
      return '';
    }

    const loginState = instance.hasLoginState();
    const user = toAuthUser(loginState?.user || instance.currentUser);
    setCurrentUserId(user ? user.uid : '');
    migrateLegacyData();
    state = { configured: true, ready: true, user };
    emit();

    instance.onLoginStateChanged((params) => {
      const eventType = params?.data?.eventType;
      if (eventType === 'sign_out' || eventType === 'credentials_error') {
        applyUser(null);
        return;
      }
      if (eventType === 'sign_in') {
        applyUser(instance.currentUser);
      }
    });

    return getCurrentUserId();
  })();

  return bootstrapPromise;
}

/** 获取 CloudBase 数据库实例；未配置环境时返回 null */
export async function getDatabase(): Promise<CloudbaseDatabase | null> {
  await getAuth();
  return app ? app.database() : null;
}

export function getAuthState(): AuthState {
  return state;
}

export function subscribeAuth(listener: (next: AuthState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function sendEmailCode(email: string): Promise<VerificationInfo> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  const normalized = email.trim();
  if (!normalized) throw new Error('请输入邮箱');

  const info = await instance.getVerification({ email: normalized });
  if (!info?.verification_id) throw new Error('验证码发送失败，请稍后重试');
  return info;
}

export async function loginWithEmail(
  email: string,
  code: string,
  info: VerificationInfo,
): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  if (!info?.verification_id) throw new Error('请先获取邮箱验证码');
  if (!code.trim()) throw new Error('请输入验证码');

  await instance.signInWithEmail({
    verificationInfo: {
      verification_id: info.verification_id,
      is_user: Boolean(info.is_user),
    },
    verificationCode: code.trim(),
    email: email.trim(),
  });

  // 登录事件可能异步到达，这里主动同步一次，保证页面立刻切到账号数据
  applyUser(instance.currentUser);
}

export async function logout(): Promise<void> {
  const instance = await getAuth();
  if (!instance) return;
  await instance.signOut();
  applyUser(null);
}
