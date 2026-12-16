import { describe, expect, it } from 'vitest';
import { gridOf } from './city.js';
import { districtAt, hubAt } from './districts.js';
import { unit } from './hash.js';
import { COVER, HEIGHT, KIT, MARGIN, SCALE, fitOn, heroesNear, heroesOn, matrixOf } from './kit.js';
import { cubePoint } from './lattice.js';
import { nearDistricts, packNear } from './pack.js';

const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
// The footprint a fit takes in the grid's axes.
const footprint = (fit) => { const c = Math.abs(Math.round(Math.cos(fit.yaw))), s = Math.abs(Math.round(Math.sin(fit.yaw))); return [(c * fit.model.w + s * fit.model.d) * fit.scale, (s * fit.model.w + c * fit.model.d) * fit.scale]; };

describe('the street kit', () => {
  it('fits a model on a run only where it stands inside it at near its own size', () => {
    for (let k = 0; k < 200; k++) {
      const width = 8 + 120 * unit(k, 1, 3), depth = 8 + 120 * unit(k, 2, 3), kind = ['old', 'mid', 'high', 'core', 'low'][k % 5];
      const fit = fitOn(width, depth, -Math.PI / 2, kind, unit(k, 3, 3));
      if (!fit) continue;
      expect(fit.model.kinds).toContain(kind);
      expect(fit.scale).toBeGreaterThanOrEqual(SCALE[0]);
      expect(fit.scale).toBeLessThanOrEqual(SCALE[1]);
      const [along, across] = footprint(fit);
      expect(along).toBeLessThanOrEqual(width - 2 * MARGIN + 1e-9);
      expect(across).toBeLessThanOrEqual(depth - MARGIN + 1e-9);
      expect(along * across).toBeGreaterThanOrEqual(COVER * width * depth - 1e-9);
    }
    expect(fitOn(5, 5, 0, 'mid', 0.5)).toBe(null);
    expect(fitOn(500, 500, 0, 'park', 0.5)).toBe(null);
    // Nor where it would stand alone in a yard.
    expect(fitOn(400, 400, 0, 'mid', 0.5)).toBe(null);
  });

  it('keeps the skyline: a model stands only in place of lots near its own height', () => {
    for (let k = 0; k < 300; k++) {
      const height = 5 + 300 * unit(k, 4, 3), kind = ['old', 'mid', 'high', 'core'][k % 4];
      const fit = fitOn(30 + 80 * unit(k, 5, 3), 30 + 80 * unit(k, 6, 3), -Math.PI / 2, kind, unit(k, 7, 3), KIT, false, height);
      if (!fit) continue;
      expect(fit.model.h * fit.scale).toBeGreaterThanOrEqual(HEIGHT[0] * height - 1e-9);
      expect(fit.model.h * fit.scale).toBeLessThanOrEqual(HEIGHT[1] * height + 1e-9);
    }
    // A tower turns to fit a lot deeper than it is wide, where facing the street it would not.
    const tower = KIT.find((m) => m.turns === 4 && m.w < m.d);
    expect(fitOn(tower.d + 3, tower.w + 2, -Math.PI / 2, tower.kinds[0], 0, [tower])).not.toBe(null);
  });

  it('turns a model so its street face looks at the street', () => {
    for (const model of KIT) {
      const side = Math.max(model.w, model.d) + 4, fit = fitOn(side, side, -Math.PI / 2, model.kinds[0], 0, [model], model.whole);
      // The front, turned by the yaw, looks south (the row's street).
      expect(Math.cos(model.front + fit.yaw)).toBeCloseTo(0, 9);
      expect(Math.sin(model.front + fit.yaw)).toBeCloseTo(-1, 9);
    }
  });

  it('takes the file\'s frame (y up, front to +z) to the city\'s (z up, front to -y), turned and scaled', () => {
    const m = matrixOf(10, 20, 0, 2);
    expect(apply(m, [0, 1, 0])).toEqual([10, 20, 2]);
    expect(apply(m, [0, 0, 1]).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([10, 18, 0]);
    expect(apply(m, [1, 0, 0])).toEqual([12, 20, 0]);
    const t = matrixOf(0, 0, Math.PI / 2, 1);
    expect(apply(t, [1, 0, 0]).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([0, 1, 0]);
  });

  it('stands models on runs of touching lots in one row, each lot under one model at most', () => {
    const lots = [0, 1, 2, 3, 4, 5].map((k) => ({ x0: k * 9, y0: 0, width: 9, depth: 30, id: 1000 + k })).concat([0, 1, 2].map((k) => ({ x0: k * 18, y0: 30, width: 18, depth: 30, id: 2000 + k })));
    const heroes = heroesOn({ p: 100, q: 200, lots }, 'mid');
    expect(heroes.length).toBeGreaterThan(0);
    const used = heroes.flatMap((h) => h.lots);
    expect(new Set(used).size).toBe(used.length);
    for (const h of heroes) {
      const run = lots.filter((l) => h.lots.includes(l.id)), x0 = Math.min(...run.map((l) => l.x0)) + 100, x1 = Math.max(...run.map((l) => l.x0 + l.width)) + 100, y0 = run[0].y0 + 200;
      const [along, across] = footprint(h);
      expect(h.x - along / 2).toBeGreaterThanOrEqual(x0 - 1e-9);
      expect(h.x + along / 2).toBeLessThanOrEqual(x1 + 1e-9);
      expect(h.y - across / 2).toBeGreaterThanOrEqual(y0 - 1e-9);
      expect(h.y + across / 2).toBeLessThanOrEqual(y0 + run[0].depth + 1e-9);
    }
  });

  it('finds the kit round a visitor, and the walk leaves its lots out', () => {
    const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1, levels: 0 }, 6120);
    let eye = null;
    for (let i = 3; i < 60 && !eye; i++) for (let j = 3; j < 60 && !eye; j++) {
      const h = hubAt(cubePoint(5, i, j, g.ns), g);
      if (!h) continue;
      for (let k = 0; k < 400 && !eye; k++) { const d = h.direction.map((x, n) => x + (unit(k, n, 5) - 0.5) * 0.008), l = Math.hypot(...d), at = districtAt(d.map((x) => x / l), g).district; if (at.kind === 'mid' && at.pattern) eye = at.centre; }
    }
    const near = nearDistricts(g, eye, 4, districtAt), reach = 500;
    const { heroes, skip } = heroesNear(near, g, { reach });
    expect(heroes.length).toBeGreaterThan(20);
    for (const h of heroes) {
      expect(Math.hypot(h.matrix[12], h.matrix[13])).toBeLessThanOrEqual(reach);
      for (const id of h.lots) expect(skip.get(near.find((n, k) => k === h.district).district.id).has(id)).toBe(true);
    }
    const whole = packNear(near, g), less = packNear(near, g, undefined, skip);
    const left = [...skip.values()].reduce((n, s) => n + s.size, 0);
    expect(whole.count - less.count).toBeGreaterThanOrEqual(left);
  });
});
