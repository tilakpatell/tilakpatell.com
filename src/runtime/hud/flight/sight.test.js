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
  it('has its unit, its line and its ink on the overlay, the unit the HUD’s scale and a quarter more on a tablet', () => {
    expect(css).toContain('--sight-u: calc(1px * var(--hud-zoom))');
    expect(css).toContain('--sight-line: calc(var(--sight-u) * 1.5)');
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{\s*\.universe-hud \{ --sight-u: calc\(1\.25px \* var\(--hud-zoom\)\)/);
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
    const half = pip.find((r) => r.sel === ':where(.universe-hud) .universe-lead > i').decls;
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

// the missile's ring, a missile on you and a hit's arc (the design's §3.6 and §3.7)
describe('the missile’s ring, the incoming mark and the hit’s arc', () => {
  const all = rules(flat);
  const ring = all.filter((r) => r.sel.includes('.universe-lock') && r.sel.endsWith('::after'));
  it('draws the ring in the sight’s line, an arc of ink while it acquires', () => {
    const d = ring[0].decls;
    expect(d).toEqual(expect.arrayContaining(['inset: calc(var(--sight-u) * -5)', 'background: conic-gradient(var(--sight-ink) calc(var(--acq, 0) * 1turn), rgb(255 255 255 / 0.2) 0)']));
    expect(d.find((x) => x.startsWith('mask:'))).toContain('var(--sight-line)');
  });
  it('keeps the sight’s one glow for a missile locked, in the accent', () => {
    const blurred = all.filter((r) => /\.(sight|universe-(reticle|lock|lead|hitarc|incoming))/.test(r.sel) && !r.sel.includes('.universe-lock-tag') && r.decls.some((d) => (d.includes('drop-shadow') && !d.includes('var(--sight-keel)')) || d.startsWith('box-shadow') || d.startsWith('text-shadow')));
    expect(blurred.map((r) => r.sel)).toEqual([':where(.universe-hud) .universe-lock[data-missile]:not([data-off])::after']);
    expect(blurred[0].decls).toEqual(['background: var(--hot)', 'filter: drop-shadow(0 0 calc(var(--sight-u) * 4) var(--hot))']);
  });
  it('draws a hit’s arc as line: seventy degrees, fading to both ends, in the red of what is on you, at the layout’s radius', () => {
    const arc = all.find((r) => r.sel === ':where(.universe-hud) .universe-hitarc').decls;
    expect(arc).toEqual(expect.arrayContaining(['width: 132px', 'background: conic-gradient(from calc(var(--a, 0rad) - 35deg), transparent 0deg, var(--sight-warn) 14deg 56deg, transparent 70deg)']));
    expect(arc.find((x) => x.startsWith('mask:'))).toContain('var(--sight-line) * 2');
  });
  it('draws a missile on you as a diamond of line in that red, the one mark that pulses, still with motion reduced', () => {
    expect(all.find((r) => r.sel.endsWith('.universe-incoming:not([data-off])::before')).decls).toEqual(expect.arrayContaining(['border: var(--sight-line) solid currentColor', 'filter: drop-shadow(0 var(--sight-u) 0 var(--sight-keel))']));
    expect(all.filter((r) => r.decls.some((d) => /^animation:.*infinite/.test(d))).map((r) => r.sel)).toEqual(['.universe-hud[data-static] > span[data-on]', ':where(.universe-hud) .universe-incoming[data-on]']);
    expect(rules(reduced).find((r) => r.sel.endsWith('.universe-incoming[data-on]')).decls).toEqual(['animation: none']);
  });
});

// the flight HUD grows with the screen: one scale, in steps, on every part over the map
describe('the HUD’s scale', () => {
  const steps = [...css.matchAll(/@media \(min-width: (\d+)px\) and \(min-height: (\d+)px\) \{ :root \{ --hud-zoom: ([\d.]+); \} \}/g)].map((m) => m.slice(1).map(Number));
  const zoomAt = (w, h) => steps.reduce((z, [mw, mh, k]) => (w >= mw && h >= mh ? k : z), 1);
  it('is 1 to a 1080p view and a third more a step: 1440p, 1800p, 2160p, with room for a browser’s bars', () => {
    expect(css).toContain(':root { --hud-zoom: 1; }');
    expect([[1280, 720], [1920, 1080], [2560, 1440], [2560, 1300], [3200, 1800], [3840, 2160], [3840, 2000]].map(([w, h]) => zoomAt(w, h))).toEqual([1, 1, 1.3333, 1.3333, 1.6667, 2, 2]);
  });
  it('is not taken by a tall narrow window, nor a wide short one', () => {
    expect([[1024, 1366], [1180, 820], [3440, 1100], [1440, 2560]].map(([w, h]) => zoomAt(w, h))).toEqual([1, 1, 1, 1]);
  });
  it('keeps the panel the same share of the screen and the label over its floor at every step', () => {
    // (a width of w at scale 1 is w × zoom drawn: its share of a view a step up is what it was at 1920)
    for (const [w, h] of [[2560, 1440], [3200, 1800], [3840, 2160]]) expect((zoomAt(w, h) * 1920) / w).toBeCloseTo(1, 3);
    // (the label, 12 px at scale 1, is never drawn under the floor's 11.2 px, and is 24 px at 2160p)
    expect([[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]].map(([w, h]) => 12 * zoomAt(w, h))).toEqual([12, 12, 12 * 1.3333, 24]);
  });
  it('zooms every part a pilot reads or presses over the map, and never the overlay or the canvas', () => {
    const rule = rules(flat).find((r) => r.decls.includes('zoom: var(--hud-zoom)'));
    for (const c of ['.hud-cluster', '.universe-thumbs', '.universe-toprow', '.universe-comms', '.universe-cargo', '.universe-prompt', '.universe-alt', '.universe-wanted', '.galaxy-warhud']) expect(rule.sel).toContain(c);
    expect(rule.sel).not.toMatch(/\.universe-hud|canvas|\.universe-labels|\.universe-tags/);
    expect(rules(flat).filter((r) => r.decls.some((d) => d.startsWith('zoom:'))).length).toBe(1);
  });
  it('grows the overlay’s marks and words by the same scale', () => {
    expect(css).toContain('--sight-u: calc(1px * var(--hud-zoom))');
    expect(css).toContain('--hud-fs-label: calc(0.75rem * var(--hud-zoom))');
  });
});

describe('the overlay while the scene draws the sight', () => {
  it('puts away its own mark, pip and ring, each only while the scene draws it', () => {
    for (const r of ['.universe-hud[data-layered] > .universe-lock:not([data-off]) > i { display: none; }', '.universe-hud[data-pip-layered] > .universe-lead > i { display: none; }', '.universe-hud[data-ring-layered] > .universe-lock:not([data-off])::after { content: none; }', '.universe-hud[data-reticle-layered] > .universe-reticle > .sight { visibility: hidden; }', '.universe-hud[data-arc-layered] > .universe-hitarc { visibility: hidden; }']) expect(css).toContain(r);
    // (the ring's rule after the overlay's own, of the same weight, so it wins)
    expect(css.indexOf('[data-ring-layered]')).toBeGreaterThan(css.indexOf('.universe-lock[data-missile]:not([data-off])::after'));
  });
});
