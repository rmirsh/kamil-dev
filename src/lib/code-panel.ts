export type SyntaxRole = 'tag' | 'attr' | 'string' | 'comment' | 'bracket' | 'text';
export type Language = 'en' | 'ru';

export interface CodeToken {
  text: string;
  syntax?: SyntaxRole;
  lang?: Language;
  href?: string;
}

export interface CodeLine {
  id: string;
  tokens: CodeToken[];
  target?: string;
}

export interface CodePanelSnapshot {
  mode: 'page' | 'preview' | 'pinned';
  pinnedTarget: string | null;
  previewTarget: string | null;
  activeTarget: string | null;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character);
}

function renderToken(token: CodeToken): string {
  const text = escapeHtml(token.text);
  const linked = token.href
    ? `<a class="code-post-link" href="${escapeHtml(token.href)}">${text}</a>`
    : text;
  const classes = [token.syntax ? `syn-${token.syntax}` : '', token.lang ?? ''].filter(Boolean).join(' ');
  return classes ? `<span class="${classes}">${linked}</span>` : linked;
}

export function renderCodeLines(lines: CodeLine[]): string {
  return lines.map((line, index) => {
    const target = line.target ? ` data-target="${escapeHtml(line.target)}"` : '';
    return `<div class="code-line" data-code-line data-line-id="${escapeHtml(line.id)}"${target}>` +
      `<span class="line-num" aria-hidden="true">${index + 1}</span>` +
      `<span class="code-content">${line.tokens.map(renderToken).join('')}</span></div>`;
  }).join('');
}

export function createCodePanelStore() {
  let pinnedTarget: string | null = null;
  let previewTarget: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(listener => listener());

  return {
    getState(): CodePanelSnapshot {
      const activeTarget = previewTarget ?? pinnedTarget;
      return {
        mode: previewTarget ? 'preview' : pinnedTarget ? 'pinned' : 'page',
        pinnedTarget,
        previewTarget,
        activeTarget,
      };
    },
    preview(target: string) {
      if (previewTarget === target) return;
      previewTarget = target;
      emit();
    },
    clearPreview(target?: string) {
      if (target !== undefined && previewTarget !== target) return;
      if (previewTarget === null) return;
      previewTarget = null;
      emit();
    },
    togglePinned(target: string) {
      pinnedTarget = pinnedTarget === target ? null : target;
      previewTarget = null;
      emit();
    },
    clearPinned() {
      if (pinnedTarget === null) return;
      pinnedTarget = null;
      previewTarget = null;
      emit();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type CodePanelStore = ReturnType<typeof createCodePanelStore>;
