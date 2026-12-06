# ASCII Dissolve Theme Transition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the approved full-viewport ASCII Dissolve theme switch with visible but restrained fragmentation of code, headings, and panel edges.

**Architecture:** `settings.ts` remains the sole owner of theme state and persistence. A new controller captures an inert old-theme `.ide-wrap` snapshot, applies the new theme to the real interface, and runs bounded Web Animations on the snapshot, real interface, and 96 temporary glyphs. Pure glyph-layout and scene-preparation modules keep geometry and cleanup testable without a real browser.

**Tech Stack:** Astro 5, TypeScript, CSS custom properties, Web Animations API, Vitest/jsdom, Playwright.

## Global Constraints

- Do not add Starwind, canvas, WebGL, animation libraries, or runtime dependencies.
- Use exactly 96 glyphs from `/`, `-`, `*`, `+`, `=`, `\` per animated run.
- Sample at most 8 code lines and 4 content headings/labels; exclude hidden and zero-area sources.
- Source-linked fragments move 8–20 px; ambient glyphs move at most 48 px.
- Target duration is approximately 740 ms; per-glyph duration plus delay must not exceed 800 ms.
- Preserve `html[data-theme]`, localStorage key `theme`, accessible button labels, and `aria-pressed`.
- During a run, the real theme button retains focus and exposes `aria-disabled="true"`; a guard blocks repeated toggles.
- Reduced motion, missing Web Animations API, or missing `.ide-wrap` must use an instant theme update.
- Normal Astro `::view-transition-old(root)` and `::view-transition-new(root)` rules must remain unchanged.
- Completion, failure, and Astro navigation cleanup must remove all snapshots, glyphs, temporary attributes, and animations.
- Do not modify unrelated uncommitted work. Do not run `git commit` without explicit user authorization; conditional commit commands below are checkpoints, not authorization.

## File Structure

- Create `src/scripts/theme-transition-glyphs.ts`: pure allocation and geometry for exactly 96 glyphs.
- Create `src/scripts/theme-transition-scene.ts`: source selection, geometry capture, old-theme snapshot preparation, and glyph DOM creation.
- Create `src/scripts/theme-transition.ts`: run/cancel lifecycle and all animation timing.
- Modify `src/scripts/settings.ts`: persistence, pending guard, accessibility state, and Astro cleanup.
- Modify `src/styles/global.css`: temporary layers, old-theme Shiki overrides, and reduced-motion safeguards.
- Create `tests/unit/theme-transition-glyphs.test.ts`: deterministic glyph-allocation tests.
- Create `tests/unit/theme-transition-scene.test.ts`: source limits, snapshot isolation, palette, and scroll tests.
- Create `tests/unit/theme-transition.test.ts`: completion, fallback, failure, concurrency, and cancellation tests.
- Modify `tests/unit/settings.test.ts`: pending guard and cleanup integration.
- Create `tests/e2e/theme-transition.spec.ts`: real animation, persistence, navigation, fallback, Shiki, and viewport coverage.

---

### Task 1: Deterministic Glyph Layout

**Files:**
- Create: `src/scripts/theme-transition-glyphs.ts`
- Test: `tests/unit/theme-transition-glyphs.test.ts`

**Interfaces:**
- Consumes: browser-independent rectangle objects and an injectable random function.
- Produces: `Box`, `GlyphKind`, `GlyphSpec`, and `buildGlyphSpecs(text, panels, viewport, random?)`; later tasks consume every `GlyphSpec` field without recomputing randomness.

- [ ] **Step 1: Write the failing allocation and bounds tests**

```ts
// tests/unit/theme-transition-glyphs.test.ts
import { describe, expect, it } from 'vitest';
import { buildGlyphSpecs, type Box } from '../../src/scripts/theme-transition-glyphs';

const box = (x: number, y: number, width = 100, height = 20): Box => ({ x, y, width, height });
const random = () => 0.5;

