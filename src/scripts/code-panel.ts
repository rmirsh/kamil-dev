import { createCodePanelStore } from '../lib/code-panel';
import type { LocalizedText, PanelDetail } from '../data/home-panel';

export function initCodePanel(doc: Document, details: Record<string, PanelDetail>): () => void {
  const panel = doc.querySelector<HTMLElement>('[data-code-panel]');
  const detail = panel?.querySelector<HTMLElement>('[data-code-detail]');
  if (!panel || !detail) return () => undefined;

  const store = createCodePanelStore();
  const abort = new AbortController();
  const sources = Array.from(doc.querySelectorAll<HTMLElement>('[data-code-target]'));
  const validTargets = new Set(
    Array.from(panel.querySelectorAll<HTMLElement>('[data-code-line][data-target]'))
      .map(line => line.dataset.target)
      .filter((target): target is string => Boolean(target)),
  );
  const localized = (value: LocalizedText) => value[doc.documentElement.dataset.lang === 'ru' ? 'ru' : 'en'];
  let hovered: string | null = null;
  let focused: string | null = null;

  const syncPreview = () => {
    const next = focused ?? hovered;
    if (next) store.preview(next);
    else store.clearPreview();
  };

  const render = () => {
    const state = store.getState();
    panel.querySelectorAll<HTMLElement>('[data-code-line]').forEach(line => {
      line.classList.toggle('is-active', line.dataset.target === state.activeTarget);
    });
    sources.forEach(source => {
      const pinned = source.dataset.codeTarget === state.pinnedTarget;
      source.classList.toggle('is-pinned', pinned);
      if (source.hasAttribute('data-code-toggle')) source.setAttribute('aria-pressed', String(pinned));
    });

    const current = state.activeTarget ? details[state.activeTarget] : undefined;
    detail.hidden = !current;
    const label = detail.querySelector<HTMLElement>('[data-detail-label]');
    const lines = detail.querySelector<HTMLElement>('[data-detail-lines]');
    if (!current || !label || !lines) return;

    label.textContent = localized(current.label);
    lines.replaceChildren(...current.lines.map(item => {
      const row = doc.createElement('span');
      row.className = 'code-detail-line';
      row.textContent = localized(item);
      return row;
    }));
  };

  for (const source of sources) {
    const target = source.dataset.codeTarget ?? '';
    if (!validTargets.has(target) || !details[target]) {
      if (import.meta.env.DEV) console.warn(`[code-panel] Ignoring unknown target: ${target}`);
      continue;
    }
    source.addEventListener('pointerenter', () => {
      hovered = target;
      syncPreview();
    }, { signal: abort.signal });
    source.addEventListener('pointerleave', () => {
      if (hovered === target) hovered = null;
      syncPreview();
    }, { signal: abort.signal });
    source.addEventListener('focusin', () => {
      focused = target;
      syncPreview();
    }, { signal: abort.signal });
    source.addEventListener('focusout', () => {
      if (focused === target) focused = null;
      syncPreview();
    }, { signal: abort.signal });
    if (source.hasAttribute('data-code-toggle')) {
      source.addEventListener('click', () => {
        hovered = null;
        focused = null;
        store.togglePinned(target);
      }, { signal: abort.signal });
    }
  }

  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && store.getState().pinnedTarget) store.clearPinned();
  }, { signal: abort.signal });

  const unsubscribe = store.subscribe(render);
  const observer = new MutationObserver(render);
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
  render();

  return () => {
    abort.abort();
    observer.disconnect();
    unsubscribe();
    detail.hidden = true;
    doc.querySelectorAll('.is-active, .is-pinned').forEach(element => {
      element.classList.remove('is-active', 'is-pinned');
    });
  };
}
