import './boundary.css';

export default function RouteLoading() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      <span className="route-loading__halo" aria-hidden="true" />
      <img className="route-loading__mark" src="/brand/mark.png" alt="" aria-hidden="true" />
      <span>正在展开梦境…</span>
    </div>
  );
}