describe('theme transition glyph layout', () => {
  it('allocates 56 text, 24 panel and 16 ambient glyphs when all sources exist', () => {
    const glyphs = buildGlyphSpecs([box(10, 10)], [box(0, 0, 300, 200)], { width: 800, height: 600 }, random);
    expect(glyphs).toHaveLength(96);
    expect(glyphs.filter(glyph => glyph.kind === 'text')).toHaveLength(56);
    expect(glyphs.filter(glyph => glyph.kind === 'panel')).toHaveLength(24);
    expect(glyphs.filter(glyph => glyph.kind === 'ambient')).toHaveLength(16);
  });

  it('redistributes missing text and panel allocations to ambient glyphs', () => {
    const glyphs = buildGlyphSpecs([], [], { width: 800, height: 600 }, random);
    expect(glyphs).toHaveLength(96);
    expect(glyphs.every(glyph => glyph.kind === 'ambient')).toBe(true);
  });

  it('distributes remainders and stays within duration and distance bounds', () => {
    const glyphs = buildGlyphSpecs(
      [box(0, 0), box(100, 0), box(200, 0)],
      [box(0, 40, 300, 200)],
      { width: 800, height: 600 },
      random,
    );
    expect(glyphs).toHaveLength(96);
    expect(glyphs.filter(glyph => glyph.kind === 'text').slice(0, 3)).toHaveLength(3);
    for (const glyph of glyphs) {
      expect(glyph.duration + glyph.delay).toBeLessThanOrEqual(800);
      expect(Math.hypot(glyph.dx, glyph.dy)).toBeLessThanOrEqual(glyph.kind === 'ambient' ? 48 : 20);
      expect('/-*+=\\').toContain(glyph.char);
    }
  });
});
```

- [ ] **Step 2: Run the tests and verify the module is missing**

Run: `npx vitest run tests/unit/theme-transition-glyphs.test.ts`  
Expected: FAIL because `theme-transition-glyphs.ts` cannot be resolved.

- [ ] **Step 3: Implement the complete pure glyph builder**

```ts
// src/scripts/theme-transition-glyphs.ts
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type GlyphKind = 'text' | 'panel' | 'ambient';

export interface GlyphSpec {
  x: number;
  y: number;
  dx: number;
  dy: number;
  rotation: number;
  size: number;
  char: string;
  colorIndex: number;
  duration: number;
  delay: number;
  kind: GlyphKind;
}

const CHARS = ['/', '-', '*', '+', '=', '\\'];
const TEXT_COUNT = 56;
const PANEL_COUNT = 24;
const TOTAL = 96;

function distribute(total: number, count: number): number[] {
  if (count === 0) return [];
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) => base + (index < total % count ? 1 : 0));
}

function pointInside(box: Box, random: () => number) {
  return { x: box.x + random() * box.width, y: box.y + random() * box.height };
}

function pointOnEdge(box: Box, index: number, random: () => number) {
  const progress = random();
  switch (index % 4) {
    case 0: return { x: box.x + progress * box.width, y: box.y };
    case 1: return { x: box.x + box.width, y: box.y + progress * box.height };
    case 2: return { x: box.x + progress * box.width, y: box.y + box.height };
    default: return { x: box.x, y: box.y + progress * box.height };
  }
}

export function buildGlyphSpecs(
  text: Box[],
  panels: Box[],
  viewport: { width: number; height: number },
  random: () => number = Math.random,
): GlyphSpec[] {
  const specs: GlyphSpec[] = [];
  const add = (kind: GlyphKind, point: { x: number; y: number }) => {
    const index = specs.length;
    const angle = random() * Math.PI * 2;
    const maximum = kind === 'ambient' ? 48 : 20;
    const minimum = kind === 'ambient' ? 12 : 8;
    const distance = minimum + random() * (maximum - minimum);
    specs.push({
      x: point.x,
      y: point.y,
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance,
      rotation: (random() - 0.5) * 180,
      size: 9 + random() * 8,
      char: CHARS[index % CHARS.length],
      colorIndex: index % 4,
      duration: 680 + random() * 60,
      delay: random() * 60,
      kind,
    });
  };

  const textAllocation = text.length ? TEXT_COUNT : 0;
  distribute(textAllocation, text.length).forEach((count, sourceIndex) => {
    for (let index = 0; index < count; index++) add('text', pointInside(text[sourceIndex], random));
  });

  const panelAllocation = panels.length ? PANEL_COUNT : 0;
  distribute(panelAllocation, panels.length).forEach((count, panelIndex) => {
    for (let index = 0; index < count; index++) add('panel', pointOnEdge(panels[panelIndex], index, random));
  });

  while (specs.length < TOTAL) {
    add('ambient', { x: random() * viewport.width, y: random() * viewport.height });
  }
  return specs;
}
```

- [ ] **Step 4: Run the focused tests**

Run: `npx vitest run tests/unit/theme-transition-glyphs.test.ts`  
Expected: 3 tests PASS; each generated collection contains exactly 96 entries.

- [ ] **Step 5: Record the conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/scripts/theme-transition-glyphs.ts tests/unit/theme-transition-glyphs.test.ts
git commit -m "feat: add theme transition glyph layout"
```

