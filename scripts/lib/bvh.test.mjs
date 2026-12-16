import { describe, expect, it } from 'vitest';
import { buildBvh, nearest, occluded } from './bvh.mjs';

// a seeded scatter of small triangles in a unit box
function scatter(n, seed = 1) {
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const tris = new Float32Array(9 * n);
  for (let i = 0; i < n; i++) {
    const c = [r(), r(), r()];
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) tris[9 * i + 3 * k + a] = c[a] + (r() - 0.5) * 0.1;
  }
  return { tris, r };
}

// every triangle, one by one
function brute(tris, o, d, tMax = Infinity) {
  let best = null;
  for (let i = 0; i < tris.length / 9; i++) {
    const one = buildBvh(tris.slice(9 * i, 9 * i + 9));
    const h = nearest(one, o, d, best ? best.t : tMax);
    if (h) best = { ...h, tri: i };
  }
  return best;
}

describe('the bvh', () => {
  it('finds a single triangle where the ray crosses it, with its barycentric weights', () => {
    const bvh = buildBvh(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]));
    const h = nearest(bvh, [0.25, 0.5, 1], [0, 0, -1]);
    expect(h.t).toBeCloseTo(1, 6);
    expect(h.u).toBeCloseTo(0.25, 6);
    expect(h.v).toBeCloseTo(0.5, 6);
    expect(nearest(bvh, [0.8, 0.8, 1], [0, 0, -1])).toBeNull();
    expect(nearest(bvh, [0.25, 0.5, 1], [0, 0, -1], 0.5)).toBeNull();
  });

  it('gives the nearest hit a brute force does, over many triangles and rays', () => {
    const { tris, r } = scatter(400, 7);
    const bvh = buildBvh(tris);
    let hits = 0;
    for (let k = 0; k < 150; k++) {
      const o = [r() * 1.4 - 0.2, r() * 1.4 - 0.2, -0.5];
      const d = [r() - 0.5, r() - 0.5, 1];
      const l = Math.hypot(...d);
      const dir = d.map((x) => x / l);
      const a = nearest(bvh, o, dir);
      const b = brute(tris, o, dir);
      if (b) hits++;
      if (!b) expect(a).toBeNull();
      else {
        expect(a.tri).toBe(b.tri);
        expect(a.t).toBeCloseTo(b.t, 5);
      }
      expect(occluded(bvh, o, dir)).toBe(Boolean(b));
    }
    expect(hits).toBeGreaterThan(10);
  });

  it('keeps every triangle once in its leaves', () => {
    const { tris } = scatter(1000, 3);
    const { order } = buildBvh(tris);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 1000 }, (_, i) => i));
  });
});
