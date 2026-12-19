// The calm parts' sheet read as text (the game UI's design, §17, §13): the picture's rules, not a sheet's. No panel at
// all; two sizes, 16 and 12; the four colour roles and no others; the shadow under every word; nothing fainter than
// the ink; every length a multiple of the unit; motion by opacity and transform alone; one reduced-motion block.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOK } from '../fight/look.js';

const css = readFileSync(new URL('./calm.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const decl = (body, prop) => [...body.matchAll(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, 'g'))].map((m) => m[1].trim());
const every = (prop) => rules.flatMap((r) => decl(r.body, prop).map((v) => ({ sel: r.sel, v })));

describe('the calm parts’ sheet', () => {
  it('measures every length in the kit’s unit, whole', () => {
    expect(css).not.toMatch(/\d(px|r?em|vh|vw|pt)\b/);
    for (const m of css.matchAll(/calc\(var\(--hm-u\) \* (-?[\d.]+)\)/g)) expect(Number.isInteger(Number(m[1]))).toBe(true);
  });

  it('has two sizes, the prompt’s 16 and the label’s 12, and no other', () => {
    const sizes = [...css.matchAll(/--hc-fs-(\w+): calc\(var\(--hm-u\) \* (\d+)\)/g)].map((m) => [m[1], Number(m[2])]);
    expect(sizes).toEqual([
      ['prompt', 16],
      ['label', 12],
    ]);
    for (const { v } of every('font-size')) expect(v).toMatch(/^var\(--hc-fs-(prompt|label)\)$/);
    expect(every('font')).toEqual([]);
  });

  it('uses the fight’s four colour roles and no other colour, nothing fainter than the ink', () => {
    const { accent, warn, amber, friend } = LOOK.colour;
    const hexes = new Set([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase()));
    expect([...hexes].sort()).toEqual([warn, amber, friend].sort());
    expect(accent).toBe('#ff6a52'); // (the accent comes from the kit's look: the place's own)
    const inks = [...css.matchAll(/rgb\(255 255 255 \/ ([\d.]+)\)/g)].map((m) => Number(m[1]));
    for (const a of inks) expect(a).toBeGreaterThanOrEqual(0.86);
    const rgbs = new Set([...css.matchAll(/rgb\((\d+ \d+ \d+)/g)].map((m) => m[1]));
    expect([...rgbs].sort()).toEqual([LOOK.colour.ink, LOOK.keel].sort());
    expect(css).not.toMatch(/\b(hsl|hwb|lab|lch|oklch|color-mix)\(/);
    expect(css).not.toMatch(/:\s*(white|black|red|blue|green|gray|grey)\b/);
    for (const { sel, v } of every('opacity')) if (!/^\.hc-prompt/.test(sel)) expect(v).toBe('1');
  });

  it('draws no panel: no background, no border, no box shadow; only a face is rounded', () => {
    expect(every('background')).toEqual([]);
    expect(every('background-color')).toEqual([]);
    expect(css).not.toMatch(/\bborder(-(top|right|bottom|left|width|style|color))?\s*:/);
    expect(css).not.toMatch(/box-shadow/);
    expect(every('border-radius')).toEqual([{ sel: '.hc-face', v: '50%' }]);
  });

  it('puts the shadow under every word', () => {
    const word = rules.find((r) => r.sel === '.hc-word');
    expect(word.body).toMatch(/text-shadow:\s*0 0 calc\(var\(--hm-u\) \* 6\) var\(--hc-shade\),\s*0 var\(--hm-u\) calc\(var\(--hm-u\) \* 2\) var\(--hc-shade\)/);
    expect(css).not.toMatch(/text-transform|letter-spacing/);
  });

  it('pays for nothing twice on the picture (§13)', () => {
    expect(css).not.toMatch(/\b(filter|backdrop-filter|mask|mix-blend-mode|zoom|clip-path)\s*:/);
    expect(css).not.toMatch(/will-change|animation/);
  });

  it('moves by opacity and transform alone, the prompt in 150 ms and out in 400, the news out in 150 or 400', () => {
    const t = every('transition').map(({ sel, v }) => `${sel} → ${v}`);
    expect(t).toEqual(['.hc-prompt → opacity 400ms ease-out', '.hc-news → opacity 400ms ease-out', '.hc-prompt, .hc-news → none']);
    const d = every('transition-duration').map(({ sel, v }) => `${sel} → ${v}`);
    expect(d).toEqual([".hc-prompt[data-on] → 150ms", ".hc-news[data-going='next'] → 150ms"]);
    expect(css.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
  });
});