---

### Task 2: Scene Capture and Isolated Old-Theme Snapshot

**Files:**
- Create: `src/scripts/theme-transition-scene.ts`
- Test: `tests/unit/theme-transition-scene.test.ts`

**Interfaces:**
- Consumes: `Box`, `GlyphSpec`, and `buildGlyphSpecs()` from Task 1.
- Produces: `CapturedScene`, `PreparedScene`, `captureThemeScene(doc)`, and `prepareThemeScene(scene, doc)`. `PreparedScene` exposes `snapshot`, `snapshotSources`, and `overlay` to the controller.

- [ ] **Step 1: Write failing scene tests**

```ts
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
```

- [ ] **Step 2: Run the tests and verify the module is missing**

Run: `npx vitest run tests/unit/theme-transition-scene.test.ts`  
Expected: FAIL because `theme-transition-scene.ts` cannot be resolved.

- [ ] **Step 3: Implement scene capture and preparation**

```ts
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
```

- [ ] **Step 4: Run scene and glyph tests together**

Run: `npx vitest run tests/unit/theme-transition-scene.test.ts tests/unit/theme-transition-glyphs.test.ts`  
Expected: 6 tests PASS; no real source receives temporary attributes.

- [ ] **Step 5: Record the conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/scripts/theme-transition-scene.ts tests/unit/theme-transition-scene.test.ts
git commit -m "feat: capture isolated theme transition scene"
```

---

### Task 3: Animation Controller and Cleanup Lifecycle

**Files:**
- Create: `src/scripts/theme-transition.ts`
- Test: `tests/unit/theme-transition.test.ts`

**Interfaces:**
- Consumes: `captureThemeScene()`, `prepareThemeScene()`, and `PreparedScene` from Task 2.
- Produces: `Theme`, `ThemeTransitionController`, and `createThemeTransitionController(doc)` with `run(nextTheme, applyTheme): Promise<void>` and `cancel(): void`.

- [ ] **Step 1: Write failing lifecycle tests**

```ts
// @vitest-environment jsdom
// tests/unit/theme-transition.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createThemeTransitionController } from '../../src/scripts/theme-transition';

type Pending = { resolve: () => void; reject: (reason: unknown) => void; cancel: ReturnType<typeof vi.fn> };

function mockAnimations() {
  const pending: Pending[] = [];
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
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => { throw new Error('animation failed'); });
    const applyTheme = vi.fn();
    const controller = createThemeTransitionController(document);
    await expect(controller.run('light', applyTheme)).resolves.toBeUndefined();
    expect(applyTheme).toHaveBeenCalledOnce();
    expect(document.querySelector('.theme-transition-snapshot, .theme-transition-overlay')).toBeNull();
    expect(document.documentElement.hasAttribute('data-theme-transition')).toBe(false);
  });
});
```

- [ ] **Step 2: Run the tests and verify the controller is missing**

Run: `npx vitest run tests/unit/theme-transition.test.ts`  
Expected: FAIL because `theme-transition.ts` cannot be resolved.

- [ ] **Step 3: Implement the complete controller**

```ts
// src/scripts/theme-transition.ts
import { captureThemeScene, prepareThemeScene, type PreparedScene } from './theme-transition-scene';

export type Theme = 'dark' | 'light';

export interface ThemeTransitionController {
  run(nextTheme: Theme, applyTheme: () => void): Promise<void>;
  cancel(): void;
}

interface ActiveRun {
  id: number;
  prepared: PreparedScene;
  animations: Animation[];
}

