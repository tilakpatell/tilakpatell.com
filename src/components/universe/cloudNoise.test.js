import { describe, expect, it } from 'vitest';
import { CLOUD_GRAIN, bakeCloudNoise } from './cloudNoise';

const at = (g, n, x, y, z) => g[(((z % n) + n) % n) * n * n + (((y % n) + n) % n) * n + (((x % n) + n) % n)];

describe('the cloud’s grain', () => {
  const n = 16;
  const g = bakeCloudNoise(n);

  it('is a cube of bytes, the same every time for a seed', () => {
    expect(g).toBeInstanceOf(Uint8Array);
    expect(g.length).toBe(n * n * n);
    expect(bakeCloudNoise(n)).toEqual(g);
    expect(bakeCloudNoise(n, { seed: 8 })).not.toEqual(g);
  });

  it('uses the range: billows and gaps both', () => {
    let lo = 255;
    let hi = 0;
    for (const v of g) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeLessThan(70);
    expect(hi).toBeGreaterThan(185);
  });

  it('tiles: across each face it steps no more than it does inside', () => {
    // (the largest step between neighbours inside the cube, and across its wrap on each axis)
    let inside = 0;
    let across = 0;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++)
        for (let c = 0; c < n; c++) {
          const v = at(g, n, a, b, c);
          const steps = [at(g, n, a + 1, b, c), at(g, n, a, b + 1, c), at(g, n, a, b, c + 1)].map((w) => Math.abs(w - v));
          const wraps = a === n - 1 || b === n - 1 || c === n - 1;
          for (const s of steps) {
            if (wraps) across = Math.max(across, s);
            else inside = Math.max(inside, s);
          }
        }
    expect(across).toBeLessThanOrEqual(inside * 1.25 + 2);
  });

  it('is baked at the size the show draws, quickly', () => {
    expect(CLOUD_GRAIN).toBe(32);
    const t0 = performance.now();
    bakeCloudNoise(CLOUD_GRAIN);
    expect(performance.now() - t0).toBeLessThan(400);
  });
});
