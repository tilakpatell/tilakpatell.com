import { describe, expect, it } from 'vitest';
import { PERIOD, TILING, hexTaps, tileSize, triplanar, tilingGLSL } from './tiling.js';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

describe('hex tiling: a scan laid with no tile seen', () => {
  it('blends three taps whose weights are shares summing to one, everywhere', () => {
    for (let k = 0; k < 500; k += 1) {
      const u = Math.sin(k * 12.9898) * 137.1, v = Math.cos(k * 78.233) * 91.7;
      const t = hexTaps(u, v, 7);
      expect(t.length).toBe(3);
      for (const x of t) expect(x.w).toBeGreaterThanOrEqual(0);
      expect(t.reduce((a, x) => a + x.w, 0)).toBeCloseTo(1, 9);
    }
  });
  it('is continuous: a step of a thousandth of a tile changes no weight by more than two hundredths', () => {
    for (let k = 0; k < 300; k += 1) {
      const u = k * 0.0371 + 0.13, v = k * 0.0213 + 0.71;
      const a = hexTaps(u, v, 3), b = hexTaps(u + 0.001, v + 0.0007, 3);
      // the same three cells, or one whose weight is near nothing either side
      const byCell = (t) => Object.fromEntries(t.map((x) => [x.cell.join(), x.w]));
      const A = byCell(a), B = byCell(b);
      for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) expect(Math.abs((A[key] ?? 0) - (B[key] ?? 0))).toBeLessThan(0.02);
    }
  });
  it('turns and moves each cell’s copy by its own seed, the same for everyone, and differently from its neighbour', () => {
    const a = hexTaps(4.2, 9.1, 11), b = hexTaps(4.2, 9.1, 11);
    expect(a).toEqual(b);
    const angles = new Set(a.map((x) => x.angle.toFixed(6)));
    expect(angles.size).toBe(3);
    // another world's seed turns them otherwise
    expect(hexTaps(4.2, 9.1, 12).map((x) => x.angle)).not.toEqual(a.map((x) => x.angle));
  });
  it('the place a tap reads is the point turned about its cell’s centre and moved: the scan is not stretched', () => {
    for (const x of hexTaps(2.3, -5.6, 5)) {
      const [du, dv] = [2.3 - x.centre[0], -5.6 - x.centre[1]];
      const [su, sv] = [x.uv[0] - x.offset[0] - x.centre[0], x.uv[1] - x.offset[1] - x.centre[1]];
      // a turn keeps lengths
      expect(near(Math.hypot(du, dv), Math.hypot(su, sv), 1e-9)).toBe(true);
    }
  });
});

describe('triplanar: three projections weighted by the surface’s facing', () => {
  it('weights sum to one; a level ground reads its top plane alone, a cliff its two side planes, never the top', () => {
    const sum = (w) => w[0] + w[1] + w[2];
    for (const n of [[0, 1, 0], [1, 0, 0], [0.6, 0.64, 0.48], [-0.2, -0.9, 0.38]]) expect(sum(triplanar(n))).toBeCloseTo(1, 9);
    expect(triplanar([0, 1, 0])).toEqual([0, 1, 0]);
    const cliff = triplanar([0.8, 0.02, 0.6]);
    expect(cliff[1]).toBe(0);
    expect(cliff[0]).toBeGreaterThan(cliff[2]);
  });
  it('drops a plane that would be stretched past the dead zone, so at most two show on most faces', () => {
    const w = triplanar([0.95, 0.25, 0.19]);
    expect(w.filter((x) => x > 0).length).toBeLessThanOrEqual(2);
  });
});

describe('the wrap: every scan’s size divides the period the engine wraps the ground’s coordinates at', () => {
  it('snaps a scan’s published size to the nearest that divides 4096 m, within a few per cent', () => {
    expect(PERIOD).toBe(4096);
    for (const s of [2, 2.7, 3, 3.94, 0.6, 12.5]) {
      const t = tileSize(s);
      expect(near(PERIOD / t, Math.round(PERIOD / t), 1e-6)).toBe(true);
      expect(Math.abs(t / s - 1)).toBeLessThan(0.01);
    }
  });
});

describe('the GLSL twin', () => {
  it('carries the same numbers, its own names, and no reserved word', () => {
    for (const v of Object.values(TILING)) expect(tilingGLSL).toContain(String(v));
    expect(tilingGLSL).toMatch(/vec4 gsHexSample\(/);
    expect(tilingGLSL).toMatch(/vec3 gsTriplanar\(/);
    for (const [, name] of tilingGLSL.matchAll(/^\s*(?:float|vec2|vec3|vec4|void|mat2)\s+(\w+)\(/gm)) expect(name.startsWith('gs')).toBe(true);
    expect(tilingGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});
