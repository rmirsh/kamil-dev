import { describe, expect, it, vi } from 'vitest';
import { createCodePanelStore, renderCodeLines } from '../../src/lib/code-panel';

describe('renderCodeLines', () => {
  it('preserves line and token order and renders stable targets', () => {
    const html = renderCodeLines([
      { id: 'one', target: 'alpha', tokens: [{ text: '<', syntax: 'bracket' }, { text: 'section', syntax: 'tag' }] },
      { id: 'two', tokens: [{ text: 'plain text' }] },
    ]);
    expect(html.indexOf('data-line-id="one"')).toBeLessThan(html.indexOf('data-line-id="two"'));
    expect(html).toContain('data-target="alpha"');
    expect(html.indexOf('&lt;')).toBeLessThan(html.indexOf('section'));
    expect(html).toContain('<span class="line-num" aria-hidden="true">2</span>');
  });

  it('escapes dynamic text, localized text and link attributes', () => {
    const html = renderCodeLines([{
      id: 'unsafe',
      tokens: [{ text: '<img src=x onerror=alert(1)>', syntax: 'text', href: '/blog/a" onclick="alert(1)' }],
    }]);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('onclick="alert(1)"');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&quot;');
  });
});

describe('code panel state', () => {
  it('moves page to preview and back', () => {
    const store = createCodePanelStore();
    store.preview('tech-openai');
    expect(store.getState()).toMatchObject({ mode: 'preview', activeTarget: 'tech-openai' });
    store.clearPreview('tech-openai');
    expect(store.getState()).toMatchObject({ mode: 'page', activeTarget: null });
  });

  it('pins, temporarily previews another target and restores the pin', () => {
    const store = createCodePanelStore();
    store.togglePinned('tech-openai');
    store.preview('tech-python');
    expect(store.getState()).toMatchObject({ mode: 'preview', pinnedTarget: 'tech-openai', activeTarget: 'tech-python' });
    store.clearPreview('tech-python');
    expect(store.getState()).toMatchObject({ mode: 'pinned', activeTarget: 'tech-openai' });
  });

  it('unpins by repeated selection and exposes a clear command for Escape', () => {
    const store = createCodePanelStore();
    store.togglePinned('tech-openai');
    store.togglePinned('tech-openai');
    expect(store.getState().mode).toBe('page');
    store.togglePinned('tech-python');
    store.clearPinned();
    expect(store.getState().activeTarget).toBeNull();
  });

  it('notifies subscribers without depending on translated labels', () => {
    const listener = vi.fn();
    const store = createCodePanelStore();
    const unsubscribe = store.subscribe(listener);
    store.togglePinned('tech-openai');
    unsubscribe();
    store.togglePinned('tech-python');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().pinnedTarget).toBe('tech-python');
  });
});
