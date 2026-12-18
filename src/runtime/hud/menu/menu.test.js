// The kit's sheet read as text (the game UI's design, §17): every length a multiple of the unit; three sizes; the four
// colour roles and no others; no box in a box; a rule between rows a line of its own; no ligatures; nothing the GPU pays
// for twice; motion by opacity alone; one reduced-motion block.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOK } from '../fight/look.js';
import { FOCUS } from './focus.js';

const css = readFileSync(new URL('./menu.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const decl = (body, prop) => [...body.matchAll(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, 'g'))].map((m) => m[1].trim());

describe('the kit’s sheet', () => {
  it('measures every length in the unit', () => {
    const px = [...css.matchAll(/\d*\.?\d+px/g)].map((m) => css.slice(css.lastIndexOf('\n', m.index) + 1, css.indexOf('\n', m.index)).trim());
    expect(px).toEqual(['--hm-u: calc(1px * var(--hm-scale, 1));']);
    expect(css).not.toMatch(/\d(r?em|vh|vw|pt)\b/);
    for (const m of css.matchAll(/calc\(var\(--hm-u\) \* (-?[\d.]+)\)/g)) expect(Number.isInteger(Number(m[1]))).toBe(true);
  });

  it('has three sizes on a sheet, 24, 16 and 13, each times the scale', () => {
    const sizes = [...css.matchAll(/--hm-fs-(\w+): calc\(var\(--hm-u\) \* (\d+)\)/g)].map((m) => [m[1], Number(m[2])]);
    expect(sizes).toEqual([
      ['title', 24],
      ['row', 16],
      ['note', 13],
    ]);
    for (const r of rules) for (const v of decl(r.body, 'font-size')) expect(v).toMatch(/^var\(--hm-fs-(title|row|note)\)$/);
    for (const r of rules) for (const v of decl(r.body, 'font')) expect(v).toBe('inherit');
  });

  it('uses the fight’s four colour roles and no other colour', () => {
    const { accent, warn, amber, friend } = LOOK.colour;
    const hexes = new Set([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase()));
    expect([...hexes].sort()).toEqual([accent, warn, amber, friend].sort());
    const rgbs = new Set([...css.matchAll(/rgb\((\d+ \d+ \d+)/g)].map((m) => m[1]));
    expect([...rgbs].sort()).toEqual([LOOK.colour.ink, LOOK.keel].sort());
    expect(css).not.toMatch(/\b(hsl|hwb|lab|lch|oklch|color-mix)\(/);
    expect(css).not.toMatch(/:\s*(white|black|red|blue|green|gray|grey)\b/);
  });

  it('carries the fight’s inks and focus’s wash', () => {
    expect(css).toMatch(new RegExp(`--hm-ink: rgb\\(${LOOK.colour.ink} / ${LOOK.inkAlpha}\\)`));
    expect(css).toMatch(new RegExp(`--hm-wash: rgb\\(${LOOK.colour.ink} / ${FOCUS.wash}\\)`));
    expect(css).toMatch(new RegExp(`--hm-casing: rgb\\(${LOOK.keel} / ${LOOK.keelAlpha}\\)`));
    expect(css).toMatch(/--hm-quiet: rgb\(255 255 255 \/ 0\.62\)/);
    expect(css).toMatch(/\.hm-bar \{[^}]*stroke-width: 3;/);
  });

  it('draws a panel only on a sheet and a dialog, of the kit’s glass, and no box in a box', () => {
    const boxes = rules.filter((r) => decl(r.body, 'background').some((v) => v.includes('--hm-glass')) || decl(r.body, 'border').some((v) => v !== '0'));
    expect(boxes.map((r) => r.sel)).toEqual(['.hm-sheet', '.hm-dialog']);
    expect(css).toMatch(/--hm-glass: var\(--hud-glass-ui\)/);
    // (a cover is the scrim, not a box; the wash of focus is under 0.05's line; anything else with a background is a
    // rule a unit tall, focus's bar, or a fading rule)
    for (const r of rules) {
      for (const v of decl(r.body, 'background')) {
        if (/--hm-(glass|scrim|scrim-live|wash)\b|^none$/.test(v)) continue;
        const thin = /height: (var\(--hm-u\)|calc\(var\(--hm-u\) \* 2\))/.test(r.body);
        expect(thin, `${r.sel} draws a box`).toBe(true);
      }
    }
    expect(css).not.toMatch(/border-(top|right|bottom|left)\s*:/);
    expect(css).not.toMatch(/\bborder-radius\b/);
  });

  it('sets a rule between rows as a line of its own, never a border on the row (A11)', () => {
    const between = rules.find((r) => r.sel === '.hm-row + .hm-row::after');
    expect(between.body).toMatch(/height: var\(--hm-u\)/);
    expect(rules.find((r) => r.sel === '.hm-row').body).not.toMatch(/(^|[;\s])(border|box-shadow|outline)\s*:/);
  });

  it('turns ligatures off (A13)', () => {
    expect(css).toMatch(/font-variant-ligatures: none/);
  });

  it('pays for nothing twice over the canvas', () => {
    for (const bad of ['filter', 'backdrop-filter', 'mask', 'mix-blend-mode', 'zoom', 'clip-path']) expect(css).not.toMatch(new RegExp(`(^|[\\s;{-])${bad}\\s*:`));
  });

  it('moves by opacity alone: 150 ms a sheet, a cover and a dialog, 120 ms a tab’s body (§3.9, A26)', () => {
    const ts = rules.flatMap((r) => decl(r.body, 'transition').map((v) => [r.sel, v])).filter(([, v]) => v !== 'none');
    expect(ts).toEqual([
      ['.hm-body', 'opacity 120ms ease-out'],
      ['.hm-sheet', 'opacity 150ms ease-out'],
      ['.hm-cover, .hm-dialog', 'opacity 150ms ease-out'],
    ]);
    expect(css).not.toMatch(/@keyframes|animation\s*:|infinite/);
  });

  it('has one reduced-motion block, a cut for every motion', () => {
    expect(css.match(/prefers-reduced-motion/g)).toHaveLength(1);
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion'));
    for (const sel of ['.hm-body', '.hm-sheet', '.hm-cover', '.hm-dialog']) expect(block).toContain(sel);
    expect(block).toMatch(/transition: none/);
  });

  it('sets words in sentence case with no letter-spacing', () => {
    expect(css).not.toMatch(/text-transform:\s*(uppercase|capitalize)/);
    expect(css).not.toMatch(/letter-spacing:\s*(?!normal\b)[^;\s]/);
  });
});
