import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHIFT, SHIFT_STYLE } from './hudSkin';
import { STREAKS, TILES, shiftPieces } from './shiftPieces';

const css = readFileSync(new URL('./shift.css', import.meta.url), 'utf8');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
const STYLES = Object.values(SHIFT_STYLE);
const msOf = (v) => (v ? Number(/^(\d+)ms$/.exec(v)[1]) : 0);
const frames = Object.fromEntries([...css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g)].map((m) => [m[1], m[2]]));

describe('shiftPieces', () => {
  it('makes a scene for every ship’s motion, and the house look’s for anything else', () => {
    for (const style of STYLES) expect(shiftPieces(style).length, style).toBeGreaterThan(1);
    expect(shiftPieces('nope')).toBe(shiftPieces('sheen'));
  });

  it('is the same pieces every time, keyed apart', () => {
    for (const style of STYLES) {
      expect(shiftPieces(style)).toBe(shiftPieces(style));
      const keys = shiftPieces(style).map((p) => p.key);
      expect(new Set(keys).size, style).toBe(keys.length);
    }
  });

  it('starts each piece early enough to land with the parts, either way', () => {
    for (const style of STYLES) {
      for (const p of shiftPieces(style)) {
        expect(msOf(p.style['--d']), p.key).toBeLessThanOrEqual(SHIFT.outMs / 2);
        expect(msOf(p.style['--di']), p.key).toBeLessThanOrEqual(SHIFT.inMs / 2);
      }
    }
  });

  it('spreads the Falcon’s streaks all the way round, never two on one line', () => {
    const streaks = shiftPieces('jump').filter((p) => p.part === 'streak');
    expect(streaks).toHaveLength(STREAKS);
    const angles = streaks.map((p) => Number.parseFloat(p.style.rotate)).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeGreaterThanOrEqual(2);
    expect(angles[0]).toBeLessThan(30);
    expect(angles.at(-1)).toBeGreaterThan(330);
    for (const s of streaks) expect(Number.parseFloat(s.style.width)).toBeGreaterThanOrEqual(16);
  });

  it('pops the RV’s tiles up as the show’s own elements, on the screen', () => {
    const tiles = shiftPieces('haze').filter((p) => p.part === 'tile');
    expect(tiles.map((t) => t.text)).toEqual(TILES.map((t) => t.text));
    expect(tiles.map((t) => t.text)).toEqual(expect.arrayContaining(['Br', 'Ba']));
    for (const t of tiles) {
      expect(Number.isInteger(t.n) && t.n > 0).toBe(true);
      for (const v of [t.style.left, t.style.top]) {
        expect(Number.parseFloat(v)).toBeGreaterThan(5);
        expect(Number.parseFloat(v)).toBeLessThan(95);
      }
    }
  });
});

describe('shift.css', () => {
  it('draws every piece every scene names', () => {
    for (const style of STYLES) {
      for (const p of shiftPieces(style)) {
        expect(rules, `${style}: ${p.part}`).toMatch(new RegExp(`\\.hs-${p.part}\\b`));
        if (p.mod) expect(rules, `${style}: ${p.mod}`).toMatch(new RegExp(`\\.hs-${p.mod}\\b`));
      }
    }
  });

  it('has the keyframes every piece names', () => {
    const named = [...rules.matchAll(/--(?:out|in): ([\w-]+);/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(10);
    for (const name of named) expect(frames[name], name).toBeDefined();
  });

  it('only moves and fades, the same for every piece of a kind: transform and opacity, never a property of its own, never past a scale of 1', () => {
    for (const [name, body] of Object.entries(frames)) {
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), name).toBe(true);
      expect(body, name).not.toMatch(/var\(/); // (a keyframe that reads a piece's own property can't run on the compositor alone)
      // (a layer is drawn at the largest scale it's shown at: one that grows is drawn big and starts small)
      for (const m of body.matchAll(/scale[XY]?\(([\d.]+)\)/g)) expect(Number(m[1]), name).toBeLessThanOrEqual(1);
    }
  });

  it('blends nothing into the 3D under it, filters nothing and lights no text', () => {
    expect(rules).not.toMatch(/mix-blend-mode|text-shadow|filter|backdrop/);
  });

  it('is gone with reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.hud-shift \{ display: none; \}/);
  });
});
