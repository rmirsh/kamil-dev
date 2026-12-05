// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { initCodePanel } from '../../src/scripts/code-panel';

const details = {
  alpha: { label: { en: 'Alpha', ru: 'Альфа' }, lines: [{ en: 'Alpha detail', ru: 'Описание альфы' }] },
  beta: { label: { en: 'Beta', ru: 'Бета' }, lines: [{ en: 'Beta detail', ru: 'Описание беты' }] },
};

function fixture() {
  document.documentElement.lang = 'en';
  document.documentElement.dataset.lang = 'en';
  document.body.innerHTML = `
    <div data-code-panel><div data-code-line data-target="alpha"></div><div data-code-line data-target="beta"></div>
      <div data-code-detail hidden><span data-detail-label></span><div data-detail-lines></div></div></div>
    <button data-code-target="alpha" data-code-toggle aria-pressed="false">Alpha</button>
    <button data-code-target="beta" data-code-toggle aria-pressed="false">Beta</button>`;
  return {
    alpha: document.querySelector<HTMLButtonElement>('[data-code-target="alpha"]')!,
    beta: document.querySelector<HTMLButtonElement>('[data-code-target="beta"]')!,
    detail: document.querySelector<HTMLElement>('[data-code-detail]')!,
  };
}

describe('code panel DOM adapter', () => {
  it('supports focus, preview, pin restoration and repeat click', () => {
    const { alpha, beta, detail } = fixture();
    const cleanup = initCodePanel(document, details);
    alpha.dispatchEvent(new FocusEvent('focusin'));
    expect(detail.hidden).toBe(false);
    expect(detail.textContent).toContain('Alpha detail');
    alpha.dispatchEvent(new FocusEvent('focusout'));
    expect(detail.hidden).toBe(true);
    alpha.click();
    expect(alpha.getAttribute('aria-pressed')).toBe('true');
    beta.dispatchEvent(new MouseEvent('pointerenter'));
    expect(detail.textContent).toContain('Beta detail');
    beta.dispatchEvent(new MouseEvent('pointerleave'));
    expect(detail.textContent).toContain('Alpha detail');
    alpha.click();
    expect(alpha.getAttribute('aria-pressed')).toBe('false');
    cleanup();
  });

  it('clears only pinning on Escape and updates detail language without resetting state', async () => {
    const { alpha, detail } = fixture();
    const cleanup = initCodePanel(document, details);
    alpha.click();
    document.documentElement.dataset.lang = 'ru';
    document.documentElement.lang = 'ru';
    await Promise.resolve();
    expect(detail.textContent).toContain('Описание альфы');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(alpha.getAttribute('aria-pressed')).toBe('false');
    expect(detail.hidden).toBe(true);
    cleanup();
  });

  it('ignores an orphaned target and stops reactions after cleanup', () => {
    const { alpha, detail } = fixture();
    const orphan = document.createElement('button');
    orphan.dataset.codeTarget = 'missing';
    document.body.append(orphan);
    const cleanup = initCodePanel(document, details);
    expect(() => orphan.dispatchEvent(new MouseEvent('pointerenter'))).not.toThrow();
    cleanup();
    alpha.click();
    expect(alpha.getAttribute('aria-pressed')).toBe('false');
    expect(detail.hidden).toBe(true);
  });
});