export function createThemeTransitionController(doc: Document): ThemeTransitionController {
  let active: ActiveRun | null = null;
  let sequence = 0;

  const removeArtifacts = (run: ActiveRun) => {
    run.animations.forEach(animation => {
      try { animation.cancel(); } catch { /* Already finished animations need no further work. */ }
    });
    run.prepared.snapshot.remove();
    run.prepared.overlay.remove();
  };

  const cancel = () => {
    if (!active) return;
    const run = active;
    active = null;
    sequence++;
    removeArtifacts(run);
    doc.documentElement.removeAttribute('data-theme-transition');
  };

  const run = async (nextTheme: Theme, applyTheme: () => void): Promise<void> => {
    if (active) return;
    const shell = doc.querySelector<HTMLElement>('.ide-wrap');
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!shell || reduced || typeof shell.animate !== 'function') {
      applyTheme();
      return;
    }

    const id = ++sequence;
    let prepared: PreparedScene | null = null;
    let applied = false;
    try {
      const scene = captureThemeScene(doc);
      if (!scene) {
        applied = true;
        applyTheme();
        return;
      }
      prepared = prepareThemeScene(scene, doc);
      const current: ActiveRun = { id, prepared, animations: [] };
      active = current;
      prepared.overlay.dataset.theme = nextTheme;
      doc.documentElement.dataset.themeTransition = 'ascii';
      doc.body.append(prepared.snapshot, prepared.overlay);
      applied = true;
      applyTheme();

      const track = (animation: Animation) => {
        current.animations.push(animation);
        return animation;
      };
      track(prepared.snapshot.animate([
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
        { opacity: 0, filter: 'blur(5px)', transform: 'scale(1.006)' },
      ], { duration: 520, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }));
      track(scene.shell.animate([
        { opacity: 0.55, filter: 'blur(2.5px)' },
        { opacity: 1, filter: 'blur(0px)' },
      ], { duration: 520, easing: 'ease-out', fill: 'both' }));

      prepared.snapshotSources.forEach((element, index) => {
        const direction = index % 2 === 0 ? 1 : -1;
        const dx = direction * (8 + (index % 4) * 4);
        const dy = ((index % 3) - 1) * 4;
        track(element.animate([
          { opacity: 1, filter: 'blur(0px)', transform: 'translate(0, 0)' },
          { opacity: 0, filter: 'blur(2px)', transform: `translate(${dx}px, ${dy}px)` },
        ], { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' }));
      });
      scene.sources.forEach((element, index) => {
        const direction = index % 2 === 0 ? -1 : 1;
        track(element.animate([
          { opacity: 0.4, filter: 'blur(2px)', transform: `translate(${direction * 8}px, 0)` },
          { opacity: 1, filter: 'blur(0px)', transform: 'translate(0, 0)' },
        ], { duration: 520, easing: 'ease-out', fill: 'both' }));
      });

      const button = doc.getElementById('theme-btn');
      if (button) track(button.animate([
        { transform: 'rotate(0deg) scale(1)' },
        { transform: 'rotate(135deg) scale(1.18)', offset: 0.55 },
        { transform: 'rotate(180deg) scale(1)' },
      ], { duration: 680, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'both' }));

      const glyphs = Array.from(prepared.overlay.querySelectorAll<HTMLElement>('.theme-transition-glyph'));
      glyphs.forEach((glyph, index) => {
        const spec = prepared!.glyphs[index];
        track(glyph.animate([
          { transform: 'translate(0, 0) rotate(0deg) scale(.55)', opacity: 0 },
          { transform: `translate(${spec.dx * 0.28}px, ${spec.dy * 0.28}px) rotate(${spec.rotation * 0.25}deg) scale(.9)`, opacity: 0.78, offset: 0.2 },
          { transform: `translate(${spec.dx}px, ${spec.dy}px) rotate(${spec.rotation}deg) scale(1.08)`, opacity: 0.9, offset: 0.52 },
          { transform: 'translate(0, 0) rotate(0deg) scale(.45)', opacity: 0 },
        ], { duration: spec.duration, delay: spec.delay, easing: 'cubic-bezier(.3, .65, .25, 1)', fill: 'both' }));
      });
      await Promise.all(current.animations.map(animation => animation.finished.catch(() => undefined)));
    } catch {
      if (!applied) {
        applied = true;
        applyTheme();
      }
    } finally {
      if (active?.id === id) {
        const current = active;
        active = null;
        removeArtifacts(current);
        doc.documentElement.removeAttribute('data-theme-transition');
      } else {
        prepared?.snapshot.remove();
        prepared?.overlay.remove();
      }
    }
  };

  return { run, cancel };
}
```

- [ ] **Step 4: Run all new unit tests**

Run: `npx vitest run tests/unit/theme-transition.test.ts tests/unit/theme-transition-scene.test.ts tests/unit/theme-transition-glyphs.test.ts`  
Expected: 12 tests PASS with no unhandled rejection output.

- [ ] **Step 5: Record the conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/scripts/theme-transition.ts tests/unit/theme-transition.test.ts
git commit -m "feat: animate ASCII theme dissolution"
```

---

### Task 4: Integrate Existing Settings Without Regressions

**Files:**
- Modify: `src/scripts/settings.ts`
- Test: `tests/unit/settings.test.ts`

**Interfaces:**
- Consumes: `createThemeTransitionController(document)` and its `run()` / `cancel()` methods from Task 3.
- Produces: unchanged public `initSettings(doc: Document): () => void`; existing callers need no changes.

- [ ] **Step 1: Add failing pending-guard and cleanup tests**

Add `localStorage.clear()` at the start of the existing `beforeEach`, then append this test inside `describe('settings')`:

```ts
it('blocks repeated toggles while pending and cleans up on dispose', async () => {
  document.body.insertAdjacentHTML('beforeend', '<div class="ide-wrap"></div>');
  const pending: Array<() => void> = [];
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
});
```

- [ ] **Step 2: Run the settings test and verify the new assertion fails**

Run: `npx vitest run tests/unit/settings.test.ts`  
Expected: FAIL because `aria-disabled` and a pending animated run are not implemented yet.

- [ ] **Step 3: Replace settings with the integrated implementation**

```ts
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
```

- [ ] **Step 4: Run settings and controller tests**

Run: `npx vitest run tests/unit/settings.test.ts tests/unit/theme-transition.test.ts`  
Expected: all tests PASS; original localization and storage-failure tests remain unchanged in behavior.

- [ ] **Step 5: Record the conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/scripts/settings.ts tests/unit/settings.test.ts
git commit -m "feat: integrate animated theme switching"
```

---

### Task 5: Production Styling and Browser Coverage

**Files:**
- Modify: `src/styles/global.css` (append the complete theme-transition section at the end of the file; preserve every existing rule, including the Astro block at lines 994–1017)
- Test: `tests/e2e/theme-transition.spec.ts`

**Interfaces:**
- Consumes: `.theme-transition-snapshot`, `.theme-transition-overlay`, `.theme-transition-glyph`, `data-kind`, and `data-theme` emitted by Tasks 2–3.
- Produces: fixed visual stacking and old-theme Shiki colors consumed by the controller and browser tests.

- [ ] **Step 1: Write the failing browser tests**

```ts
// tests/e2e/theme-transition.spec.ts
import { expect, test } from '@playwright/test';

test('animated switching fragments content, blocks repeats, persists and cleans up', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('#theme-btn');
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toBeFocused();
  await expect(page.locator('.theme-transition-glyph')).toHaveCount(96);
  expect(await page.locator('.theme-transition-glyph[data-kind="text"]').count()).toBeGreaterThan(0);
  expect(await page.locator('.theme-transition-glyph[data-kind="panel"]').count()).toBeGreaterThan(0);
  await page.evaluate(() => document.getElementById('theme-btn')!.click());
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('light');
  await expect(page.locator('.theme-transition-snapshot [id]')).toHaveCount(0);
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
});

test('navigation cancels the old scene and preserves the selected theme', async ({ page }) => {
  await page.goto('/');
  await page.locator('#theme-btn').click();
  await page.locator('.ide-wrap:not(.theme-transition-snapshot) > .tab-bar .tab', { hasText: 'projects.html' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay, .theme-transition-snapshot')).toHaveCount(0);
  await expect(page.locator('#theme-btn')).not.toHaveAttribute('aria-disabled', 'true');
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('reduced motion and missing Web Animations use instant switching', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0);

  await page.addInitScript(() => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: undefined, configurable: true });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0);
});

test('old Shiki colors survive the root theme mutation', async ({ page }) => {
  await page.goto('/blog');
  await page.locator('.writing-item').first().click();
  const source = page.locator('.post-content pre span').first();
  const oldColor = await source.evaluate(element => getComputedStyle(element).color);
  await page.locator('#theme-btn').click();
  const oldSnapshotColor = await page.locator('.theme-transition-snapshot .post-content pre span').first()
    .evaluate(element => getComputedStyle(element).color);
  expect(oldSnapshotColor).toBe(oldColor);
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
});

test('narrow and wide viewports do not gain horizontal overflow', async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.locator('#theme-btn').click();
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
    await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
  }
});
```

- [ ] **Step 2: Run the browser tests to expose missing layout styling**

Run: `npx playwright test tests/e2e/theme-transition.spec.ts`  
Expected: FAIL on snapshot alignment/stacking or overflow assertions before the production CSS is added.

- [ ] **Step 3: Add the complete theme-effect CSS**

```css
/* ── ASCII THEME TRANSITION ─────────────────────── */
.theme-transition-snapshot {
  position: fixed !important;
  z-index: 2147483000;
  margin: 0 !important;
  overflow: hidden !important;
  pointer-events: none !important;
  user-select: none !important;
}

