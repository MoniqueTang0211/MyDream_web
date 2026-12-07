import './boundary.css';

type ErrorScreenProps = {
  title?: string;
  description?: string;
  detail?: string;
};

export default function ErrorScreen({
  title = '这一刻出了点小问题',
  description = '页面没能正常显示。你的梦境仍安全保存在本机，刷新后可以继续。',
  detail,
}: ErrorScreenProps) {
  return (
    <div className="error-screen" role="alert">
      <div className="error-screen__card">
        <span className="error-screen__moon" aria-hidden="true" />
        <h1 className="error-screen__title">{title}</h1>
        <p className="error-screen__desc">{description}</p>
        {detail ? <p className="error-screen__detail">{detail}</p> : null}
        <div className="error-screen__actions">
          <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
            重新加载
          </button>
          <a className="btn btn--secondary" href="/">
            返回首页
          </a>
        </div>
      </div>
    </div>
  );
}
