// @vitest-environment jsdom
// tests/unit/theme-transition-scene.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureThemeScene, prepareThemeScene } from '../../src/scripts/theme-transition-scene';

function mockRects() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const hidden = this.hasAttribute('hidden') || this.closest('[hidden]');
    return {
      x: 10, y: 10, width: hidden ? 0 : 200, height: hidden ? 0 : 30,
      top: 10, left: 10, right: hidden ? 10 : 210, bottom: hidden ? 10 : 40,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

describe('theme transition scene', () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = 'dark';
    document.body.innerHTML = `<div class="ide-wrap">
      <div class="code-panel" data-code-panel>
        ${Array.from({ length: 10 }, (_, index) => `<div data-code-line><span class="code-content">line ${index}</span></div>`).join('')}
      </div>
      <div class="content-panel" data-ascii-panel>
        <div class="display-text">home</div>
        ${Array.from({ length: 5 }, (_, index) => `<div class="section-label">label ${index}</div>`).join('')}
        <div class="section-label" hidden>hidden label</div>
      </div>
      <button id="theme-btn" data-code-target="theme">◐</button>
    </div>`;
    mockRects();
  });

  afterEach(() => vi.restoreAllMocks());

  it('caps visible sources at 8 code lines and 4 content elements', () => {
    const scene = captureThemeScene(document)!;
    expect(scene.sources).toHaveLength(12);
    expect(scene.sourceBoxes).toHaveLength(12);
    expect(scene.panelBoxes).toHaveLength(2);
    expect(scene.sources.some(element => element.hasAttribute('hidden'))).toBe(false);
    expect(scene.glyphs).toHaveLength(96);
  });

  it('creates a sanitized old-theme snapshot and exactly 96 glyph nodes', () => {
    document.documentElement.style.setProperty('--bg-0', 'rgb(1, 2, 3)');
    const panel = document.querySelector<HTMLElement>('[data-code-panel]')!;
    panel.scrollTop = 40;
    const scene = captureThemeScene(document)!;
    const prepared = prepareThemeScene(scene, document);

    expect(prepared.snapshot.classList.contains('theme-transition-snapshot')).toBe(true);
    expect(prepared.snapshot.dataset.theme).toBe('dark');
    expect(prepared.snapshot.getAttribute('aria-hidden')).toBe('true');
    expect(prepared.snapshot.hasAttribute('inert')).toBe(true);
    expect(prepared.snapshot.style.getPropertyValue('--bg-0')).toBe('rgb(1, 2, 3)');
    expect(prepared.snapshot.querySelector('[id]')).toBeNull();
    expect(prepared.snapshot.querySelector('[data-code-target], [data-code-line]')).toBeNull();
    expect(prepared.snapshot.querySelectorAll('button:not([tabindex="-1"])')).toHaveLength(0);
    expect(prepared.snapshotSources).toHaveLength(12);
    expect(prepared.snapshot.querySelector<HTMLElement>('.code-panel')!.scrollTop).toBe(40);
    expect(prepared.overlay.querySelectorAll('.theme-transition-glyph')).toHaveLength(96);
    expect(prepared.overlay.getAttribute('aria-hidden')).toBe('true');
  });

  it('returns null without the IDE shell', () => {
    document.body.innerHTML = '';
    expect(captureThemeScene(document)).toBeNull();
  });
});