.theme-transition-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483001;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.theme-transition-glyph {
  position: absolute;
  font-family: var(--font-mono);
  font-weight: var(--w-bold);
  line-height: 1;
  text-shadow: 0 0 8px currentColor;
  will-change: transform, opacity;
}

.theme-transition-snapshot[data-theme='light'] .post-content pre {
  background-color: var(--shiki-light-bg) !important;
}
.theme-transition-snapshot[data-theme='light'] .post-content pre span {
  color: var(--shiki-light) !important;
  font-style: var(--shiki-light-font-style) !important;
  font-weight: var(--shiki-light-font-weight) !important;
}
.theme-transition-snapshot[data-theme='dark'] .post-content pre {
  background-color: var(--shiki-dark-bg) !important;
}
.theme-transition-snapshot[data-theme='dark'] .post-content pre span {
  color: var(--shiki-dark) !important;
  font-style: var(--shiki-dark-font-style) !important;
  font-weight: var(--shiki-dark-font-weight) !important;
}

@media (prefers-reduced-motion: reduce) {
  .theme-transition-snapshot,
  .theme-transition-overlay {
    display: none !important;
  }
}
```

- [ ] **Step 4: Run the browser suite**

Run: `npx playwright test tests/e2e/theme-transition.spec.ts`  
Expected: 5 browser tests PASS; no page errors or residual temporary layers.

- [ ] **Step 5: Record the conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/styles/global.css tests/e2e/theme-transition.spec.ts
git commit -m "test: cover ASCII theme transition in browser"
```

