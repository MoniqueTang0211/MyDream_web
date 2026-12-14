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

type CloudbaseError = {
  message?: string;
  msg?: string;
  code?: string;
};

type CloudbaseAuthResult = {
  data?: { user?: CloudbaseUser };
  error?: CloudbaseError | null;
};

type SignUpVerify = (params: { token: string }) => Promise<CloudbaseAuthResult>;

type SignUpResult = {
  data?: { verifyOtp?: SignUpVerify };
  error?: CloudbaseError | null;
};

type ResetPasswordResult = {
  data?: {
    updateUser?: (attrs: { nonce: string; password: string }) => Promise<CloudbaseAuthResult>;
  };
  error?: CloudbaseError | null;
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
  signUp: (params: { email: string; password: string }) => Promise<SignUpResult>;
  signInWithPassword: (params: {
    email: string;
    password: string;
  }) => Promise<CloudbaseAuthResult>;
  resetPasswordForEmail: (email: string) => Promise<ResetPasswordResult>;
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

let pendingSignUp: SignUpVerify | null = null;
let pendingPasswordUpdate:
  | ((attrs: { nonce: string; password: string }) => Promise<CloudbaseAuthResult>)
  | null = null;

function mapAuthError(error: CloudbaseError, fallback: string): string {
  const raw = (error.message || error.msg || '').trim();
  const lower = raw.toLowerCase();
  const code = (error.code || '').toLowerCase();
  if (
    code.includes('provider_not_enabled') ||
    lower.includes('provider_not_enabled') ||
    lower.includes('provider not enabled')
  ) {
    return '密码登录未开启，请在 CloudBase 控制台开启「用户名密码登录」';
  }
  if (
    code.includes('invalid_username_or_password') ||
    lower.includes('invalid_username_or_password') ||
    code.includes('invalid_credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return '邮箱或密码错误，请重试';
  }
  if (lower.includes('password') && (lower.includes('invalid') || lower.includes('incorrect'))) {
    return '密码错误，请重试';
  }
  if (lower.includes('already') || lower.includes('exist')) {
    return '该邮箱已注册，请直接登录';
  }
  if (lower.includes('not found') || lower.includes('not exist')) {
    return '该邮箱尚未注册';
  }
  if (lower.includes('verification') || lower.includes('code') || lower.includes('otp')) {
    return '验证码错误或已过期';
  }
  if (lower.includes('rate') || lower.includes('frequent') || lower.includes('too many')) {
    return '操作太频繁，请稍后再试';
  }
  return raw || fallback;
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error) {
    return new Error(mapAuthError({ message: error.message }, fallback));
  }
  if (error && typeof error === 'object') {
    return new Error(mapAuthError(error as CloudbaseError, fallback));
  }
  return new Error(fallback);
}

/** CloudBase 密码规则：8-32 位，同时包含字母和数字 */
export function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 32 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password)
  );
}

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

/** 发送注册验证码，并保存后续校验用的回调 */
export async function registerWithEmail(email: string, password: string): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  const normalized = email.trim();
  if (!normalized) throw new Error('请输入邮箱');
  if (!isValidPassword(password)) {
    throw new Error('密码需为 8-32 位，且同时包含字母和数字');
  }

  try {
    const result = await instance.signUp({ email: normalized, password });
    if (result.error) throw new Error(mapAuthError(result.error, '注册失败，请稍后重试'));
    const verifyOtp = result.data?.verifyOtp;
    if (!verifyOtp) throw new Error('验证码发送失败，请稍后重试');
    pendingSignUp = verifyOtp;
  } catch (error) {
    throw toError(error, '注册失败，请稍后重试');
  }
}

/** 校验注册验证码；成功后自动登录 */
export async function completeRegistration(code: string): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  if (!pendingSignUp) throw new Error('请先获取注册验证码');
  if (!code.trim()) throw new Error('请输入验证码');

  try {
    const result = await pendingSignUp({ token: code.trim() });
    if (result.error) {
      throw new Error(mapAuthError(result.error, '注册失败，请检查验证码'));
    }
    pendingSignUp = null;
    applyUser(result.data?.user || instance.currentUser);
  } catch (error) {
    throw toError(error, '注册失败，请检查验证码');
  }
}

/** 邮箱 + 密码登录 */
export async function loginWithPassword(email: string, password: string): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  const normalized = email.trim();
  if (!normalized) throw new Error('请输入邮箱');
  if (!password) throw new Error('请输入密码');

  try {
    const result = await instance.signInWithPassword({ email: normalized, password });
    if (result.error) throw new Error(mapAuthError(result.error, '登录失败，请检查邮箱和密码'));
    applyUser(result.data?.user || instance.currentUser);
  } catch (error) {
    throw toError(error, '登录失败，请检查邮箱和密码');
  }
}

/** 已登录用户设置密码：先发送邮箱验证码 */
export async function sendPasswordSetupCode(email: string): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  const normalized = email.trim();
  if (!normalized) throw new Error('当前账号没有邮箱，无法设置密码');

  try {
    const result = await instance.resetPasswordForEmail(normalized);
    if (result.error) throw new Error(mapAuthError(result.error, '验证码发送失败，请稍后重试'));
    const updateUser = result.data?.updateUser;
    if (!updateUser) throw new Error('验证码发送失败，请稍后重试');
    pendingPasswordUpdate = updateUser;
  } catch (error) {
    throw toError(error, '验证码发送失败，请稍后重试');
  }
}

/** 校验验证码并保存新密码 */
export async function completePasswordSetup(code: string, password: string): Promise<void> {
  const instance = await getAuth();
  if (!instance) throw new Error('未配置 CloudBase 环境，请先填写 VITE_CLOUDBASE_ENV_ID');
  if (!pendingPasswordUpdate) throw new Error('请先获取验证码');
  if (!code.trim()) throw new Error('请输入验证码');
  if (!isValidPassword(password)) {
    throw new Error('密码需为 8-32 位，且同时包含字母和数字');
  }

  try {
    const result = await pendingPasswordUpdate({ nonce: code.trim(), password });
    if (result.error) {
      throw new Error(mapAuthError(result.error, '设置密码失败，请检查验证码'));
    }
    pendingPasswordUpdate = null;
    applyUser(result.data?.user || instance.currentUser);
  } catch (error) {
    throw toError(error, '设置密码失败，请检查验证码');
  }
}
