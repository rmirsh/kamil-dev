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
