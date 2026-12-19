import { describe, expect, it } from 'vitest';
import { atlasSide, dilate } from './bakePack.mjs';

describe('a baked room’s pack', () => {
  it('sizes an atlas by its area, a power of two within its bounds', () => {
    expect(atlasSide(10, 0.06, 2048)).toBe(256);
    expect(atlasSide(2000, 0.06, 2048)).toBe(1024);
    expect(atlasSide(25000, 0.06, 2048)).toBe(2048);
    expect(atlasSide(25000, 0.06, 1024)).toBe(1024);
  });

  it('fills the empty texels round an island from its edge', () => {
    // 3 by 3, the middle filled
    const px = new Float32Array(9 * 4);
    px.set([2, 4, 6, 1], 4 * 4);
    dilate(px, 3, 1);
    for (let i = 0; i < 9; i++) expect([...px.subarray(i * 4, i * 4 + 4)]).toEqual([2, 4, 6, 1]);
  });
});
