// src/scripts/settings.ts
import { createThemeTransitionController, type Theme } from './theme-transition';

function readSetting(key: 'lang' | 'theme'): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSetting(key: 'lang' | 'theme', value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Settings remain valid for the current page when storage is unavailable.
  }
}

export function initSettings(doc: Document): () => void {
  const root = doc.documentElement;
  const langButton = doc.getElementById('lang-btn');
  const themeButton = doc.getElementById('theme-btn');
  const abort = new AbortController();
  const transitions = createThemeTransitionController(doc);
  let themePending = false;
  const savedLang = readSetting('lang');
  const savedTheme = readSetting('theme');

  if (savedLang === 'en' || savedLang === 'ru') root.dataset.lang = savedLang;
  if (savedTheme === 'dark' || savedTheme === 'light') root.dataset.theme = savedTheme;

  const sync = () => {
    const lang = root.dataset.lang === 'ru' ? 'ru' : 'en';
    const theme = root.dataset.theme === 'light' ? 'light' : 'dark';
    root.lang = lang;
    const title = doc.querySelector<HTMLElement>('title[data-en][data-ru]');
    const description = doc.querySelector<HTMLMetaElement>('meta[name="description"][data-en][data-ru]');
    if (title) doc.title = title.dataset[lang] ?? doc.title;
    if (description) description.content = description.dataset[lang] ?? description.content;
    if (langButton) {
      langButton.textContent = lang === 'en' ? 'ru' : 'en';
      langButton.setAttribute('aria-pressed', String(lang === 'ru'));
      langButton.setAttribute('aria-label', lang === 'en' ? 'Switch to Russian' : 'Переключиться на английский язык');
    }
    if (themeButton) {
      themeButton.textContent = theme === 'dark' ? '◑' : '◐';
      themeButton.setAttribute('aria-pressed', String(theme === 'light'));
      themeButton.setAttribute('aria-label', lang === 'en'
        ? `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`
        : `Переключиться на ${theme === 'dark' ? 'светлую' : 'тёмную'} тему`);
    }
  };

  const applyTheme = (next: Theme) => {
    root.dataset.theme = next;
    writeSetting('theme', next);
    sync();
  };

  langButton?.addEventListener('click', () => {
    const next = root.dataset.lang === 'ru' ? 'en' : 'ru';
    root.dataset.lang = next;
    writeSetting('lang', next);
    sync();
  }, { signal: abort.signal });

  themeButton?.addEventListener('click', () => {
    if (themePending) return;
    themePending = true;
    themeButton.setAttribute('aria-disabled', 'true');
    const next: Theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    void transitions.run(next, () => applyTheme(next)).finally(() => {
      themePending = false;
      if (themeButton.isConnected) themeButton.removeAttribute('aria-disabled');
    });
  }, { signal: abort.signal });

  sync();
  return () => {
    abort.abort();
    transitions.cancel();
    themePending = false;
    themeButton?.removeAttribute('aria-disabled');
  };
}
