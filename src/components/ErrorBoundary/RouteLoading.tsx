import './boundary.css';

export default function RouteLoading() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      <span className="route-loading__orb" aria-hidden="true" />
      <span>正在展开梦境…</span>
    </div>
  );
}
