import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, TourModal, useToast } from '@/components';
import Page from '@/components/Page/Page';
import {
  completePasswordSetup,
  completeRegistration,
  getAuthState,
  isValidPassword,
  loginWithEmail,
  loginWithPassword,
  logout,
  registerWithEmail,
  sendEmailCode,
  sendPasswordSetupCode,
  subscribeAuth,
  type AuthState,
  type VerificationInfo,
} from '@/services/auth.service';
import {
  applyCloudSnapshot,
  fetchCloudSnapshot,
  localSummary,
  uploadLocal,
  type BackupSummary,
} from '@/services/backup.service';
import {
  DEFAULT_DISPLAY_NAME,
  NAME_MAX_LENGTH,
  getNameState,
  getDisplayName,
  hasName,
  saveInitialName,
  updateName,
  validateName,
  type NameState,
} from '@/services/profile.service';
import './page.css';

function useCountdown() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  return {
    seconds,
    start: (value = 60) => setSeconds(value),
  };
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>(() => getAuthState());
  const [loginOpen, setLoginOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'code' | 'password'>('code');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [verification, setVerification] = useState<VerificationInfo | null>(null);
  const [sending, setSending] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerConfirm, setRegisterConfirm] = useState('');
  const [registerCode, setRegisterCode] = useState('');
  const [registerSent, setRegisterSent] = useState(false);
  const [registerBusy, setRegisterBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [setupSent, setSetupSent] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [localCounts, setLocalCounts] = useState<BackupSummary | null>(null);
  const [displayName, setDisplayName] = useState(() => getDisplayName());
  const [nameOpen, setNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameState, setNameState] = useState<NameState>(() => getNameState());
  const [nameBusy, setNameBusy] = useState(false);
  const loginCountdown = useCountdown();
  const registerCountdown = useCountdown();
  const setupCountdown = useCountdown();

  useEffect(() => subscribeAuth(setAuthState), []);

  useEffect(() => {
    setDisplayName(getDisplayName());
  }, [authState]);

  function closeLogin() {
    setLoginOpen(false);
    setCode('');
    setPassword('');
    setAuthMode('code');
    setVerification(null);
  }

  function openRegister() {
    closeLogin();
    setRegisterOpen(true);
  }

  function closeRegister() {
    setRegisterOpen(false);
    setRegisterName('');
    setRegisterEmail('');
    setRegisterPassword('');
    setRegisterConfirm('');
    setRegisterCode('');
    setRegisterSent(false);
  }

  function openNameEdit() {
    setNameDraft(hasName() ? displayName : '');
    setNameState(getNameState());
    setNameOpen(true);
  }

  function closeNameEdit() {
    if (nameBusy) return;
    setNameOpen(false);
  }

  function handleSaveName() {
    if (nameBusy) return;
    setNameBusy(true);
    const result = updateName(nameDraft);
    setNameBusy(false);
    setNameState(result.state);

    if (!result.ok) {
      show(result.error || '昵称保存失败', { type: 'error' });
      return;
    }

    setDisplayName(getDisplayName());
    setNameOpen(false);
    show(
      result.state.remaining > 0
        ? `昵称已更新，本周期还可修改 ${result.state.remaining} 次`
        : '昵称已更新，本周期修改次数已用完',
    );
  }

  function openPasswordSetup() {
    setPasswordOpen(true);
    setSetupCode('');
    setNewPassword('');
    setNewPasswordConfirm('');
    setSetupSent(false);
  }

  function closePasswordSetup() {
    setPasswordOpen(false);
    setSetupCode('');
    setNewPassword('');
    setNewPasswordConfirm('');
    setSetupSent(false);
  }

  async function handleSendCode() {
    setSending(true);
    try {
      const info = await sendEmailCode(email);
      setVerification(info);
      loginCountdown.start();
      show('验证码已发送，请查收邮箱');
    } catch (error) {
      show(error instanceof Error ? error.message : '验证码发送失败', { type: 'error' });
    } finally {
      setSending(false);
    }
  }

  async function handleLogin() {
    if (!verification) return;
    setLoggingIn(true);
    try {
      await loginWithEmail(email, code, verification);
      closeLogin();
      show('登录成功，本机数据已归入账号');
    } catch (error) {
      show(error instanceof Error ? error.message : '登录失败', { type: 'error' });
    } finally {
      setLoggingIn(false);
    }
  }

  async function handlePasswordLogin() {
    if (!email.trim() || !password) return;
    setLoggingIn(true);
    try {
      await loginWithPassword(email, password);
      closeLogin();
      show('登录成功，本机数据已归入账号');
    } catch (error) {
      show(error instanceof Error ? error.message : '登录失败', { type: 'error' });
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleRegisterSend() {
    const nameError = validateName(registerName);
    if (nameError) {
      show(nameError, { type: 'error' });
      return;
    }
    if (!registerEmail.trim()) {
      show('请输入邮箱', { type: 'error' });
      return;
    }
    if (!isValidPassword(registerPassword)) {
      show('密码需为 8-32 位，且同时包含字母和数字', { type: 'error' });
      return;
    }
    if (registerPassword !== registerConfirm) {
      show('两次输入的密码不一致', { type: 'error' });
      return;
    }

    setRegisterBusy(true);
    try {
      await registerWithEmail(registerEmail, registerPassword);
      setRegisterSent(true);
      registerCountdown.start();
      show('验证码已发送，请查收邮箱');
    } catch (error) {
      show(error instanceof Error ? error.message : '注册失败，请稍后重试', { type: 'error' });
    } finally {
      setRegisterBusy(false);
    }
  }

  async function handleRegisterComplete() {
    if (!registerCode.trim()) return;
    setRegisterBusy(true);
    try {
      await completeRegistration(registerCode);
      saveInitialName(registerName);
      setDisplayName(getDisplayName());
      closeRegister();
      show('注册成功，已自动登录');
    } catch (error) {
      show(error instanceof Error ? error.message : '注册失败，请检查验证码', { type: 'error' });
    } finally {
      setRegisterBusy(false);
    }
  }

  async function handleSetupSend() {
    const accountEmail = authState.user?.email || '';
    if (!accountEmail) {
      show('当前账号没有邮箱，无法设置密码', { type: 'error' });
      return;
    }
    if (!isValidPassword(newPassword)) {
      show('密码需为 8-32 位，且同时包含字母和数字', { type: 'error' });
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      show('两次输入的密码不一致', { type: 'error' });
      return;
    }
    setSetupBusy(true);
    try {
      await sendPasswordSetupCode(accountEmail);
      setSetupSent(true);
      setupCountdown.start();
      show('验证码已发送，请查收邮箱');
    } catch (error) {
      show(error instanceof Error ? error.message : '验证码发送失败', { type: 'error' });
    } finally {
      setSetupBusy(false);
    }
  }

  async function handleSetupSave() {
    if (!isValidPassword(newPassword)) {
      show('密码需为 8-32 位，且同时包含字母和数字', { type: 'error' });
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      show('两次输入的密码不一致', { type: 'error' });
      return;
    }
    if (!setupCode.trim()) return;

    setSetupBusy(true);
    try {
      await completePasswordSetup(setupCode, newPassword);
      closePasswordSetup();
      show('密码已设置，可以用邮箱 + 密码登录了');
    } catch (error) {
      show(error instanceof Error ? error.message : '设置密码失败', { type: 'error' });
    } finally {
      setSetupBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
      show('已退出登录，回到游客模式');
    } catch (error) {
      show(error instanceof Error ? error.message : '退出失败', { type: 'error' });
    }
  }

  function openBackup() {
    setLocalCounts(localSummary());
    setBackupOpen(true);
  }

  async function handleUpload() {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const result = await uploadLocal();
      setBackupOpen(false);
      show(`已上传 ${result.dreams} 条梦境、${result.themes} 个主题`);
    } catch (error) {
      show(error instanceof Error ? error.message : '上传失败，请稍后重试', { type: 'error' });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestore() {
    if (restoreBusy) return;
    setRestoreBusy(true);
    try {
      const data = await fetchCloudSnapshot();
      const result = applyCloudSnapshot(data);
      setRestoreOpen(false);
      show(`已恢复 ${result.dreams} 条梦境、${result.themes} 个主题`);
    } catch (error) {
      show(error instanceof Error ? error.message : '恢复失败，请稍后重试', { type: 'error' });
    } finally {
      setRestoreBusy(false);
    }
  }

  const isLoggedIn = Boolean(authState.user);
  const nameHint =
    nameState.remaining > 0
      ? `每 30 天最多修改 2 次，当前还可修改 ${nameState.remaining} 次。`
      : `本周期修改次数已用完，${new Date(nameState.nextAvailableAt).toLocaleDateString('zh-CN', {
          month: 'long',
          day: 'numeric',
        })}后可再次修改。`;

  return (
    <>
      <Page className="profile-page" title="我的" showBack backTo="/">
        <section className="profile-card">
          <div className="avatar" aria-hidden="true">
            梦
          </div>
          <div className="profile-copy">
            <div className="profile-name-row">
              <p className="profile-name">{displayName || DEFAULT_DISPLAY_NAME}</p>
              {isLoggedIn ? (
                <button type="button" className="profile-name-edit" onClick={openNameEdit}>
                  修改昵称
                </button>
              ) : null}
            </div>
            <p className="profile-note">记录今晚的奇遇</p>
          </div>
          <span className="profile-badge">
            {isLoggedIn ? '已登录' : authState.configured ? '游客模式' : '本地模式'}
          </span>
        </section>

        {authState.configured ? (
          <section className="account-card">
            <div className="account-copy">
              <p className="account-title">
                {isLoggedIn ? authState.user?.email || '已登录' : '游客模式'}
              </p>
              <p className="account-note">
                {isLoggedIn
                  ? `账号 ${authState.user?.uid.slice(0, 8)}… · 本机数据已归入账号`
                  : '登录后可把本机梦境归入账号'}
              </p>
            </div>
            {isLoggedIn ? (
              <div className="account-actions">
                <Button variant="secondary" size="sm" onClick={openPasswordSetup}>
                  设置密码
                </Button>
                <Button variant="secondary" size="sm" onClick={handleLogout}>
                  退出
                </Button>
              </div>
            ) : (
              <Button size="sm" onClick={() => setLoginOpen(true)}>
                登录
              </Button>
            )}
          </section>
        ) : null}

        {isLoggedIn ? (
          <section className="account-card backup-card">
            <div className="account-copy">
              <p className="account-title">云端备份</p>
              <p className="account-note">登录后自动同步，也可手动上传或恢复</p>
            </div>
            <div className="backup-actions">
              <Button variant="secondary" size="sm" onClick={openBackup}>
                上传
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setRestoreOpen(true)}>
                恢复
              </Button>
            </div>
          </section>
        ) : null}

        <nav className="menu" aria-label="我的菜单">
          <button type="button" className="menu-row" onClick={() => navigate('/archive')}>
            <span>梦境档案</span>
            <span className="menu-arrow" aria-hidden="true">
              ›
            </span>
          </button>
          <button type="button" className="menu-row" onClick={() => navigate('/square')}>
            <span>梦境广场</span>
            <span className="menu-arrow" aria-hidden="true">
              ›
            </span>
          </button>
          <button type="button" className="menu-row" onClick={() => setTourOpen(true)}>
            <span>使用指南</span>
            <span className="menu-arrow" aria-hidden="true">
              ›
            </span>
          </button>
          <button type="button" className="menu-row" onClick={() => navigate('/privacy')}>
            <span>隐私与数据</span>
            <span className="menu-arrow" aria-hidden="true">
              ›
            </span>
          </button>
          <button type="button" className="menu-row" onClick={() => setAboutOpen(true)}>
            <span>关于梦境档案馆</span>
            <span className="menu-arrow" aria-hidden="true">
              ›
            </span>
          </button>
        </nav>

        <p className="profile-foot">
          {isLoggedIn
            ? '当前数据已归入账号，并自动同步到云端。'
            : '游客数据只保存在本机。登录后可把本机梦境归入账号并自动同步到云端。'}
        </p>
      </Page>

      <TourModal open={tourOpen} mode="replay" onClose={() => setTourOpen(false)} />

      <Modal
        open={aboutOpen}
        title="关于梦境档案馆"
        confirmText="知道了"
        onConfirm={() => setAboutOpen(false)}
        closeOnMask={false}
      >
        <p>版本 0.1 · 本地优先原型</p>
        <p>梦境默认保存在本机；登录后会把本机数据归入账号并自动同步到云端。未接入 AI。</p>
      </Modal>

      <Modal open={loginOpen} title="登录" brand cancelText="关闭" onCancel={closeLogin}>
        <div className="auth-tabs" role="tablist" aria-label="登录方式">
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'code'}
            className={`auth-tab${authMode === 'code' ? ' is-active' : ''}`}
            onClick={() => setAuthMode('code')}
          >
            验证码登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'password'}
            className={`auth-tab${authMode === 'password' ? ' is-active' : ''}`}
            onClick={() => setAuthMode('password')}
          >
            密码登录
          </button>
        </div>

        <div className="auth-form">
          <label className="auth-field">
            <span>邮箱</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          {authMode === 'code' ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                block
                loading={sending}
                disabled={!email.trim() || sending || loginCountdown.seconds > 0}
                onClick={handleSendCode}
              >
                {loginCountdown.seconds > 0
                  ? `${loginCountdown.seconds}s 后重发`
                  : verification
                    ? '重新发送验证码'
                    : '发送验证码'}
              </Button>

              {verification ? (
                <>
                  <label className="auth-field">
                    <span>验证码</span>
                    <input
                      inputMode="numeric"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="6 位验证码"
                      autoComplete="one-time-code"
                    />
                  </label>
                  <Button
                    block
                    loading={loggingIn}
                    disabled={!code.trim() || loggingIn}
                    onClick={handleLogin}
                  >
                    登录
                  </Button>
                  <p className="auth-hint">验证码已发送到 {email}</p>
                </>
              ) : null}
            </>
          ) : (
            <>
              <label className="auth-field">
                <span>密码</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="请输入密码"
                  autoComplete="current-password"
                />
              </label>
              <Button
                block
                loading={loggingIn}
                disabled={!email.trim() || !password || loggingIn}
                onClick={handlePasswordLogin}
              >
                登录
              </Button>
            </>
          )}

          <p className="auth-hint">
            还没有账号？
            <button type="button" className="auth-link" onClick={openRegister}>
              注册新账号
            </button>
          </p>
        </div>
      </Modal>

      <Modal open={registerOpen} title="注册账号" brand cancelText="关闭" onCancel={closeRegister}>
        <div className="auth-form">
          <label className="auth-field">
            <span>你的名字</span>
            <input
              type="text"
              value={registerName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(event) => setRegisterName(event.target.value)}
              placeholder="登录后展示的名字，最多 12 个字符"
              autoComplete="nickname"
            />
          </label>
          <label className="auth-field">
            <span>邮箱</span>
            <input
              type="email"
              value={registerEmail}
              onChange={(event) => setRegisterEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>
          <label className="auth-field">
            <span>密码</span>
            <input
              type="password"
              value={registerPassword}
              onChange={(event) => setRegisterPassword(event.target.value)}
              placeholder="8-32 位，含字母和数字"
              autoComplete="new-password"
            />
          </label>
          <label className="auth-field">
            <span>确认密码</span>
            <input
              type="password"
              value={registerConfirm}
              onChange={(event) => setRegisterConfirm(event.target.value)}
              placeholder="再次输入密码"
              autoComplete="new-password"
            />
          </label>

          <Button
            variant="secondary"
            size="sm"
            block
            loading={registerBusy}
            disabled={
              !registerName.trim() ||
              !registerEmail.trim() ||
              !registerPassword ||
              !registerConfirm ||
              registerBusy ||
              registerCountdown.seconds > 0
            }
            onClick={handleRegisterSend}
          >
            {registerCountdown.seconds > 0
              ? `${registerCountdown.seconds}s 后重发`
              : registerSent
                ? '重新发送验证码'
                : '发送验证码'}
          </Button>
          <p className="auth-hint">
            如果该邮箱已注册，验证后会直接登录；可在「我的」里设置密码。
          </p>

          {registerSent ? (
            <>
              <label className="auth-field">
                <span>验证码</span>
                <input
                  inputMode="numeric"
                  value={registerCode}
                  onChange={(event) => setRegisterCode(event.target.value)}
                  placeholder="6 位验证码"
                  autoComplete="one-time-code"
                />
              </label>
              <Button
                block
                loading={registerBusy}
                disabled={!registerCode.trim() || registerBusy}
                onClick={handleRegisterComplete}
              >
                完成注册
              </Button>
              <p className="auth-hint">验证码已发送到 {registerEmail}</p>
            </>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={passwordOpen}
        title="设置密码"
        cancelText="关闭"
        onCancel={closePasswordSetup}
      >
        <div className="auth-form">
          <p className="auth-hint">
            给 {authState.user?.email || '当前账号'} 设置一个密码，之后可以用邮箱 + 密码登录。
          </p>
          <label className="auth-field">
            <span>新密码</span>
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="8-32 位，含字母和数字"
              autoComplete="new-password"
            />
          </label>
          <label className="auth-field">
            <span>确认新密码</span>
            <input
              type="password"
              value={newPasswordConfirm}
              onChange={(event) => setNewPasswordConfirm(event.target.value)}
              placeholder="再次输入新密码"
              autoComplete="new-password"
            />
          </label>

          <Button
            variant="secondary"
            size="sm"
            block
            loading={setupBusy}
            disabled={
              !newPassword ||
              !newPasswordConfirm ||
              setupBusy ||
              setupCountdown.seconds > 0
            }
            onClick={handleSetupSend}
          >
            {setupCountdown.seconds > 0
              ? `${setupCountdown.seconds}s 后重发`
              : setupSent
                ? '重新发送验证码'
                : '发送验证码'}
          </Button>

          {setupSent ? (
            <>
              <label className="auth-field">
                <span>验证码</span>
                <input
                  inputMode="numeric"
                  value={setupCode}
                  onChange={(event) => setSetupCode(event.target.value)}
                  placeholder="6 位验证码"
                  autoComplete="one-time-code"
                />
              </label>
              <Button
                block
                loading={setupBusy}
                disabled={!setupCode.trim() || setupBusy}
                onClick={handleSetupSave}
              >
                保存密码
              </Button>
            </>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={nameOpen}
        title="修改昵称"
        confirmText={nameBusy ? '保存中…' : '保存'}
        onConfirm={handleSaveName}
        onCancel={closeNameEdit}
        closeOnMask={false}
      >
        <div className="auth-form">
          <label className="auth-field">
            <span>昵称</span>
            <input
              type="text"
              value={nameDraft}
              maxLength={NAME_MAX_LENGTH}
              onChange={(event) => setNameDraft(event.target.value)}
              placeholder="最多 12 个字符"
              autoComplete="nickname"
            />
          </label>
          <p className="auth-hint">{nameHint}</p>
        </div>
      </Modal>

      <Modal
        open={backupOpen}
        title="上传本机数据"
        confirmText={backupBusy ? '上传中…' : '上传'}
        onConfirm={handleUpload}
        onCancel={() => {
          if (!backupBusy) setBackupOpen(false);
        }}
        closeOnMask={!backupBusy}
      >
        <p>
          将把本机 {localCounts?.dreams ?? 0} 条梦境、{localCounts?.themes ?? 0} 个主题、
          {localCounts?.readings ?? 0} 条抽牌解读、{localCounts?.alarms ?? 0} 条醒来计划上传到云端。
        </p>
        <p>按 id 覆盖，重复上传不会产生重复数据。</p>
      </Modal>

      <Modal
        open={restoreOpen}
        title="从云端恢复"
        confirmText={restoreBusy ? '恢复中…' : '覆盖本机'}
        onConfirm={handleRestore}
        onCancel={() => {
          if (!restoreBusy) setRestoreOpen(false);
        }}
        closeOnMask={!restoreBusy}
      >
        <p>云端数据会覆盖本机当前数据，恢复后本机未上传的修改会丢失。</p>
        <p>
          请确认 CloudBase 已创建 dreams / themes / alarms / readings 四个集合，并设置为「仅创建者可读写」。
        </p>
      </Modal>
    </>
  );
}
