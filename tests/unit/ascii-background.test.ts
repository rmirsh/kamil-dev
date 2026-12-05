// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initAsciiBackground } from '../../src/scripts/ascii-background';

const media = { fine: true, reduced: false };
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let intersectionCallback: IntersectionObserverCallback;
let panel: HTMLElement;
let boost: HTMLElement;

function flushFrame() {
  const callback = frames.values().next().value;
  frames.clear();
  callback?.(0);
}

beforeEach(() => {
  media.fine = true;
  media.reduced = false;
  frames = new Map();
  nextFrame = 1;
  document.body.innerHTML = '<div data-ascii-panel><div data-ascii-boost></div></div>';
  panel = document.querySelector<HTMLElement>('[data-ascii-panel]')!;
  boost = document.querySelector<HTMLElement>('[data-ascii-boost]')!;
  panel.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) });

  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    get matches() { return query === '(pointer: fine)' ? media.fine : media.reduced; },
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }) as MediaQueryList));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { intersectionCallback = callback; }
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
    root = null;
    rootMargin = '';
    thresholds = [];
    takeRecords = () => [];
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('ASCII background', () => {
  it('expands both static and interactive layers to cover the panel', () => {
    panel.innerHTML = '<div class="ascii-layer ascii-base">/\n</div><div class="ascii-layer ascii-boost" data-ascii-boost>/\n</div>';
    boost = panel.querySelector<HTMLElement>('[data-ascii-boost]')!;
    Object.defineProperty(panel, 'clientWidth', { value: 1500 });
    Object.defineProperty(panel, 'scrollHeight', { value: 1000 });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 700, height: 16, left: 0, top: 0, right: 700, bottom: 16, x: 0, y: 0, toJSON: () => ({}),
    });

    const cleanup = initAsciiBackground(document);
    const base = panel.querySelector('.ascii-base')!;
    for (const layer of [base, boost]) {
      const lines = layer.textContent!.split('\n');
      expect(lines[0].length).toBeGreaterThanOrEqual(Math.ceil(1500 / 7));
      expect(lines.length - 1).toBeGreaterThanOrEqual(Math.ceil(1000 / 16));
    }
    cleanup();
  });

  it('does not activate for reduced motion', () => {
    media.reduced = true;
    const cleanup = initAsciiBackground(document);
    panel.dispatchEvent(new MouseEvent('pointerenter'));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 50 }));
    expect(boost.classList.contains('is-active')).toBe(false);
    expect(frames.size).toBe(0);
    cleanup();
  });

  it('does not activate for a coarse pointer', () => {
    media.fine = false;
    const cleanup = initAsciiBackground(document);
    panel.dispatchEvent(new MouseEvent('pointerenter'));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 50 }));
    expect(boost.classList.contains('is-active')).toBe(false);
    expect(frames.size).toBe(0);
    cleanup();
  });

  it('coalesces pointer updates into one animation frame and cleans up', () => {
    const cleanup = initAsciiBackground(document);
    panel.dispatchEvent(new MouseEvent('pointerenter'));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 50 }));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, clientY: 70 }));
    expect(frames.size).toBe(1);
    flushFrame();
    expect(boost.style.getPropertyValue('--ascii-x')).toBe('60px');
    expect(boost.style.getPropertyValue('--ascii-y')).toBe('70px');
    cleanup();
    expect(frames.size).toBe(0);
    expect(boost.classList.contains('is-active')).toBe(false);
  });

  it('cancels pending work when the document becomes hidden', () => {
    const cleanup = initAsciiBackground(document);
    panel.dispatchEvent(new MouseEvent('pointerenter'));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 50 }));
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames.size).toBe(0);
    expect(boost.classList.contains('is-active')).toBe(false);
    cleanup();
  });

  it('cancels pending work when the panel leaves the viewport', () => {
    const cleanup = initAsciiBackground(document);
    panel.dispatchEvent(new MouseEvent('pointerenter'));
    panel.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 50 }));
    intersectionCallback([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
    expect(frames.size).toBe(0);
    expect(boost.classList.contains('is-active')).toBe(false);
    cleanup();
  });
});
