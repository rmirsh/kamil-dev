// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initSettings } from '../../src/scripts/settings';

describe('settings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.lang = 'en';
    document.documentElement.dataset.theme = 'dark';
    document.body.innerHTML = '<button id="lang-btn"></button><button id="theme-btn"></button><title data-en="Home" data-ru="Главная">Home</title><meta name="description" data-en="English" data-ru="Русский">';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updates localized names, pressed states, title and description', () => {
    const cleanup = initSettings(document);
    const lang = document.getElementById('lang-btn')!;
    const theme = document.getElementById('theme-btn')!;
    expect(lang.getAttribute('aria-pressed')).toBe('false');
    expect(lang.getAttribute('aria-label')).toBe('Switch to Russian');
    lang.click();
    expect(document.title).toBe('Главная');
    expect(lang.getAttribute('aria-pressed')).toBe('true');
    expect(lang.getAttribute('aria-label')).toContain('английский');
    theme.click();
    expect(theme.getAttribute('aria-pressed')).toBe('true');
    expect(theme.getAttribute('aria-label')).toContain('тёмную');
    cleanup();
  });

  it('keeps controls working when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(() => initSettings(document)).not.toThrow();
    expect(() => document.getElementById('theme-btn')!.click()).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

it('blocks repeated toggles while pending and cleans up on dispose', async () => {
  document.body.insertAdjacentHTML('beforeend', '<div class="ide-wrap"></div>');
  const pending: Array<() => void> = [];
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: () => undefined });
  vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => {
    let resolve!: () => void;
    const finished = new Promise<void>(res => { resolve = res; });
    pending.push(resolve);
    return { finished, cancel: vi.fn() } as unknown as Animation;
  });

  const cleanup = initSettings(document);
  const button = document.getElementById('theme-btn')!;
  button.click();
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(button.getAttribute('aria-disabled')).toBe('true');
  button.click();
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(document.querySelectorAll('.theme-transition-overlay')).toHaveLength(1);

  cleanup();
  expect(document.querySelector('.theme-transition-overlay, .theme-transition-snapshot')).toBeNull();
  expect(button.hasAttribute('aria-disabled')).toBe(false);
  pending.forEach(resolve => resolve());
  delete (HTMLElement.prototype as { animate?: unknown }).animate;
});
});
