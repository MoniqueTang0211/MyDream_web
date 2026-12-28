import { useState } from 'react';
import { Modal } from '@/components';
import Page from '@/components/Page/Page';
import { useToast } from '@/components/Toast/useToast';
import { copy } from '@/config/copy';
import { data as dataService } from '@/services';
import './page.css';

type Section = {
  title: string;
  text: string;
  action?: boolean;
};

const SECTIONS: Section[] = [
  {
    title: '保存了什么',
    text: '梦境标题与内容、当时的情绪、由本地知识库整理出的主题与意象、抽牌记录、梦境卡每周配额、醒来计划的就寝与起床时间、重复日，以及你设置的昵称与昵称修改记录。全部存放在浏览器本地存储中。',
  },
  {
    title: '没有做什么',
    text: '游客模式下没有网络请求，不上传梦境；登录后会自动同步到你自己的云端账号。不读取通讯录，不做用户画像，也不会把内容用于训练。',
  },
  {
    title: '关于梦境卡',
    text: '只有你点击「保存梦境卡」时，才会通过浏览器下载当次生成的图片。页面不会读取你设备上的照片或文件，也不会把这张图上传。',
  },
  {
    title: '关于日历',
    text: '只有你点击「导出日历」并确认后，才会生成 .ics 文件，由你导入手机或电脑的系统日历。网页不会主动推送提醒，也不会读取、修改或删除你已有的日历内容；提醒声音由系统日历设置决定。已导入的提醒需要你在系统日历中手动删除。',
  },
  {
    title: '关于 AI',
    text: '本版本的解读与梦境卡均由本地知识库与模板生成，未调用任何大模型，也不存在 AI 生成图片。未来若开放 AI，会在使用前单独说明并取得同意。',
  },
  {
    title: '梦境广场',
    text: '广场目前只展示虚构的示例内容，不开放发布、点赞与评论，也不会收集你输入的文字。',
  },
  {
    title: '删除数据',
    text: '你可以随时清除本机浏览器保存的全部梦境、抽牌记录、梦境卡配额、醒来计划与昵称。清除后无法恢复。已导入到系统日历的提醒不在此范围内，需要你在系统日历中手动删除。',
    action: true,
  },
];

export default function PrivacyPage() {
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleClear = () => {
    dataService.clearLocal();
    setConfirmOpen(false);
    toast.show('已清除本地数据', { type: 'success' });
  };

  return (
    <>
      <Page className="privacy-page" title={copy.privacy.title} showBack backTo="/" width="wide">
        <header className="privacy-head">
          <h2 className="privacy-title">你的梦，先属于你</h2>
          <p className="privacy-note">游客模式下所有内容只保存在这台设备的浏览器里；登录后会自动同步到你的云端账号。</p>
        </header>

        <div className="privacy-grid">
          {SECTIONS.map((section) => (
            <section className="privacy-section" key={section.title}>
              <h3 className="privacy-section__title">{section.title}</h3>
              <p className="privacy-section__copy">{section.text}</p>
              {section.action ? (
                <button
                  type="button"
                  className="secondary-button privacy-danger"
                  onClick={() => setConfirmOpen(true)}
                >
                  清除本地梦境数据
                </button>
              ) : null}
            </section>
          ))}
        </div>

        <p className="privacy-disclaimer">{copy.disclaimer}</p>
      </Page>

      <Modal
        open={confirmOpen}
        title="清除本地数据"
        confirmText="清除"
        onConfirm={handleClear}
        onCancel={() => setConfirmOpen(false)}
        closeOnMask={false}
      >
        <p>将删除本机保存的梦境、抽牌记录、梦境卡配额与醒来计划，删除后无法恢复。</p>
      </Modal>
    </>
  );
}
