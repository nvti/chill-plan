/** Shown at once after a click, while the page's data loads. */
export default function Loading() {
  return (
    <div className="skeleton" role="status" aria-label="Đang tải">
      <div className="skeleton-head" />
      <div className="skeleton-row" />
      <div className="skeleton-body" />
    </div>
  );
}
