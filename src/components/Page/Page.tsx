import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import './page.css';

type PageProps = {
  title?: string;
  showBack?: boolean;
  backTo?: string;
  nav?: ReactNode;
  aside?: ReactNode;
  width?: 'reading' | 'wide';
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

  const classes = ['page', `page--${width}`, className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <div className="page__inner">
        <header className="page__nav">
          {showBack ? (
            <button className="page__back" type="button" aria-label="返回" onClick={handleBack}>
              <span aria-hidden="true">‹</span>
            </button>
          ) : (
            <span className="page__nav-space" />
          )}
          {nav ?? <h1 className="page__title">{title}</h1>}
          <span className="page__nav-space" />
        </header>

        <div className={aside ? 'page__body page__body--split' : 'page__body'}>
          <main className="page__main">{children}</main>
          {aside ? <aside className="page__aside">{aside}</aside> : null}
        </div>
      </div>
    </div>
  );
}
