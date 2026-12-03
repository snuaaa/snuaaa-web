/**
 * Full-screen loading cover: a sun that a shadow passes over, like an
 * eclipse. Kept from the old site (formerly `sass/common/_loading.scss`).
 */
function Loading() {
  return (
    <div
      role="status"
      aria-label="불러오는 중"
      className="fixed inset-0 z-99 bg-white/80 pt-[100px]"
    >
      <div className="relative top-[30%] mx-auto size-[60px] overflow-hidden rounded-full bg-star-500 shadow-[0_0_50px_10px_var(--color-white)] before:absolute before:top-0 before:size-[60px] before:rounded-full before:content-[''] before:animate-eclipse motion-reduce:before:animate-none" />
    </div>
  );
}

export default Loading;
