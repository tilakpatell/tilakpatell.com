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

describe('scatterCell, for the engine’s plant pass', async () => {
  const { scatterCell, plantLevel, KIND_NAMES } = await import('./scatter.js');
  const { spacing, groundAt, latticeDir } = await import('../planet/lattice.js');
  const { faceOf } = await import('../planet/cubeface.js');
  const R = WORLD.radiusKm * 1000;
  const world = { R, seed: WORLD.seed, heightFn: (d) => heightFn(d), hmin: -3000, hmax: 200 };
  const L = plantLevel(R);
  const M = 32 * 2 ** L;
  const at = (lat, lon) => {
    const f = faceOf([Math.cos(lat * deg) * Math.cos(lon * deg), Math.sin(lat * deg), Math.cos(lat * deg) * Math.sin(lon * deg)]);
    return [f.face, Math.floor(((f.s + 1) / 2) * M), Math.floor(((f.t + 1) / 2) * M)];
  };

  it('names its level by spacing: the lattice level nearest 8 m', () => {
    expect(Math.abs(spacing(R, L) - 8)).toBeLessThan(Math.abs(spacing(R, L + 1) - 8));
    expect(Math.abs(spacing(R, L) - 8)).toBeLessThan(Math.abs(spacing(R, L - 1) - 8));
    expect(spacing(1.7e6, plantLevel(1.7e6))).toBeGreaterThan(5);
    expect(spacing(1.7e6, plantLevel(1.7e6))).toBeLessThan(12);
  });

  it('hands typed arrays a worker can move, relative to the cell’s centre, each plant on the ground', () => {
    const [f, X, Y] = at(62, 30);
    const c = scatterCell(world, life, f, L, X, Y);
    expect(c.count).toBeGreaterThan(0);
    for (const k of ['positions', 'species', 'scale', 'crown', 'yaw', 'rank', 'id', 'centre']) expect(ArrayBuffer.isView(c[k])).toBe(true);
    expect(c.positions.length).toBe(3 * c.count);
    expect(c.centre).toBeInstanceOf(Float64Array);
    for (let n = 0; n < c.count; n++) {
      const p = [c.centre[0] + c.positions[3 * n], c.centre[1] + c.positions[3 * n + 1], c.centre[2] + c.positions[3 * n + 2]];
      const r = Math.hypot(...p), dir = p.map((v) => v / r);
      expect(Math.abs(r - (R + groundAt(world, dir)))).toBeLessThan(0.01);   // seated on the finest triangles
      expect(Math.hypot(c.positions[3 * n], c.positions[3 * n + 1], c.positions[3 * n + 2])).toBeLessThan(spacing(R, L) * 1.5);
      expect(KIND_NAMES[c.species[n]]).toBeDefined();
    }
    const d = latticeDir(f, L, X + 0.5, Y + 0.5);
    expect(Math.hypot(c.centre[0] - d[0] * R, c.centre[1] - d[1] * R, c.centre[2] - d[2] * R)).toBeLessThan(300);
  });

  it('seats on the engine’s own ground when it hands one (heights it has cached), else on groundAt', () => {
    const [f, X, Y] = at(62, 30);
    const flat = scatterCell(world, life, f, L, X, Y, () => 0);
    const seated = scatterCell(world, life, f, L, X, Y);
    expect(flat.count).toBe(seated.count);
    for (let n = 0; n < flat.count; n++) {
      const p = [flat.centre[0] + flat.positions[3 * n], flat.centre[1] + flat.positions[3 * n + 1], flat.centre[2] + flat.positions[3 * n + 2]];
      expect(Math.abs(Math.hypot(...p) - R)).toBeLessThan(0.01);
    }
  });

  it('is the same cell whoever asks', () => {
    const [f, X, Y] = at(46, 30);
    const a = scatterCell(world, life, f, L, X, Y);
    scatterCell(world, life, f, L, X + 7, Y - 3);
    const b = scatterCell(world, life, f, L, X, Y);
    expect(Array.from(b.id)).toEqual(Array.from(a.id));
    expect(Array.from(b.positions)).toEqual(Array.from(a.positions));
  });
});
