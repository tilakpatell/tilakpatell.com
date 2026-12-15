import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The sight's one language, read from the sheet and the markup as text (the design:
// docs/superpowers/specs/2026-12-15-lock-on-and-flight-sight-design.md, §2): its lengths in its own unit, line and no
// fill, no glow, a state told by shape as well as colour, and every motion cut when motion is reduced.
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('./flight.css').replace(/\/\*[\s\S]*?\*\//g, '');
const jsx = read('./FlightHud.jsx');
// (the rules outside an at-rule, and those inside the reduced-motion blocks)
const flat = css.replace(/@(media|keyframes)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
const rules = (text) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => ({ sel: s.trim(), decls: b.split(';').map((d) => d.trim()).filter(Boolean) }));
const reduced = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)].map((m) => m[1]).join('\n');
const SIGHT = /\.(sight(-[\w]+)?|universe-reticle)(?![\w-])/;
const sight = rules(flat).filter((r) => SIGHT.test(r.sel));
// (the declarations of the rules whose selector ends so)
const of = (end) => sight.filter((r) => r.sel.endsWith(end)).flatMap((r) => r.decls);

describe('the sight', () => {
  it('has its unit, its line and its ink on the overlay, the unit growing past a 1080-tall view and on a tablet', () => {
    expect(css).toContain('--sight-u: max(1px, calc(100dvh / 1080))');
    expect(css).toContain('--sight-line: calc(var(--sight-u) * 1.5)');
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{\s*\.universe-hud \{ --sight-u: calc\(max\(1px, 100dvh \/ 1080\) \* 1\.25\)/);
  });
  it('is sized in its unit: no bare length on the reticle’s box', () => {
    const box = of(' .universe-reticle');
    expect(box.length).toBeGreaterThan(0);
    for (const d of box.filter((x) => /^(width|height|margin)/.test(x))) expect(d).toContain('var(--sight-u)');
  });
  it('is line: nothing filled but its dot, and a world’s reticle line is its stroke', () => {
    expect(of(' .sight')).toEqual(expect.arrayContaining(['fill: none', 'stroke: var(--sight-ink)', 'stroke-width: var(--hud-reticle-line, 1.5px)', 'stroke-linecap: round']));
    expect(sight.filter((r) => r.decls.some((d) => /^(background|fill:(?! none))/.test(d))).map((r) => r.sel)).toEqual([':where(.universe-hud) .sight-dot']);
  });
  it('has no glow: no box shadow, and no shadow with a blur (its keel is an offset, sharp)', () => {
    const all = sight.flatMap((r) => r.decls);
    expect(all.filter((d) => d.startsWith('box-shadow'))).toEqual([]);
    const shadows = all.filter((d) => d.includes('drop-shadow'));
    expect(shadows).toEqual(['filter: drop-shadow(0 var(--sight-u) 0 var(--sight-keel))']);
  });
  it('tells “now” by shape as well as colour: the ring whole and drawn in, the dot gone, the ticks out', () => {
    const ring = of('[data-hot] .sight-ring');
    expect(ring).toEqual(expect.arrayContaining(['stroke: var(--hot)', 'stroke-dasharray: 90 0']));
    expect(ring.some((d) => d.startsWith('transform: scale('))).toBe(true);
    expect(of('[data-hot] .sight-dot')).toEqual(['opacity: 0']);
    expect(of('[data-hot] .sight-now')).toContain('opacity: 1');
    expect(of(') .sight-ring')).toContain('stroke-dasharray: 62 28');
  });
  it('shows one of a hit’s, a weak spot’s and a kill’s ticks at a time, the kill’s over the others', () => {
    const shown = sight.find((r) => r.sel.includes('.sight-kill') && r.decls.includes('opacity: 1')).sel;
    expect(shown).toContain('[data-hit]:not([data-crit], [data-kill]) .sight-hit');
    expect(shown).toContain('[data-crit]:not([data-kill]) .sight-crit');
    expect(shown).toContain('[data-kill] .sight-kill');
  });
  it('draws each part the sheet names, in a viewBox of its units', () => {
    expect(jsx).toContain('<svg className="sight" viewBox="-28 -28 56 56"');
    for (const c of ['sight-ring', 'sight-dot', 'sight-now', 'sight-hit', 'sight-crit', 'sight-kill']) expect(jsx).toContain(`className="${c}"`);
  });
  it('cuts every motion of it when motion is reduced', () => {
    const r = rules(reduced).find((x) => x.sel.includes('.sight-ring'));
    for (const c of ['.sight-ring', '.sight-dot', '.sight-now', '.sight-hit', '.sight-crit', '.sight-kill']) expect(r.sel).toContain(c);
    expect(r.decls).toEqual(['animation: none', 'transition: none']);
  });
});
