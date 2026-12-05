export function initAsciiBackground(doc: Document): () => void {
  const panel = doc.querySelector<HTMLElement>('[data-ascii-panel]');
  const boost = panel?.querySelector<HTMLElement>('[data-ascii-boost]');
  if (!panel || !boost) return () => undefined;

  const finePointer = window.matchMedia('(pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const abort = new AbortController();
  let intersecting = true;
  let frame: number | null = null;
  let x = 0;
  let y = 0;
  let left = 0;
  let top = 0;

  const enabled = () => finePointer.matches && !reducedMotion.matches && !doc.hidden && intersecting;
  const cancel = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    boost.classList.remove('is-active');
  };
  const pauseIfNeeded = () => {
    if (!enabled()) cancel();
  };

  panel.addEventListener('pointerenter', () => {
    if (!enabled()) return;
    const bounds = panel.getBoundingClientRect();
    left = bounds.left;
    top = bounds.top - panel.scrollTop;
  }, { signal: abort.signal });

  panel.addEventListener('pointermove', event => {
    if (!enabled()) return;
    x = event.clientX - left;
    y = event.clientY - top;
    boost.classList.add('is-active');
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (!enabled()) {
        cancel();
        return;
      }
      boost.style.setProperty('--ascii-x', `${x}px`);
      boost.style.setProperty('--ascii-y', `${y}px`);
    });
  }, { signal: abort.signal });

  panel.addEventListener('pointerleave', cancel, { signal: abort.signal });
  doc.addEventListener('visibilitychange', pauseIfNeeded, { signal: abort.signal });
  finePointer.addEventListener('change', pauseIfNeeded, { signal: abort.signal });
  reducedMotion.addEventListener('change', pauseIfNeeded, { signal: abort.signal });

  const observer = new IntersectionObserver(entries => {
    intersecting = entries[0]?.isIntersecting ?? false;
    pauseIfNeeded();
  });
  observer.observe(panel);

  return () => {
    abort.abort();
    observer.disconnect();
    cancel();
  };
}
