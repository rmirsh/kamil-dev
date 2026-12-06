// @vitest-environment jsdom
// tests/unit/theme-transition.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createThemeTransitionController } from '../../src/scripts/theme-transition';

type Pending = { resolve: () => void; reject: (reason: unknown) => void; cancel: ReturnType<typeof vi.fn> };

function mockAnimations() {
  const pending: Pending[] = [];
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: () => undefined });
  vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => {
    let resolve!: () => void;
    let reject!: (reason: unknown) => void;
    const finished = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
    const cancel = vi.fn(() => reject(new DOMException('Cancelled', 'AbortError')));
    const animation = { finished, cancel } as unknown as Animation;
    pending.push({ resolve, reject, cancel });
    return animation;
  });
  return pending;
}

describe('theme transition controller', () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = 'dark';
    document.body.innerHTML = '<div class="ide-wrap"><button id="theme-btn">◐</button></div>';
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false } as MediaQueryList),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
    document.documentElement.removeAttribute('data-theme-transition');
    document.body.innerHTML = '';
  });

  it('runs 96 glyphs and cleans everything after all animations finish', async () => {
    const pending = mockAnimations();
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    const running = controller.run('light', applyTheme);
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelectorAll('.theme-transition-glyph')).toHaveLength(96);
    expect(document.querySelectorAll('.theme-transition-snapshot')).toHaveLength(1);
    expect(document.documentElement.dataset.themeTransition).toBe('ascii');
    pending.forEach(animation => animation.resolve());
    await running;
    expect(document.querySelector('.theme-transition-snapshot, .theme-transition-overlay')).toBeNull();
    expect(document.documentElement.hasAttribute('data-theme-transition')).toBe(false);
  });

  it('cancels synchronously and ignores duplicate runs', async () => {
    const pending = mockAnimations();
    const first = vi.fn();
    const second = vi.fn();
    const controller = createThemeTransitionController(document);
    const running = controller.run('light', first);
    await controller.run('dark', second);
    expect(second).not.toHaveBeenCalled();
    controller.cancel();
    expect(document.querySelector('.theme-transition-snapshot, .theme-transition-overlay')).toBeNull();
    expect(document.documentElement.hasAttribute('data-theme-transition')).toBe(false);
    await running;
    expect(first).toHaveBeenCalledOnce();
    expect(pending.some(animation => animation.cancel.mock.calls.length > 0)).toBe(true);
  });

  it('uses the instant path for reduced motion', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    await controller.run('light', applyTheme);
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelector('.theme-transition-overlay')).toBeNull();
  });

  it('uses the instant path when Web Animations is unavailable', async () => {
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    await controller.run('light', applyTheme);
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelector('.theme-transition-overlay')).toBeNull();
  });

  it('applies the theme once when setup fails before mutation', async () => {
    mockAnimations();
    vi.spyOn(HTMLElement.prototype, 'cloneNode').mockImplementation(() => { throw new Error('capture failed'); });
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    await expect(controller.run('light', applyTheme)).resolves.toBeUndefined();
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelector('.theme-transition-overlay')).toBeNull();
  });

  it('keeps the new theme and cleans up when animation setup fails after mutation', async () => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: () => undefined });
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => { throw new Error('animation failed'); });
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    await expect(controller.run('light', applyTheme)).resolves.toBeUndefined();
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelector('.theme-transition-snapshot, .theme-transition-overlay')).toBeNull();
    expect(document.documentElement.hasAttribute('data-theme-transition')).toBe(false);
  });
});
