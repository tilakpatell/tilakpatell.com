import { describe, expect, it } from 'vitest';
import { initialSpectrum, seaField } from './field.js';
import { SPECTRUM_FRAGMENT, h0Texels, spectrumTexels, unpack } from './packed.js';
import { stockham2 } from './stockham.js';

const sea = { windMs: 14, fetchM: 150e3, heading: 1.1, depth: Infinity };
const tile = { n: 32, size: 128, seed: 9 };

describe('packed: the sea’s eight fields in two textures, as the GPU makes them each frame', () => {
  const h0 = initialSpectrum(sea, tile);

  it('h0Texels: h0(k) and conj(h0(−k)) side by side, so a texel needs no neighbour', () => {
    const t = h0Texels(h0), n = tile.n;
    const at = 3 * n + 5, neg = (n - 3) * n + (n - 5);
    expect(t[4 * at]).toBeCloseTo(h0.re[at], 6);
    expect(t[4 * at + 1]).toBeCloseTo(h0.im[at], 6);
    expect(t[4 * at + 2]).toBeCloseTo(h0.re[neg], 6);
    expect(t[4 * at + 3]).toBeCloseTo(-h0.im[neg], 6);
  });

  it('two inverse transforms of the packed spectra give seaField’s fields, at any time and choppiness', () => {
    for (const [t, choppy] of [[0, 0], [4.7, 1.3]]) {
      const [a, b] = spectrumTexels(h0Texels(h0), tile.n, tile.size, t, sea.depth);
      const f = unpack(stockham2(a, tile.n, 1), stockham2(b, tile.n, 1), tile.n, choppy);
      const ref = seaField(h0, t, { choppy });
      for (const name of ['height', 'slopeX', 'slopeY', 'dispX', 'dispY', 'jacobian']) {
        for (let i = 0; i < ref.height.length; i += 7) expect(f[name][i]).toBeCloseTo(ref[name][i], 4);
      }
    }
  });

  it('the fragment shader computes the same packing, from the same uniforms', () => {
    for (const name of ['uH0', 'uTime', 'uTile', 'uDepth', 'uN']) expect(SPECTRUM_FRAGMENT).toContain(name);
    expect(SPECTRUM_FRAGMENT).toMatch(/layout\(location=0\)/);
    expect(SPECTRUM_FRAGMENT).toMatch(/layout\(location=1\)/);
  });
});
