/**
 * The artwork under the canvas is the default. Load the renderer after the
 * page load event, when the scene is visible and motion is enabled.
 */
export function mountScene(container: HTMLElement): () => void {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let loaded = document.readyState === 'complete';
  let visible = false;
  let disposed = false;
  let pending = false;
  let failed = false;
  let unmount: (() => void) | undefined;

  container.dataset.webgl = 'fallback';

  function update() {
    if (disposed || !loaded || !visible || motion.matches || document.hidden ||
        pending || unmount || failed) return;

    pending = true;
    void import('./nightscape').then(({ mountNightscape }) => {
      if (disposed || !visible || motion.matches || document.hidden) return;
      unmount = mountNightscape(container);
      failed = !unmount;
    }).catch(() => {
      // Avoid repeated attempts when WebGL is restricted or the chunk is unavailable.
      failed = true;
    }).finally(() => {
      pending = false;
    });
  }

  function onLoad() {
    loaded = true;
    update();
  }

  function onMotionChange() {
    if (motion.matches) {
      unmount?.();
      unmount = undefined;
    }
    update();
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    update();
  });
  observer.observe(container);
  window.addEventListener('load', onLoad, { once: true });
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', onMotionChange);

  return () => {
    disposed = true;
    observer.disconnect();
    window.removeEventListener('load', onLoad);
    document.removeEventListener('visibilitychange', update);
    motion.removeEventListener('change', onMotionChange);
    unmount?.();
  };
}
