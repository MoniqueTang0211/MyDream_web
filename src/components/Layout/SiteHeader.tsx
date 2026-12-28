import { useLocation, useNavigate } from 'react-router-dom';
import Button from '@/components/Button/Button';
import { copy } from '@/config/copy';
import './site-header.css';

const NAV_ITEMS = [
  { id: 'home', label: '首页', to: '/' },
  { id: 'archive', label: '梦境档案', to: '/archive' },
  { id: 'square', label: '梦境广场', to: '/square' },
  { id: 'tarot', label: copy.home.tabTarot, to: '/tarot' },
] as const;

type NavId = (typeof NAV_ITEMS)[number]['id'];

/** 根据当前路径推断导航高亮项，页面无需各自传参 */
function resolveActive(pathname: string): NavId | null {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/archive')) return 'archive';
  if (pathname.startsWith('/square')) return 'square';
  if (pathname.startsWith('/tarot')) return 'tarot';
  return null;
}

/** 全站顶部导航：手机两行（品牌/头像 + 可横滑导航），电脑单行居中导航 */
export default function SiteHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = resolveActive(pathname);

  return (
    <div className="site-header-wrap">
      <header className="site-header">
        <button type="button" className="site-brand" onClick={() => navigate('/')} aria-label="梦境日记">
          <img className="site-brand__logo" src="/brand/logo.png" alt="梦境日记" />
        </button>

        <nav className="site-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`site-nav__item${active === item.id ? ' is-active' : ''}`}
              aria-current={active === item.id ? 'page' : undefined}
              onClick={() => navigate(item.to)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="site-actions">
          <Button size="sm" className="site-record" onClick={() => navigate('/dream-record')}>
            <span className="site-record__icon" aria-hidden="true">
              ✦
            </span>
            记录梦境
          </Button>
          <button
            type="button"
            className="site-avatar"
            onClick={() => navigate('/profile')}
            aria-label="我的"
          >
            <img className="site-avatar__img" src="/brand/mark.png" alt="" />
          </button>
        </div>
      </header>
    </div>
  );
}
