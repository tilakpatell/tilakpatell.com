import { describe, expect, it } from 'vitest';
import { fft, fft2 } from './fft.js';

const naive = (re, im, sign) => {
  const n = re.length, oRe = new Float64Array(n), oIm = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      const a = (sign * 2 * Math.PI * j * k) / n;
      oRe[k] += re[j] * Math.cos(a) - im[j] * Math.sin(a);
      oIm[k] += re[j] * Math.sin(a) + im[j] * Math.cos(a);
    }
  }
  return [oRe, oIm];
};

const rand = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296 - 0.5;
};

describe('fft: radix-2, in place', () => {
  it('matches the direct sum, forward and inverse', () => {
    const r = rand(7);
    for (const n of [1, 2, 8, 64]) {
      const re = Float64Array.from({ length: n }, r), im = Float64Array.from({ length: n }, r);
      for (const sign of [-1, 1]) {
        const [eRe, eIm] = naive(re, im, sign);
        const a = Float64Array.from(re), b = Float64Array.from(im);
        fft(a, b, sign);
        for (let k = 0; k < n; k++) {
          expect(a[k]).toBeCloseTo(eRe[k], 9);
          expect(b[k]).toBeCloseTo(eIm[k], 9);
        }
      }
    }
  });

  it('refuses a length that is not a power of two', () => {
    expect(() => fft(new Float64Array(6), new Float64Array(6), 1)).toThrow();
  });

  it('fft2: forward then inverse gives the field back, n² times', () => {
    const r = rand(11), n = 16;
    const re = Float64Array.from({ length: n * n }, r), im = Float64Array.from({ length: n * n }, r);
    const a = Float64Array.from(re), b = Float64Array.from(im);
    fft2(a, b, n, -1);
    fft2(a, b, n, 1);
    for (let i = 0; i < n * n; i++) {
      expect(a[i] / (n * n)).toBeCloseTo(re[i], 10);
      expect(b[i] / (n * n)).toBeCloseTo(im[i], 10);
    }
  });

  it('fft2: one plane wave lands in one bin', () => {
    const n = 16, kx = 3, ky = 5;
    const re = new Float64Array(n * n), im = new Float64Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) re[y * n + x] = Math.cos((2 * Math.PI * (kx * x + ky * y)) / n);
    fft2(re, im, n, -1);
    const mag = (i) => Math.hypot(re[i], im[i]);
    expect(mag(ky * n + kx)).toBeCloseTo((n * n) / 2, 8);
    expect(mag((n - ky) * n + (n - kx))).toBeCloseTo((n * n) / 2, 8);
    let rest = 0;
    for (let i = 0; i < n * n; i++) if (i !== ky * n + kx && i !== (n - ky) * n + (n - kx)) rest += mag(i);
    expect(rest).toBeLessThan(1e-8);
  });
});
