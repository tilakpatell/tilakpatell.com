import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CELL, FINE, fineCut, fineCuts, fineVoxels, skyFine } from './fine';
import { fieldSize } from './fields';

const LACUNARITY = 2.03;

describe('the sky’s fine noise', () => {
  it('leaves a cube only the octaves its texels hold, CELL or more a cell', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      const size = fieldSize({ level });
      const most = size / 2 / CELL;
      for (const [base, total] of [[14, 7], [29, 4]]) {
        const held = fineCut(size, base, total);
        expect(held).toBeGreaterThanOrEqual(1);
        expect(held).toBeLessThanOrEqual(total);
        // (the finest held fits, and the next one wouldn't)
        expect(base * LACUNARITY ** (held - 1)).toBeLessThanOrEqual(most);
        if (held < total) expect(base * LACUNARITY ** held).toBeGreaterThan(most);
      }
    }
  });

  it('holds more the bigger the face, never fewer', () => {
    const cuts = ['low', 'mid', 'high', 'ultra'].map((level) => fineCuts(fieldSize({ level })));
    expect(cuts).toEqual([{ a: 3, b: 2 }, { a: 4, b: 3 }, { a: 4, b: 3 }, { a: 5, b: 4 }]);
    for (let i = 1; i < cuts.length; i++) {
      expect(cuts[i].a).toBeGreaterThanOrEqual(cuts[i - 1].a);
      expect(cuts[i].b).toBeGreaterThanOrEqual(cuts[i - 1].b);
    }
  });

  it('keeps everything where it can’t tell, and one octave however small the face', () => {
    expect(fineCut(0, 14, 7)).toBe(7);
    expect(fineCut(NaN, 14, 7)).toBe(7);
    expect(fineCut(512, 0, 7)).toBe(7);
    expect(fineCut(4, 14, 7)).toBe(1);
    expect(fineCut(1e6, 14, 7)).toBe(7);
  });

  it('is four channels of noise, each centred on a half, the same every time', () => {
    const v = fineVoxels();
    const n = FINE.size ** 3;
    expect(v).toHaveLength(n * 4);
    expect(fineVoxels()).toBe(v);
    for (let c = 0; c < 4; c++) {
      let sum = 0;
      let lo = 255;
      let hi = 0;
      for (let i = c; i < v.length; i += 4) {
        sum += v[i];
        lo = Math.min(lo, v[i]);
        hi = Math.max(hi, v[i]);
      }
      expect(sum / n / 255).toBeCloseTo(0.5, 2);
      // (spread over most of the range, not a flat grey)
      expect(hi - lo).toBeGreaterThan(150);
    }
  });

  it('gives four fields four noises, not one', () => {
    const v = fineVoxels();
    let same = 0;
    for (let i = 0; i < v.length; i += 4) if (Math.abs(v[i] - v[i + 1]) < 3) same++;
    expect(same / (v.length / 4)).toBeLessThan(0.1);
  });

  it('tiles: each face of the volume runs on into the opposite one', () => {
    const v = fineVoxels();
    const S = FINE.size;
    const at = (h, j, k, c) => v[((k * S + j) * S + h) * 4 + c];
    // (the step across the seam is as small as a step anywhere inside: no edge)
    let seam = 0;
    let inside = 0;
    for (let k = 0; k < S; k += 3)
      for (let j = 0; j < S; j += 3) {
        seam = Math.max(seam, Math.abs(at(S - 1, j, k, 0) - at(0, j, k, 0)));
        inside = Math.max(inside, Math.abs(at(S / 2, j, k, 0) - at(S / 2 - 1, j, k, 0)));
      }
    expect(seam).toBeLessThanOrEqual(inside + 1);
  });

  it('makes one 3D texture that tiles, with no mips', () => {
    const t = skyFine();
    expect(t).toBeInstanceOf(THREE.Data3DTexture);
    expect(skyFine()).toBe(t);
    expect([t.image.width, t.image.height, t.image.depth]).toEqual([FINE.size, FINE.size, FINE.size]);
    expect([t.wrapS, t.wrapT, t.wrapR]).toEqual([THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.RepeatWrapping]);
    expect(t.generateMipmaps).toBe(false);
    expect(t.minFilter).toBe(THREE.LinearFilter);
  });
});
