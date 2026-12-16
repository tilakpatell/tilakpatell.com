import { describe, expect, it } from 'vitest';
import { fft2 } from './fft.js';
import { STOCKHAM_FRAGMENT, passes, stockham2, stockhamTexel } from './stockham.js';

const rand = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296 - 0.5;
};

describe('stockham: the FFT as the GPU runs it, one texel at a time', () => {
  it('passes: log2 n along x, then log2 n along y, each with its sub-transform size', () => {
    expect(passes(8)).toEqual([
      { axis: 0, size: 2 }, { axis: 0, size: 4 }, { axis: 0, size: 8 },
      { axis: 1, size: 2 }, { axis: 1, size: 4 }, { axis: 1, size: 8 },
    ]);
  });

  it('stockham2 gives what fft2 gives, forward and inverse, two complex fields at once (a texel’s four channels)', () => {
    const r = rand(3);
    for (const n of [4, 16, 32]) {
      for (const sign of [-1, 1]) {
        const texels = Float64Array.from({ length: n * n * 4 }, r);
        const out = stockham2(texels, n, sign);
        for (const pair of [0, 2]) {
          const re = new Float64Array(n * n), im = new Float64Array(n * n);
          for (let i = 0; i < n * n; i++) { re[i] = texels[4 * i + pair]; im[i] = texels[4 * i + pair + 1]; }
          fft2(re, im, n, sign);
          for (let i = 0; i < n * n; i++) {
            expect(out[4 * i + pair]).toBeCloseTo(re[i], 9);
            expect(out[4 * i + pair + 1]).toBeCloseTo(im[i], 9);
          }
        }
      }
    }
  });

  it('stockhamTexel reads only its two inputs: an even and an odd half a row apart', () => {
    const reads = [];
    const read = (x, y) => { reads.push([x, y]); return [1, 0, 0, 0]; };
    stockhamTexel(read, 5, 2, 8, { axis: 0, size: 4 }, 1);
    expect(reads).toEqual([[3, 2], [7, 2]]);
  });

  it('the fragment shader is the same formula, with its uniforms named', () => {
    for (const name of ['uInput', 'uSize', 'uSubtransform', 'uAxis', 'uSign']) expect(STOCKHAM_FRAGMENT).toContain(name);
    expect(STOCKHAM_FRAGMENT).toContain('floor(index/uSubtransform)*(uSubtransform*.5)+mod(index,uSubtransform*.5)');
  });
});
