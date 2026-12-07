import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '@/components';
import Page from '@/components/Page/Page';
import './page.css';

export default function ProfilePage() {
  const navigate = useNavigate();
  const [aboutOpen, setAboutOpen] = useState(false);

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
          <span className="profile-badge">本地模式</span>
        </section>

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

        <p className="profile-foot">没有账号，没有上传。梦里的事，先留在这台设备上。</p>
      </Page>

      <Modal
        open={aboutOpen}
        title="关于梦境档案馆"
        confirmText="知道了"
        onConfirm={() => setAboutOpen(false)}
        closeOnMask={false}
      >
        <p>版本 0.1 · 本地原型</p>
        <p>所有梦境仅保存在本机，未接入账号、云同步与 AI。</p>
      </Modal>
    </>
  );
}
