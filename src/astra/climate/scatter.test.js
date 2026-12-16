import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { KINDS, plantsInCell } from './scatter.js';
import { lifeFields } from './fields.js';
import { dirOf, faceOf } from './climatefield.js';

const deg = Math.PI / 180;
const WORLD = { seed: 11, radiusKm: 6371, kelvin: 288, tilt: 23.44, gravity: 9.81 };
const heightFn = (d) => (Math.abs(Math.atan2(d[2], d[0]) / deg) > 60 || Math.abs(Math.asin(d[1]) / deg) > 70 ? -3000 : 200);
const life = lifeFields(WORLD, heightFn, { face: 48 });

// A test's planet-fixed cells: a plain cube's faces, 2^LEVEL cells a side.
const LEVEL = 21, N = 2 ** LEVEL;
const cellAt = (f, i, j) => {
  const u = ((i + 0.5) / N) * 2 - 1, v = ((j + 0.5) / N) * 2 - 1;
  return {
    key: [f, i, j],
    dirAt: (a, b, out = [0, 0, 0]) => dirOf(f, ((i + a) / N) * 2 - 1, ((j + b) / N) * 2 - 1, out),
    sizeM: (2 / N) * WORLD.radiusKm * 1000 / Math.sqrt(1 + u * u + v * v),
  };
};
// The cell under a latitude and longitude: [face, i, j].
const near = (lat, lon) => {
  const q = faceOf(Math.cos(lat * deg) * Math.cos(lon * deg), Math.sin(lat * deg), Math.cos(lat * deg) * Math.sin(lon * deg));
  return [q[0], Math.floor(((q[1] + 1) / 2) * N), Math.floor(((q[2] + 1) / 2) * N)];
};
const patch = (lat, lon, n) => {
  const [f, i0, j0] = near(lat, lon), out = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push(...plantsInCell(life.fieldsFn, cellAt(f, i0 + i, j0 + j), WORLD.seed));
  return out;
};

describe('scatter', () => {
  it('decides nothing with an inexact function', () => {
    const code = readFileSync(new URL('./scatter.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|exp|pow|log|cbrt|hypot)|\*\*/);
  });

  it('puts the same plants in a cell whoever asks and in whatever order', () => {
    const a = plantsInCell(life.fieldsFn, cellAt(...near(48, 30)), WORLD.seed);
    patch(10, 50, 3);
    const b = plantsInCell(life.fieldsFn, cellAt(...near(48, 30)), WORLD.seed);
    expect(b).toEqual(a);
    expect(plantsInCell(life.fieldsFn, cellAt(...near(48, 30)), WORLD.seed + 1)).not.toEqual(a);
  });

  it('stands as many trees on a hectare as the forest’s stems, its crowns covering its canopy', () => {
    // a 120 m square of temperate forest: 40 cells of about 3 m a side
    const [f, i0, j0] = near(48, 30), probe = life.fieldsFn(cellAt(f, i0, j0).dirAt(0.5, 0.5), 3);
    expect(probe.canopyMean).toBeGreaterThan(0.5);
    let area = 0, trees = 0, crowns = 0;
    for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) {
      const c = cellAt(f, i0 + i, j0 + j);
      area += c.sizeM * c.sizeM;
      for (const p of plantsInCell(life.fieldsFn, c, WORLD.seed)) if (KINDS[p.kind].tree) { trees++; crowns += Math.PI * p.crown * p.crown; }
    }
    const perHa = trees / area * 1e4;
    // the stand here is its clearings and its trees: the mean is the stems times the canopy's share
    expect(perHa).toBeGreaterThan(probe.stems * 0.3);
    expect(perHa).toBeLessThan(probe.stems * 1.5);
    expect(crowns / area).toBeGreaterThan(0.25);
    expect(crowns / area).toBeLessThan(1.6);
  });

  it('grows the forest’s own kinds: needles in the boreal, broad leaves in the temperate, none in the sea or the desert', () => {
    const count = (list, f) => list.filter(f).length;
    const boreal = patch(62, 30, 30), temperate = patch(46, 30, 30);
    const conif = (l) => count(l, (p) => p.kind === 'conifer') / Math.max(1, count(l, (p) => KINDS[p.kind].tree));
    expect(conif(boreal)).toBeGreaterThan(0.7);
    expect(conif(temperate)).toBeLessThan(0.5);
    expect(patch(20, 100, 20).length).toBe(0);       // the sea east of the continent
    expect(count(patch(26, 30, 30), (p) => KINDS[p.kind].tree)).toBe(0); // the subtropical desert
  });

  it('places every plant inside its cell, standing on the planet, sized as its kind', () => {
    const [f, i0, j0] = near(46, 30);
    for (let k = 0; k < 50; k++) {
      const c = cellAt(f, i0 + k, j0), corner = c.dirAt(0, 0), far = c.dirAt(1, 1);
      for (const p of plantsInCell(life.fieldsFn, c, WORLD.seed)) {
        expect(Math.hypot(...p.dir)).toBeCloseTo(1, 12);
        expect(p.dir[0]).toBeGreaterThanOrEqual(Math.min(corner[0], far[0]) - 1e-12);
        expect(p.dir[0]).toBeLessThanOrEqual(Math.max(corner[0], far[0]) + 1e-12);
        expect(p.height).toBeGreaterThan(0);
        expect(p.yaw).toBeGreaterThanOrEqual(0);
        expect(p.yaw).toBeLessThan(1);
        expect(p.rank).toBeGreaterThanOrEqual(0);
        expect(p.rank).toBeLessThan(1);
      }
    }
  });
});
