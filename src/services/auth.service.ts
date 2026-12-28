import * as adapter from '@/adapters/local.adapter';
import { getCurrentUserId, setCurrentUserId } from '@/adapters/session';
import { cloudEnv } from '@/config/features';
import { migrateLegacyData } from './dream.service';
import * as sync from './sync.service';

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
  /** v3 登录接口用 id 表示用户 ID */
  id?: string;
  sub?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  loginType?: string;
  is_anonymous?: boolean;
  isAnonymous?: boolean;
  role?: string[];
  name?: string;
  username?: string;
  /** 新版 SDK 用 providers 表示登录方式，匿名账号的 provider 为 anonymous */
  providers?: Array<string | Record<string, unknown>>;
  created_from?: string;
  user_metadata?: {
    name?: string;
    nickName?: string;
  };
  update?: (info: { name?: string }) => Promise<unknown>;
  refresh?: () => Promise<unknown>;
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
  signInWithPassword: (params: { email: string; password: string }) => Promise<CloudbaseAuthResult>;
  signInAnonymously?: () => Promise<unknown>;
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
    remove: () => Promise<unknown>;
  };
};

export type CloudbaseDatabase = {
  collection: <T = Record<string, unknown>>(name: string) => CloudbaseCollection<T>;
};

type CloudbaseFunctionResponse = {
  result?: unknown;
  data?: { result?: unknown };
};

type CloudbaseApp = {
  auth: (options: { persistence: 'local' }) => CloudbaseAuth;
  database: () => CloudbaseDatabase;
  callFunction: (options: {
    name: string;
    data?: Record<string, unknown>;
  }) => Promise<CloudbaseFunctionResponse>;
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
  ((attrs: { nonce: string; password: string }) => Promise<CloudbaseAuthResult>) | null = null;
let guestPromise: Promise<void> | null = null;

/**
 * 主动匿名登录得到的 uid 集合。
 * 不同版本 SDK 返回的匿名用户字段不一致（线上实测只有 uid/name/providers），
 * 用 uid 做第二重判定，并持久化到 localStorage，保证刷新恢复的匿名会话仍被识别为游客。
 */
const ANON_UID_STORAGE_KEY = '__dream_anonymous_uids__';
const knownAnonymousUids = new Set<string>();

function loadStoredAnonymousUids(): void {
  try {
    const raw = localStorage.getItem(ANON_UID_STORAGE_KEY);
    if (!raw) return;
    const list: unknown = JSON.parse(raw);
    if (Array.isArray(list)) {
      list.forEach((uid) => {
        if (uid) knownAnonymousUids.add(String(uid));
      });
    }
  } catch {
    // 存储不可用或 JSON 异常时忽略，字段判定仍可覆盖
  }
}

function rememberAnonymousUid(user?: CloudbaseUser | null): void {
  const uid = user?.uid || user?.id || user?.sub || '';
  if (!uid) return;
  knownAnonymousUids.add(uid);
  try {
    localStorage.setItem(
      ANON_UID_STORAGE_KEY,
      JSON.stringify([...knownAnonymousUids].slice(-20)),
    );
  } catch {
    // 持久化失败不影响本次会话内的判定
  }
}

loadStoredAnonymousUids();

/** 登录后自动拉取云端的等待上限，超时不阻塞进入应用 */
const LOGIN_SYNC_TIMEOUT_MS = 8000;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), ms);
    task.then(finish).catch(() => finish(null));
  });
}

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

/** 匿名登录账号只用于游客访问云端能力，业务上仍视为游客 */
export function isAnonymousUser(user?: CloudbaseUser | null): boolean {
  if (!user) return false;
  const uid = user.uid || user.id || user.sub || '';
  if (uid && knownAnonymousUids.has(uid)) return true;
  if (user.is_anonymous === true || user.isAnonymous === true) return true;
  if (
    Array.isArray(user.role) &&
    user.role.some((role) => String(role || '').toLowerCase().includes('anonymous'))
  ) {
    return true;
  }
  if (String(user.loginType || '').toLowerCase() === 'anonymous') return true;
  if (Array.isArray(user.providers)) {
    const viaProvider = user.providers.some((provider) => {
      if (!provider) return false;
      if (typeof provider === 'string') {
        return provider.toLowerCase().includes('anonymous');
      }
      const name = String(
        provider.provider || provider.providerId || provider.type || provider.name || '',
      ).toLowerCase();
      return name.includes('anonymous');
    });
    if (viaProvider) return true;
  }
  // 线上 SDK 匿名账号的兜底特征：无邮箱/手机号，默认昵称固定为 anonymous
  const hasContact = Boolean(
    String(user.email || '').trim() || String(user.phone || user.mobile || '').trim(),
  );
  const displayName = String(user.name || '').trim().toLowerCase();
  if (!hasContact && displayName === 'anonymous') return true;
  return false;
}

function toAuthUser(user?: CloudbaseUser | null): AuthUser | null {
  if (!user || isAnonymousUser(user)) return null;
  // 密码登录等 v3 接口返回的 user 只有 id，兼容 uid / sub
  const uid = user.uid || user.id || user.sub || '';
  if (!uid) return null;
  return {
    uid,
    email: user.email || '',
    loginType: user.loginType || '',
  };
}

/**
 * 游客调用云端能力前静默建立匿名会话。
 * 新版云开发环境通过匿名登录放行未登录访问，失败时静默降级由调用方处理。
 */
