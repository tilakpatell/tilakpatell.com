// The fight's sheet read as text (the design, §15): its numbers are look.js's, every length is the sight's unit, one
// line weight and one casing, the four colour roles and no others, nothing the GPU pays twice for, one reduced-motion
// block.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOK } from './look.js';

const css = readFileSync(new URL('./fight.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const prop = (name) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();

describe('the fight’s sheet', () => {
  it('carries look.js’s numbers', () => {
    expect(prop('--fight-ink')).toBe(`rgb(${LOOK.colour.ink} / ${LOOK.inkAlpha})`);
    expect(prop('--fight-casing')).toBe(`rgb(${LOOK.keel} / ${LOOK.keelAlpha})`);
    for (const k of ['accent', 'warn', 'amber', 'friend']) expect(prop(`--fight-${k}`)).toBe(LOOK.colour[k]);
    expect(Number(prop('--fight-line'))).toBe(LOOK.line);
    expect(Number(prop('--fight-casing-w'))).toBe(LOOK.casing);
    expect(prop('--fight-fs-label')).toBe(`calc(${LOOK.type.label}px * var(--hud-zoom, 1))`);
    expect(prop('--fight-fs-prompt')).toBe(`calc(${LOOK.type.prompt}px * var(--hud-zoom, 1))`);
  });

  it('draws nothing the GPU pays for twice', () => {
    for (const bad of ['filter', 'mask', 'backdrop-filter', 'mix-blend-mode', 'zoom', 'will-change'])
      expect(css).not.toMatch(new RegExp(`(^|[\\s;{])${bad}\\s*:`));
  });

  it('measures every length in the sight’s unit', () => {
    const px = [...css.matchAll(/[\d.]+px/g)].map((m) =>
      css.slice(css.lastIndexOf('\n', m.index) + 1, css.indexOf('\n', m.index)).trim(),
    );
    for (const line of px) expect(line).toMatch(/^--fight-(u|fs-label|fs-prompt):/);
  });

  it('uses the four colour roles and no other colour', () => {
    const colours = new Set([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase()));
    expect([...colours].sort()).toEqual(
      Object.values({ ...LOOK.colour, ink: undefined })
        .filter(Boolean)
        .map((c) => c.toLowerCase())
        .sort(),
    );
    const rgbs = new Set([...css.matchAll(/rgb\((\d+ \d+ \d+)/g)].map((m) => m[1]));
    expect([...rgbs].sort()).toEqual(['255 255 255', '3 4 10', '7 11 19'].sort());
  });

  it('has one reduced-motion block, and no animation that loops', () => {
    expect(css.match(/prefers-reduced-motion/g)?.length).toBe(1);
    expect(css).not.toMatch(/infinite/);
  });

  it('sets words in the skin’s text face, never its title or number face', () => {
    expect(css).not.toMatch(/--skin-(title|num)/);
    expect(css).toMatch(/var\(--skin-face, var\(--font-sans\)\)/);
  });
});
