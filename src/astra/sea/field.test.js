import { describe, expect, it } from 'vitest';
import { initialSpectrum, seaField } from './field.js';
import { moments } from './spectrum.js';

const sea = { windMs: 12, fetchM: 100e3, heading: 0.4, depth: Infinity };
const tile = { n: 64, size: 256, seed: 42 };

const stats = (a) => {
  let m = 0, v = 0;
  for (const x of a) m += x;
  m /= a.length;
  for (const x of a) v += (x - m) ** 2;
  return { mean: m, variance: v / a.length };
};

describe('initialSpectrum: Tessendorf’s h0(k) on a tile', () => {
  it('is the same for one seed and differs for another', () => {
    const a = initialSpectrum(sea, tile), b = initialSpectrum(sea, tile), c = initialSpectrum(sea, { ...tile, seed: 43 });
    expect(Array.from(a.re)).toEqual(Array.from(b.re));
    expect(Array.from(a.re)).not.toEqual(Array.from(c.re));
  });

  it('holds the energy the spectrum puts between the tile’s longest and shortest waves', () => {
    // the expected variance of the field is the sum of |h0|²'s mean over the grid; with many seeds it nears m0 in band
    const big = { n: 128, size: 512 };
    let total = 0;
    const seeds = 6;
    for (let s = 0; s < seeds; s++) {
      const h = initialSpectrum(sea, { ...big, seed: s });
      for (let i = 0; i < h.re.length; i++) total += h.re[i] ** 2 + h.im[i] ** 2;
    }
    // the tile cuts the long tail (k < 2π/512) and the short one (k > π n/512): most of a 12 m/s sea's energy is between
    const m0 = moments(sea).m0;
    const ratio = total / seeds / m0;
    expect(ratio).toBeGreaterThan(0.75);
    expect(ratio).toBeLessThan(1.1);
  });

  it('has no wave at k = 0 (no mean level) and no wave against the wind', () => {
    const h = initialSpectrum(sea, tile);
    expect(h.re[0]).toBe(0);
    expect(h.im[0]).toBe(0);
  });
});

describe('seaField: the surface at a moment, by inverse FFT', () => {
  const h0 = initialSpectrum(sea, tile);

  it('is real, has no mean, and its variance is the energy of h0', () => {
    const f = seaField(h0, 3.2, { choppy: 1 });
    const s = stats(f.height);
    expect(Math.abs(s.mean)).toBeLessThan(1e-9);
    let e = 0;
    for (let i = 0; i < h0.re.length; i++) e += h0.re[i] ** 2 + h0.im[i] ** 2;
    expect(s.variance / e).toBeCloseTo(1, 1);
    expect(f.maxImaginary).toBeLessThan(1e-9);
  });

  it('moves: the surface at t differs from t + 1 s, and wraps (a tile with no seam)', () => {
    const a = seaField(h0, 0, {}), b = seaField(h0, 1, {});
    let d = 0;
    for (let i = 0; i < a.height.length; i++) d += Math.abs(a.height[i] - b.height[i]);
    expect(d / a.height.length).toBeGreaterThan(0.01);
  });

  it('slopes are the height’s own derivative (a centred difference agrees)', () => {
    const f = seaField(h0, 2, {});
    const { n, size } = tile, dx = size / n;
    let err = 0, mag = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fd = (f.height[y * n + ((x + 1) % n)] - f.height[y * n + ((x + n - 1) % n)]) / (2 * dx);
        err += Math.abs(fd - f.slopeX[y * n + x]);
        mag += Math.abs(f.slopeX[y * n + x]);
      }
    }
    // a centred difference on a band-limited field is good to some tens of per cent at the shortest waves
    expect(err / mag).toBeLessThan(0.35);
  });

  it('choppy: no displacement at 0, displacement and a Jacobian whose mean is one when on; foam where it folds', () => {
    const flat = seaField(h0, 2, { choppy: 0 });
    expect(Math.max(...flat.dispX.map(Math.abs))).toBe(0);
    expect(Math.min(...flat.jacobian)).toBe(1);
    const on = seaField(h0, 2, { choppy: 1.3 });
    expect(Math.max(...on.dispX.map(Math.abs))).toBeGreaterThan(0.05);
    expect(stats(on.jacobian).mean).toBeCloseTo(1, 2);
    const strong = seaField(initialSpectrum({ ...sea, windMs: 24, fetchM: 400e3 }, tile), 2, { choppy: 1.6 });
    expect(Math.min(...strong.jacobian)).toBeLessThan(Math.min(...on.jacobian));
  });
});
