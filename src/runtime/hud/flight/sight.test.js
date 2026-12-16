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
  it('cuts the pick’s settle too', () => {
    expect(rules(reduced).find((x) => x.sel === '.universe-hud > span.universe-lock[data-on]').decls).toEqual(['animation: none']);
  });
  it('cuts every motion of it when motion is reduced', () => {
    const r = rules(reduced).find((x) => x.sel.includes('.sight-ring'));
    for (const c of ['.sight-ring', '.sight-dot', '.sight-now', '.sight-hit', '.sight-crit', '.sight-kill']) expect(r.sel).toContain(c);
    expect(r.decls).toEqual(['animation: none', 'transition: none']);
  });
});

// the pick's mark (the design's §3.3): one, at the target's own size, corners in the sight's line, its side by shape
describe('the pick’s mark', () => {
  const pick = rules(flat).filter((r) => /\.universe-lock(?![\w-])/.test(r.sel) && !/::(after|before)/.test(r.sel) && !r.sel.includes('-tag'));
  const decl = (end) => pick.filter((r) => r.sel.endsWith(end)).flatMap((r) => r.decls);
  it('is the hull’s size with a margin of four units a side, never under eighteen across, its arms a fifth of it', () => {
    expect(decl(' .universe-lock')).toEqual(expect.arrayContaining(['--side: max(calc(var(--sight-u) * 18), calc(var(--r) + var(--sight-u) * 8))', '--arm: clamp(calc(var(--sight-u) * 5), calc(var(--side) / 5), calc(var(--sight-u) * 14))', 'width: var(--side)', 'height: var(--side)', 'color: var(--sight-ink)']));
  });
  it('is the sight’s line, with no fill and no glow', () => {
    expect(decl(' .universe-lock > i')).toEqual(expect.arrayContaining(['border: var(--sight-line) solid currentColor', 'filter: drop-shadow(0 var(--sight-u) 0 var(--sight-keel))']));
    const all = pick.flatMap((r) => r.decls);
    expect(all.filter((d) => /^(background|box-shadow|outline)/.test(d))).toEqual([]);
    expect(all.filter((d) => d.includes('drop-shadow') && d !== 'filter: drop-shadow(0 var(--sight-u) 0 var(--sight-keel))')).toEqual([]);
  });
  it('says nothing of a shot that will land: the reticle alone does', () => {
    expect(rules(css).filter((r) => /\.universe-(lock|lead)[^,{]*\[data-hot\]/.test(r.sel) && r.sel.includes('universe-lock')).map((r) => r.sel)).toEqual([]);
  });
  it('tells its side by shape: a friend’s corners rounded, a neutral’s four flat ticks', () => {
    expect(decl('[data-friend] > i:nth-child(1)')).toEqual(['border-top-left-radius: 100%']);
    expect(decl('[data-neutral] > i')).toEqual(['border-width: 0']);
    expect(decl('[data-neutral] > i:nth-child(1)')).toEqual(expect.arrayContaining(['height: 0', 'border-top-width: var(--sight-line)']));
  });
  it('has its name and range on one line of the HUD’s glass, and no bar', () => {
    const tag = rules(flat).filter((r) => r.sel.endsWith(' .universe-lock-tag')).flatMap((r) => r.decls);
    expect(tag).toEqual(expect.arrayContaining(['background: var(--hud-glass-ui)', 'border: 1px solid var(--hud-hairline)', 'font-size: var(--hud-fs-label)', 'white-space: nowrap']));
    expect(css).not.toContain('universe-lock-hp');
    expect(jsx).not.toContain('universe-lock-hp');
    expect(jsx).toContain('<span className="universe-lock-tag">');
  });
});

// the lead pip (the design's §3.4): two halves that close as the rules trust the lead
describe('the lead pip', () => {
  const pip = rules(flat).filter((r) => r.sel.includes('.universe-lead'));
  it('is two half rings in the sight’s line, pushed apart by what the lead lacks', () => {
    const half = pip.find((r) => r.sel.endsWith('.universe-lead > i')).decls;
    expect(half).toEqual(expect.arrayContaining(['border: var(--sight-line) solid var(--sight-ink)', 'height: calc(var(--sight-u) * 10)']));
    expect(pip.find((r) => r.sel.endsWith('> i:nth-child(1)')).decls).toContain('translate: calc((1 - var(--q)) * var(--sight-u) * -6) 0');
    expect(pip.find((r) => r.sel.endsWith('> i:nth-child(2)')).decls).toContain('translate: calc((1 - var(--q)) * var(--sight-u) * 6) 0');
    expect(jsx).toMatch(/<span className="universe-lead">\s*<i \/>\s*<i \/>\s*<\/span>/);
  });
  it('has no fill, no glow, and nothing for “now”', () => {
    const all = pip.flatMap((r) => r.decls);
    expect(all.filter((d) => /^(background|box-shadow)/.test(d) || (d.includes('drop-shadow') && !d.includes('var(--sight-keel)')))).toEqual([]);
    expect(pip.filter((r) => r.sel.includes('[data-hot]'))).toEqual([]);
  });
});

// the edge (the design's §3.5): one open chevron for what is off the screen, and none for a threat that is not the pick
describe('the edge', () => {
  const arrow = rules(flat).find((r) => r.sel === '.universe-hud > span[data-off]::after').decls;
  it('draws an arrow as an open chevron in the sight’s line, not a filled wedge', () => {
    expect(arrow).toEqual(expect.arrayContaining(['width: calc(var(--sight-u) * 9)', 'border: var(--sight-line) solid currentColor', 'border-left: 0', 'border-bottom: 0', 'rotate: calc(var(--a, 0rad) + 45deg)']));
    expect(arrow.filter((d) => /^(background|box-shadow)/.test(d))).toEqual([]);
  });
  it('has no arrow of its own for a threat: the pick’s is the one', () => {
    expect(css).not.toContain('.universe-threat');
    expect(jsx).not.toContain('universe-threat');
  });
  it('keeps the pick’s arrow while a missile is locking: the ring is drawn on the screen only', () => {
    const ring = rules(flat).filter((r) => r.sel.includes('.universe-lock') && r.sel.endsWith('::after'));
    expect(ring.length).toBeGreaterThan(0);
    for (const r of ring) expect(r.sel).toContain(':not([data-off])');
    expect(rules(css).filter((r) => r.decls.includes('content: none') && /\.universe-lock\[data-off\]::after/.test(r.sel))).toEqual([]);
  });
});
