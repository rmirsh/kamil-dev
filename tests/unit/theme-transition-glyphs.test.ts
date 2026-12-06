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