---

### Task 6: Full Regression and Visual Acceptance

**Files:**
- Verify only: all files listed above
- Reference: `docs/superpowers/specs/2026-12-05-theme-transition-design.md`

**Interfaces:**
- Consumes: the complete implementation from Tasks 1–5.
- Produces: a verified working tree and explicit acceptance evidence; no new public interface.

- [ ] **Step 1: Run the complete unit suite**

Run: `npm test`  
Expected: all existing and new Vitest files PASS, including code-panel interactivity, ASCII background, projects, localization, and storage-failure coverage.

- [ ] **Step 2: Run the complete browser suite**

Run: `npm run test:e2e`  
Expected: all Playwright tests PASS in the existing single-worker configuration; the Astro development server is managed by Playwright and stops with the test run.

- [ ] **Step 3: Verify the production build**

Run: `npm run build`  
Expected: Astro build exits 0 with no TypeScript or CSS errors and no new dependency warning.

- [ ] **Step 4: Check repository scope**

Run: `git status --short`  
Expected: only the planned theme-transition files, tests, spec/plan documents, and pre-existing unrelated user changes are listed. Do not stage, revert, or edit unrelated user changes.

- [ ] **Step 5: Verify acceptance evidence against the specification**

Confirm from test output and a real browser run:

```text
96 glyphs; text and panel kinds are both present on the home page.
Dark → light and light → dark finish with no temporary layers.
Second activation during a run does not change the theme again.
Reduced motion and missing animate() switch instantly.
Astro navigation cancels the old scene and preserves localStorage theme.
Old Shiki colors match the pre-click computed colors.
390 px and 1440 px viewports have no horizontal overflow.
Existing Astro root view-transition CSS is byte-for-byte unchanged.
```

- [ ] **Step 6: Record the final conditional checkpoint**

If explicitly authorized to commit:

```bash
git add src/scripts/settings.ts src/scripts/theme-transition.ts src/scripts/theme-transition-glyphs.ts src/scripts/theme-transition-scene.ts src/styles/global.css tests/unit/settings.test.ts tests/unit/theme-transition-glyphs.test.ts tests/unit/theme-transition-scene.test.ts tests/unit/theme-transition.test.ts tests/e2e/theme-transition.spec.ts docs/superpowers/specs/2026-12-05-theme-transition-design.md docs/superpowers/plans/2026-12-05-theme-transition.md
git commit -m "feat: add ASCII dissolve theme transition"
```