async function ensureGuestSession(instance: CloudbaseAuth): Promise<void> {
  if (state.user) return;
  const current = instance.currentUser || instance.hasLoginState()?.user;
  if (current) {
    // 刷新后恢复的匿名会话同样登记，避免 SDK 字段缺失时被误判为正式用户
    if (isAnonymousUser(current)) rememberAnonymousUid(current);
    return;
  }
  if (typeof instance.signInAnonymously !== 'function') return;
  if (!guestPromise) {
    guestPromise = Promise.resolve()
      .then(() => instance.signInAnonymously?.())
      .then((result) => {
        const signedUser =
          (result as { data?: { user?: CloudbaseUser } } | undefined)?.data?.user ||
          instance.currentUser ||
          instance.hasLoginState()?.user;
        if (signedUser && isAnonymousUser(signedUser)) rememberAnonymousUid(signedUser);
      })
      .catch(() => undefined)
      .finally(() => {
        guestPromise = null;
      });
  }
  await guestPromise;
}

/** 正式登录/注册前清理匿名游客会话，避免匿名身份干扰账号登录 */
async function signOutAnonymous(instance: CloudbaseAuth): Promise<void> {
  const current = instance.currentUser || instance.hasLoginState()?.user;
  if (!current || !isAnonymousUser(current)) return;
  try {
    await instance.signOut();
  } catch {
    // 清理失败不阻塞正式登录
  }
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

/** 昵称最多 12 个字符，与 profile.service 保持一致 */
const PROFILE_NAME_MAX_LENGTH = 12;

function resolveCloudName(user?: CloudbaseUser | null): string {
  const raw = user?.name || user?.user_metadata?.name || user?.user_metadata?.nickName || '';
  return String(raw || '').trim().slice(0, PROFILE_NAME_MAX_LENGTH);
}

/** 把昵称写入 CloudBase 账号资料，供其他设备登录后同步；失败静默降级 */
export async function setAuthProfileName(name: string): Promise<void> {
  const normalized = String(name || '').trim();
  if (!normalized || !state.user) return;
  try {
    const instance = auth || (await getAuth());
    const current = instance?.currentUser;
    if (!current || typeof current.update !== 'function') return;
    await current.update({ name: normalized });
    // 更新接口可能只返回局部字段，重新拉一次完整资料，避免本地缓存丢失 uid 等字段
    if (typeof current.refresh === 'function') await current.refresh();
  } catch {
    // 云端昵称同步失败不影响本机使用
  }
}

/** 登录后对齐本机与云端昵称：本机没有时取云端，云端缺失或不同时回传本机 */
function syncProfileName(user?: CloudbaseUser | null): void {
  const cloudName = resolveCloudName(user) || resolveCloudName(auth?.currentUser);
  const local = adapter.readUserProfile();

  if (cloudName) {
    if (!local?.name) {
      adapter.writeUserProfile({ name: cloudName, nameChanges: [], updatedAt: Date.now() });
    } else if (local.name !== cloudName) {
      void setAuthProfileName(local.name);
    }
  } else if (local?.name) {
    void setAuthProfileName(local.name);
  }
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
  if (next) syncProfileName(user);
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
    const persistedUser = loginState?.user || instance.currentUser;
    if (persistedUser && isAnonymousUser(persistedUser)) rememberAnonymousUid(persistedUser);
    const user = toAuthUser(persistedUser);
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
        const current = instance.currentUser;
        if (isAnonymousUser(current)) return;
        applyUser(current);
        void sync.syncAfterLogin();
      }
    });

    // 启动时已登录：先拉取并合并云端数据，再进入应用（超时则静默跳过）
    if (user) {
      await withTimeout(sync.syncAfterLogin(), LOGIN_SYNC_TIMEOUT_MS);
    }

    return getCurrentUserId();
  })();

  return bootstrapPromise;
}

/** 获取 CloudBase 数据库实例；未配置环境时返回 null */
export async function getDatabase(): Promise<CloudbaseDatabase | null> {
  await getAuth();
  return app ? app.database() : null;
}

/** 调用云函数；未配置环境时返回 null，由调用方决定如何提示 */
export async function callFunction<T = unknown>(
  name: string,
  data?: Record<string, unknown>,
): Promise<T | null> {
  const instance = await getAuth();
  if (!instance || !app) return null;
  await ensureGuestSession(instance);
  const response = await app.callFunction({ name, data: data || {} });
  const payload =
    response && response.result !== undefined
      ? response.result
      : response && response.data
        ? response.data.result
        : null;
  return (payload ?? null) as T | null;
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

  await signOutAnonymous(instance);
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
  await withTimeout(sync.syncAfterLogin(), LOGIN_SYNC_TIMEOUT_MS);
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
    await signOutAnonymous(instance);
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
    await withTimeout(sync.syncAfterLogin(), LOGIN_SYNC_TIMEOUT_MS);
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
    await signOutAnonymous(instance);
    const result = await instance.signInWithPassword({ email: normalized, password });
    if (result.error) throw new Error(mapAuthError(result.error, '登录失败，请检查邮箱和密码'));
    applyUser(result.data?.user || instance.currentUser);
    await withTimeout(sync.syncAfterLogin(), LOGIN_SYNC_TIMEOUT_MS);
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
