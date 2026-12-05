const ASCII_CHARS = ['/', '-', '*', '+', '=', '\\'];

export function createAsciiPattern(columns: number, rows: number): string {
  let pattern = '';
  for (let row = 0; row < rows; row++) {
    let line = '';
    for (let column = 0; column < columns; column++) {
      line += ASCII_CHARS[(row * 3 + column * 2) % ASCII_CHARS.length];
    }
    pattern += line + '\n';
  }
  return pattern;
}

export function initAsciiBackground(doc: Document): () => void {
  const panel = doc.querySelector<HTMLElement>('[data-ascii-panel]');
  const boost = panel?.querySelector<HTMLElement>('[data-ascii-boost]');
  if (!panel || !boost) return () => undefined;

  const abort = new AbortController();
  const layers = Array.from(new Set([
    ...panel.querySelectorAll<HTMLElement>('.ascii-layer'),
    boost,
  ]));
  let patternColumns = boost.textContent?.split('\n')[0].length ?? 0;
  let patternRows = Math.max(0, (boost.textContent?.split('\n').length ?? 1) - 1);
  const resize = () => {
    const style = window.getComputedStyle(boost);
    const fontSize = parseFloat(style.fontSize) || 11;
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.5;
    const probe = doc.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;';
    probe.textContent = '0'.repeat(100);
    boost.appendChild(probe);
    const characterWidth = probe.getBoundingClientRect().width / 100 || fontSize * 0.6;
    probe.remove();

    const columns = Math.max(200, Math.ceil(panel.clientWidth / characterWidth));
    const rows = Math.max(1000, Math.ceil(panel.scrollHeight / lineHeight));
    if (columns === patternColumns && rows === patternRows) return;
    const pattern = createAsciiPattern(columns, rows);
    layers.forEach(layer => { layer.textContent = pattern; });
    patternColumns = columns;
    patternRows = rows;
  };

  resize();
  window.addEventListener('resize', resize, { signal: abort.signal });
  void doc.fonts?.ready.then(() => {
    if (!abort.signal.aborted) resize();
  });

  const finePointer = window.matchMedia('(pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
