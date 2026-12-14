import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import SiteHeader from '@/components/Layout/SiteHeader';
import './page.css';

type PageProps = {
  title?: string;
  showBack?: boolean;
  backTo?: string;
  nav?: ReactNode;
  aside?: ReactNode;
  width?: 'reading' | 'wide';
  showHeader?: boolean;
  className?: string;
  children: ReactNode;
};

export default function Page({
  title,
  showBack = false,
  backTo,
  nav,
  aside,
  width = 'reading',
  showHeader = true,
  className,
  children,
}: PageProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (backTo) {
      navigate(backTo);
      return;
    }
    navigate(-1);
  };

  const classes = ['page', `page--${width}`, aside ? 'page--split' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {showHeader ? <SiteHeader /> : null}

      <div className="page__inner">
        <header className="page__head">
          {showBack ? (
            <button className="page__back" type="button" aria-label="返回" onClick={handleBack}>
              <span aria-hidden="true">‹</span>
            </button>
          ) : null}
          {nav ?? (title ? <h1 className="page__title">{title}</h1> : null)}
        </header>

        <div className={aside ? 'page__body page__body--split' : 'page__body'}>
          <main className="page__main">{children}</main>
          {aside ? <aside className="page__aside">{aside}</aside> : null}
        </div>
      </div>
    </div>
  );
}
