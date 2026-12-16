import { describe, expect, it } from 'vitest';
import { FINEST, N, groundAt, groundHit, latticeDir, maxLevel, pointAt, spacing } from './lattice.js';
import { testWorld } from './fixtures/world.js';

describe('the canonical ground', () => {
  it('reaches points at most FINEST apart at its finest level, on any size of world', () => {
    for (const R of [15e3, 1.7e6, 6e6, 7e7]) {
      const L = maxLevel(R);
      expect(spacing(R, L)).toBeLessThanOrEqual(FINEST);
      expect(spacing(R, L - 1)).toBeGreaterThan(FINEST);
    }
    expect(maxLevel(6e6)).toBe(21);
  });

  it('stands on the lattice: at a finest point, groundAt is that point\'s height', () => {
    const w = testWorld(6e6), L = maxLevel(w.R), M = N * 2 ** L, p = [0, 0, 0];
    for (let k = 0; k < 20; k++) {
      const face = k % 6, X = Math.floor(M * (0.1 + 0.04 * k)), Y = Math.floor(M * (0.9 - 0.035 * k));
      const h = pointAt(w, face, L, X, Y, p);
      expect(Math.abs(groundAt(w, latticeDir(face, L, X, Y)) - h)).toBeLessThan(1e-6);
    }
  });

  it('is a surface of triangles: continuous, and between its corners\' heights', () => {
    const w = testWorld(6e6), L = maxLevel(w.R), M = N * 2 ** L;
    const X = M / 2 + 12345, Y = M / 2 - 777;
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([dx, dy]) => pointAt(w, 4, L, X + dx, Y + dy));
    let last = null;
    // walk across the cell and its cut, a step a hundredth of a cell
    for (let q = 0; q <= 100; q++) {
      const s = (2 * (X + q / 100) - M) / M, t = (2 * (Y + 0.3 + (q / 100) * 0.4) - M) / M;
      const dir = latticeDir(4, 0, 0, 0); // overwritten below
      const a = Math.tan((s * Math.PI) / 4), b = Math.tan((t * Math.PI) / 4), l = Math.hypot(a, b, 1);
      dir[0] = a / l; dir[1] = b / l; dir[2] = 1 / l;
      const h = groundAt(w, dir);
      expect(h).toBeGreaterThanOrEqual(Math.min(...corners) - 1e-6);
      expect(h).toBeLessThanOrEqual(Math.max(...corners) + 1e-6);
      if (last !== null) expect(Math.abs(h - last)).toBeLessThan(0.01);
      last = h;
    }
  });

  it('gives the triangle\'s outward normal, and the same answer every time', () => {
    const w = testWorld(6e6), dir = latticeDir(2, 3, 100, 50);
    const a = groundHit(w, dir), h = a.h, n = [...a.normal];
    expect(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]).toBeGreaterThan(0.5);
    expect(groundHit(w, dir).h).toBe(h);
  });
});
