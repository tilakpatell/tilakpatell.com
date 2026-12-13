import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { splitOf, tonesOf } from './planetTone';

// A world's own colours from far off: its map split in two by colour, each
// row weighed by how much of the globe it covers, times its material's colour.

// a document whose canvas hands back a picture: `at(x, y, w, h)` → its sRGB [r, g, b] there
const docOf = (at, { fail = false } = {}) => ({
  createElement: () => ({
    getContext: () => ({
      drawImage() {
        if (fail) throw new Error('compressed');
      },
      getImageData: (x0, y0, w, h) => {
        const data = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y, w, h), 255], (y * w + x) * 4);
        return { data };
      },
    }),
  }),
});
const lin = (hex) => new THREE.Color(hex).toArray();
const near = (got, want) => got.forEach((v, k) => expect(v).toBeCloseTo(want[k], 4));

describe('a world’s own colours', () => {
  it('splits a map into its seas and its lands, the darker first, in linear light', () => {
    // (blue seas on the left three quarters, orange lands on the right)
    const split = splitOf({}, docOf((x, y, w) => (x < (w * 3) / 4 ? [0x20, 0x50, 0xc0] : [0xf0, 0x90, 0x30])));
    near(split.a, lin('#2050c0'));
    near(split.b, lin('#f09030'));
    expect(split.share).toBeCloseTo(0.25, 6);
  });

  it('weighs its middle rows over its poles, as a globe does', () => {
    // (white caps on the top and bottom eighth, dark between: a quarter of the rows, far less of the globe)
    const split = splitOf({}, docOf((x, y, w, h) => (y < h / 8 || y >= (h * 7) / 8 ? [255, 255, 255] : [10, 20, 30])));
    near(split.b, [1, 1, 1]);
    expect(split.share).toBeGreaterThan(0);
    expect(split.share).toBeLessThan(0.1);
  });

  it('is its material’s colour times its map’s, or its material’s alone both ways', () => {
    const mat = new THREE.MeshStandardMaterial({ color: '#ff8000', map: new THREE.Texture({}) });
    const tones = tonesOf(mat, docOf(() => [255, 255, 255]));
    near(tones.a, mat.color.toArray());
    near(tones.b, mat.color.toArray());
    const own = new THREE.Color('#336699').toArray();
    expect(tonesOf(new THREE.MeshStandardMaterial({ color: '#336699' }), docOf(() => [0, 0, 0]))).toEqual({ a: own, b: own, share: 0 });
    // (a map that won't draw: the material's colour)
    const plain = new THREE.MeshStandardMaterial({ color: '#336699', map: new THREE.Texture({}) });
    expect(tonesOf(plain, docOf(() => [0, 0, 0], { fail: true }))).toEqual({ a: own, b: own, share: 0 });
    expect(tonesOf(null)).toBeNull();
    expect(splitOf(null, docOf(() => [0, 0, 0]))).toBeNull();
    expect(splitOf({}, null)).toBeNull();
  });
});
