import './splash.css';

/** 启动 / 首次进入时的全屏品牌页，居中展示圆形徽章 */
export default function Splash() {
  return (
    <div className="splash" role="status" aria-live="polite" aria-label="梦境日记">
      <span className="splash__halo" aria-hidden="true" />
      <img className="splash__mark" src="/brand/mark.png" alt="" aria-hidden="true" />
      <p className="splash__title">梦境日记</p>
      <p className="splash__note">把今晚的梦留下来</p>
    </div>
  );
}
