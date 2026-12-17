// The glyphs and the hulls as data: every id the design draws is there, and every point stays inside its box of 24.
import { describe, expect, it } from 'vitest';
import { GLYPHS } from './glyphs.js';
import { HULLS, PART_OF } from './hulls.js';

// every number pair of a path's coordinates (absolute commands only: M L H V A Q Z)
const points = (d) => {
  const out = [];
  for (const [, cmd, args] of d.matchAll(/([MLHVAQZ])([^MLHVAQZ]*)/gi)) {
    expect(cmd).toBe(cmd.toUpperCase());
    const n = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (cmd === 'H') n.forEach((x) => out.push([x, 0]));
    else if (cmd === 'V') n.forEach((y) => out.push([0, y]));
    else if (cmd === 'A') for (let i = 0; i + 6 < n.length + 1; i += 7) out.push([n[i + 5], n[i + 6]]);
    else for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  }
  return out;
};
const inBox = (items) => {
  for (const it of items) {
    if (it.d) for (const [x, y] of points(it.d)) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(12);
    if (it.c) expect(Math.max(Math.abs(it.c[0]), Math.abs(it.c[1])) + it.c[2]).toBeLessThanOrEqual(12);
    if (it.e) expect(Math.max(Math.abs(it.e[0]) + it.e[2], Math.abs(it.e[1]) + it.e[3])).toBeLessThanOrEqual(12);
  }
};

describe('the glyphs', () => {
  it('has every glyph the design draws', () => {
    const want = [
      ...[
        'focus',
        'salvo',
        'odds',
        'quad',
        'portal',
        'wubba',
        'magnets',
        'heisenberg',
        'tractor',
        'barrage',
        'ion',
        'squadrons',
        'orbital',
        'ground',
      ].map((k) => `p-${k}`),
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => `st-${n}`),
      'c-missile',
      'c-system',
      'm-finisher',
      'm-tail',
      'm-pause',
      ...[
        'fire',
        'boost',
        'target',
        'line',
        'rock-up',
        'rock-down',
        'strike',
        'guard',
        'dodge',
        'stance',
        'force',
        'lock',
      ].map((k) => `t-${k}`),
    ];
    for (const id of want) expect(GLYPHS[id], id).toBeTruthy();
  });

  it('keeps every glyph inside its box of 24, drawn with no transform', () => {
    for (const [id, items] of Object.entries(GLYPHS)) {
      expect(items.length, id).toBeGreaterThan(0);
      for (const it of items) expect(it.t).toBeUndefined();
      inBox(items);
    }
  });
});

describe('the hulls', () => {
  it('gives each of the five ships the same five strokes, by the rules’ four systems', () => {
    expect(Object.keys(HULLS).sort()).toEqual(['cruiser', 'destroyer', 'falcon', 'rv', 'xwing']);
    for (const hull of Object.values(HULLS)) {
      expect(hull.map((s) => s.part).sort()).toEqual(['engines', 'guns', 'heart', 'wingL', 'wingR']);
      inBox(hull);
    }
    expect(PART_OF).toEqual({
      guns: 'guns',
      wingL: 'wings',
      wingR: 'wings',
      engines: 'engines',
      heart: 'shields',
    });
  });
});

describe('round three’s rulings (the second amendment)', () => {
  it('sweeps every straight wing no more than 15°, so the four parts sit at the four quarters', () => {
    for (const [ship, hull] of Object.entries(HULLS)) {
      for (const s of hull.filter((x) => x.part === 'wingL' || x.part === 'wingR')) {
        const m = s.d?.match(/^M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)$/);
        if (!m) continue;
        const [x0, y0, x1, y1] = m.slice(1).map(Number);
        const sweep = (Math.atan2(Math.abs(y1 - y0), Math.abs(x1 - x0)) * 180) / Math.PI;
        expect(sweep, `${ship} ${s.part}`).toBeLessThanOrEqual(15);
      }
    }
  });

  it('draws Fire as a bolt of two short strokes, not a reticle as a power is', () => {
    const fire = GLYPHS['t-fire'];
    expect(fire.every((s) => s.d && !s.c)).toBe(true);
    expect(fire.map((s) => s.d.match(/M/g).length).reduce((a, b) => a + b, 0)).toBe(2);
  });
});
