// src/scripts/theme-transition-scene.ts
import { buildGlyphSpecs, type Box, type GlyphSpec } from './theme-transition-glyphs';

type Theme = 'dark' | 'light';

interface ScrollRecord {
  path: number[];
  top: number;
  left: number;
}

export interface CapturedScene {
  shell: HTMLElement;
  shellBox: Box;
  oldTheme: Theme;
  sources: HTMLElement[];
  sourcePaths: number[][];
  sourceBoxes: Box[];
  panelBoxes: Box[];
  glyphs: GlyphSpec[];
  scrolls: ScrollRecord[];
}

export interface PreparedScene extends CapturedScene {
  snapshot: HTMLElement;
  snapshotSources: HTMLElement[];
  overlay: HTMLDivElement;
}

const CODE_SOURCES = '[data-code-line] .code-content';
const CONTENT_SOURCES = '.display-text, .about-role, .section-label, .writing-title, .case-title, .post-title';
const COLOR_PROPERTIES = [
  '--bg-0', '--bg-1', '--bg-2', '--bg-3', '--bg-active',
  '--fg-0', '--fg-1', '--fg-2', '--fg-3',
  '--border-1', '--border-2', '--border-active',
  '--syn-tag', '--syn-attr', '--syn-string', '--syn-comment', '--syn-bracket', '--syn-text',
  '--error', '--warn',
];
const GLYPH_COLORS = ['--syn-attr', '--syn-tag', '--syn-string', '--syn-comment'];

function toBox(element: Element): Box {
  const rect = element.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

function isVisible(element: HTMLElement, doc: Document): boolean {
  if (element.closest('[hidden]')) return false;
  const style = doc.defaultView?.getComputedStyle(element);
  if (style?.display === 'none' || style?.visibility === 'hidden') return false;
  const rect = element.getBoundingClientRect();
  const width = doc.defaultView?.innerWidth ?? doc.documentElement.clientWidth;
  const height = doc.defaultView?.innerHeight ?? doc.documentElement.clientHeight;
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 && rect.left < width && rect.top < height;
}

function nodePath(root: HTMLElement, target: HTMLElement): number[] {
  const path: number[] = [];
  let current = target;
  while (current !== root) {
    const parent = current.parentElement;
    if (!parent) throw new Error('Fragment source is outside the IDE shell');
    path.unshift(Array.prototype.indexOf.call(parent.children, current));
    current = parent;
  }
  return path;
}

function resolvePath(root: HTMLElement, path: number[]): HTMLElement {
  let current = root;
  for (const index of path) {
    const child = current.children.item(index);
    if (!(child instanceof HTMLElement)) throw new Error('Snapshot source path is invalid');
    current = child;
  }
  return current;
}

export function captureThemeScene(doc: Document, random: () => number = Math.random): CapturedScene | null {
  const shell = doc.querySelector<HTMLElement>('.ide-wrap');
  if (!shell) return null;
  const code = Array.from(shell.querySelectorAll<HTMLElement>(CODE_SOURCES))
    .filter(element => isVisible(element, doc)).slice(0, 8);
  const content = Array.from(shell.querySelectorAll<HTMLElement>(CONTENT_SOURCES))
    .filter(element => isVisible(element, doc)).slice(0, 4);
  const sources = [...code, ...content];
  const panels = [shell.querySelector<HTMLElement>('[data-code-panel]'), shell.querySelector<HTMLElement>('[data-ascii-panel]')]
    .filter((element): element is HTMLElement => Boolean(element) && isVisible(element!, doc));
  const all = [shell, ...Array.from(shell.querySelectorAll<HTMLElement>('*'))];
  const scrolls = all.filter(element => element.scrollTop !== 0 || element.scrollLeft !== 0).map(element => ({
    path: nodePath(shell, element), top: element.scrollTop, left: element.scrollLeft,
  }));
  const viewport = {
    width: doc.defaultView?.innerWidth ?? doc.documentElement.clientWidth,
    height: doc.defaultView?.innerHeight ?? doc.documentElement.clientHeight,
  };
  return {
    shell,
    shellBox: toBox(shell),
    oldTheme: doc.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
    sources,
    sourcePaths: sources.map(source => nodePath(shell, source)),
    sourceBoxes: sources.map(toBox),
    panelBoxes: panels.map(toBox),
    glyphs: buildGlyphSpecs(sources.map(toBox), panels.map(toBox), viewport, random),
    scrolls,
  };
}

export function prepareThemeScene(scene: CapturedScene, doc: Document): PreparedScene {
  const snapshot = scene.shell.cloneNode(true) as HTMLElement;
  scene.scrolls.forEach(record => {
    const target = resolvePath(snapshot, record.path);
    target.scrollTop = record.top;
    target.scrollLeft = record.left;
  });
  const snapshotSources = scene.sourcePaths.map(path => resolvePath(snapshot, path));
  const computed = doc.defaultView?.getComputedStyle(doc.documentElement);
  COLOR_PROPERTIES.forEach(property => {
    if (computed) snapshot.style.setProperty(property, computed.getPropertyValue(property).trim());
  });
  snapshot.style.left = `${scene.shellBox.x}px`;
  snapshot.style.top = `${scene.shellBox.y}px`;
  snapshot.style.width = `${scene.shellBox.width}px`;
  snapshot.style.height = `${scene.shellBox.height}px`;
  snapshot.style.margin = '0';
  snapshot.classList.add('theme-transition-snapshot');
  snapshot.setAttribute('aria-hidden', 'true');
  snapshot.setAttribute('inert', '');

  [snapshot, ...Array.from(snapshot.querySelectorAll<HTMLElement>('*'))].forEach(element => {
    element.removeAttribute('id');
    Array.from(element.attributes).forEach(attribute => {
      if (attribute.name.startsWith('data-')) element.removeAttribute(attribute.name);
    });
    if (element.matches('a, button, input, select, textarea, [tabindex]')) element.setAttribute('tabindex', '-1');
    if (element.matches('button, input, select, textarea')) (element as HTMLButtonElement).disabled = true;
  });
  snapshot.dataset.theme = scene.oldTheme;

  const overlay = doc.createElement('div');
  overlay.className = 'theme-transition-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  scene.glyphs.forEach(spec => {
    const glyph = doc.createElement('span');
    glyph.className = 'theme-transition-glyph';
    glyph.dataset.kind = spec.kind;
    glyph.textContent = spec.char;
    glyph.style.left = `${spec.x}px`;
    glyph.style.top = `${spec.y}px`;
    glyph.style.fontSize = `${spec.size}px`;
    glyph.style.color = `var(${GLYPH_COLORS[spec.colorIndex]})`;
    overlay.appendChild(glyph);
  });
  return { ...scene, snapshot, snapshotSources, overlay };
}
