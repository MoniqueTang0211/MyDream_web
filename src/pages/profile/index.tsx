import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, useToast } from '@/components';
import Page from '@/components/Page/Page';
import {
  getAuthState,
  loginWithEmail,
  logout,
  sendEmailCode,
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
import './page.css';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { show } = useToast();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>(() => getAuthState());
  const [loginOpen, setLoginOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [verification, setVerification] = useState<VerificationInfo | null>(null);
  const [sending, setSending] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [localCounts, setLocalCounts] = useState<BackupSummary | null>(null);

  useEffect(() => subscribeAuth(setAuthState), []);

  function closeLogin() {
    setLoginOpen(false);
    setCode('');
    setVerification(null);
  }

  async function handleSendCode() {
    setSending(true);
    try {
      const info = await sendEmailCode(email);
      setVerification(info);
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

  return (
    <>
      <Page className="profile-page" title="我的" showBack backTo="/">
        <section className="profile-card">
          <div className="avatar" aria-hidden="true">
            梦
          </div>
          <div className="profile-copy">
            <p className="profile-name">梦境旅人</p>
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
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                退出
              </Button>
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
              <p className="account-note">手动上传或恢复，暂不自动同步</p>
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
            ? '当前数据已归入账号；多端同步将在后续版本开放。'
            : '游客数据只保存在本机。登录后可把本机梦境归入账号，为后续同步做准备。'}
        </p>
      </Page>

      <Modal
        open={aboutOpen}
        title="关于梦境档案馆"
        confirmText="知道了"
        onConfirm={() => setAboutOpen(false)}
        closeOnMask={false}
      >
        <p>版本 0.1 · 本地优先原型</p>
        <p>梦境默认保存在本机；登录后会把本机数据归入账号。云同步尚未开放，未接入 AI。</p>
      </Modal>

      <Modal open={loginOpen} title="邮箱登录" cancelText="关闭" onCancel={closeLogin}>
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
          <Button
            variant="secondary"
            size="sm"
            block
            loading={sending}
            disabled={!email.trim() || sending}
            onClick={handleSendCode}
          >
            {verification ? '重新发送验证码' : '发送验证码'}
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
          {localCounts?.readings ?? 0} 条抽牌解读、{localCounts?.alarms ?? 0} 个闹钟上传到云端。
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
