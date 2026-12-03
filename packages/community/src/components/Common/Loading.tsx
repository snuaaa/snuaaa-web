/**
 * Full-screen loading cover: a solar eclipse. Kept from the old site
 * (formerly `sass/common/_loading.scss`). The `.eclipse` styles live in
 * `index.html`, shared with the boot splash.
 *
 * Only for long waits: the router shows it as the pending screen after
 * `pendingMs` (1s), and `index.html` draws the same eclipse while the app
 * boots. Pages loading their own data use skeletons (`PageSkeletons`), so a
 * quick load doesn't flash a cover.
 */
function Loading() {
  return (
    <div
      role="status"
      aria-label="불러오는 중"
      className="eclipse animate-light-in motion-reduce:animate-none"
    >
      <div className="eclipse-sky" />
      <div className="eclipse-sun" />
    </div>
  );
}

export default Loading;
