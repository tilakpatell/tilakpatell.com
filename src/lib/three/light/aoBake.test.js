import { describe, expect, it } from 'vitest';
import { LIFT_CAP, aoLevel, bakeOcclusion, multiBounce } from './aoBake';

// a UV sphere: its corners, outward normals and triangles counter-clockwise from outside
function sphere(r = 1, rows = 12, cols = 24, at = [0, 0, 0]) {
  const pts = [];
  const nrm = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const th = (j / rows) * Math.PI;
      const ph = (i / cols) * 2 * Math.PI;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      nrm.push(...n);
      pts.push(at[0] + r * n[0], at[1] + r * n[1], at[2] + r * n[2]);
    }
  const idx = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + cols + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { pts, nrm, idx };
}
// a square at height y facing up (+y), counter-clockwise seen from above
const plate = (y, s) => [-s, y, -s, -s, y, s, s, y, s, -s, y, -s, s, y, s, s, y, -s];
const trisOf = ({ pts, idx }) => idx.flatMap((k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]]);

describe('bakeOcclusion', () => {
  it('finds a sphere alone open everywhere', () => {
    const s = sphere();
    const occ = bakeOcclusion({ tris: Float32Array.from(trisOf(s)), points: Float32Array.from(s.pts), normals: Float32Array.from(s.nrm), rays: 32, reach: 0.2 });
    expect(Math.max(...occ)).toBe(0);
  });
  it('shuts a point under a plate over it, and leaves the side away from it open', () => {
    const tris = Float32Array.from(plate(0.05, 1));
    const occ = bakeOcclusion({ tris, points: Float32Array.from([0, 0, 0, 0, 0, 0]), normals: Float32Array.from([0, -1, 0, 0, 1, 0]), rays: 64, reach: 1 });
    // (facing down, away from it: open; facing up at its back: let through, as hidden)
    expect(occ[0]).toBe(0);
    expect(occ[1]).toBe(0);
  });
  it('shuts a point whose way out meets a front face', () => {
    // the plate turned to face down at the point below it
    const p = plate(0.05, 1);
    const down = Float32Array.from([...p.slice(0, 3), ...p.slice(6, 9), ...p.slice(3, 6), ...p.slice(9, 12), ...p.slice(15, 18), ...p.slice(12, 15)]);
    const occ = bakeOcclusion({ tris: down, points: Float32Array.from([0, 0, 0]), normals: Float32Array.from([0, 1, 0]), rays: 64, reach: 1 });
    expect(occ[0]).toBeGreaterThan(0.85);
  });
  it('lets a corner hidden inside a closed shell through (back faces)', () => {
    const shell = sphere(1);
    const occ = bakeOcclusion({ tris: Float32Array.from(trisOf(shell)), points: Float32Array.from([0, 0.5, 0]), normals: Float32Array.from([0, 1, 0]), rays: 32, reach: 2 });
    expect(occ[0]).toBe(0);
  });
  it('darkens the crease where a ball sits on a floor', () => {
    const ball = sphere(0.3, 12, 24, [0, 0.3, 0]);
    const floor = plate(0, 3);
    const tris = Float32Array.from([...trisOf(ball), ...floor]);
    // the ball's lowest ring, its normals leaning down to the floor, against its top
    const low = [0.29, 0.05, 0, 0.9, -0.42, 0];
    const top = [0, 0.6, 0, 0, 1, 0];
    const occ = bakeOcclusion({ tris, points: Float32Array.from([...low.slice(0, 3), ...top.slice(0, 3)]), normals: Float32Array.from([...low.slice(3), ...top.slice(3)]), rays: 64, reach: 0.5 });
    expect(occ[0]).toBeGreaterThan(0.3);
    expect(occ[1]).toBe(0);
  });
});

describe('multiBounce', () => {
  it('is 0 shut and about 1 open, for any albedo', () => {
    for (const a of [0, 0.3, 0.5, 0.9, 1]) {
      expect(multiBounce(0, a)).toBe(0);
      expect(multiBounce(1, a)).toBeCloseTo(1, 3);
    }
  });
  it('grows as the crease opens, and gives back more off brighter walls', () => {
    for (const a of [0, 0.5, 1]) {
      let last = -1;
      for (let o = 0; o <= 1.0001; o += 0.05) {
        const v = multiBounce(o, a);
        expect(v).toBeGreaterThanOrEqual(last);
        last = v;
      }
    }
    expect(multiBounce(0.5, 0.9)).toBeGreaterThan(multiBounce(0.5, 0.1));
  });
});

describe('aoLevel', () => {
  const quad = { positions: Float32Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), index: Uint16Array.from([0, 1, 2, 0, 2, 3]) };
  it('raises nothing on an open model', () => {
    const r = aoLevel({ ...quad, occlusion: new Float32Array(4) });
    expect(r.lift).toBeCloseTo(1, 3);
  });
  it('raises the ambient by the mean it takes away, and no more than the cap', () => {
    const half = aoLevel({ ...quad, occlusion: Float32Array.from([0.3, 0.3, 0.3, 0.3]) });
    expect(half.lift).toBeCloseTo(1 / multiBounce(0.7), 6);
    const shut = aoLevel({ ...quad, occlusion: Float32Array.from([1, 1, 1, 1]) });
    expect(shut.lift).toBe(LIFT_CAP);
  });
});
