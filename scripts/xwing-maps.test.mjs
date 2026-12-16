// The X-wing's metal-rough, read from its own colour (scripts/xwing-maps.mjs).
import { describe, expect, it } from 'vitest';
import { orm } from './xwing-maps.mjs';

// a w × h colour map, every texel `rgb`, with `at` texels set to `spot`
const map = (w, h, rgb, at = [], spot = rgb) => {
  const px = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) px.set(at.includes(i) ? spot : rgb, i * 3);
  return px;
};

describe('the X-wing’s metal and roughness from its colour', () => {
  it('plain paint is the ship profile’s 0.6, no metal', () => {
    const { rough, metal } = orm(map(64, 64, [200, 200, 195]), 64, 64);
    expect(rough[2080]).toBeCloseTo(0.6, 2);
    expect(metal[2080]).toBe(0);
  });

  it('grime darker than the panel round it is rougher; a grey speck brighter than it is metal', () => {
    const mid = 32 * 64 + 32;
    const dark = orm(map(64, 64, [170, 170, 165], [mid, mid + 1, mid + 64, mid + 65], [70, 70, 68]), 64, 64);
    expect(dark.rough[mid]).toBeGreaterThan(0.75);
    // (a speck at the rule's own scale, a few texels across)
    const block = Array.from({ length: 49 }, (_, i) => (29 + Math.floor(i / 7)) * 64 + 29 + (i % 7));
    const speck = orm(map(64, 64, [120, 120, 118], block, [250, 250, 250]), 64, 64);
    expect(speck.metal[mid]).toBeGreaterThan(0.4);
    expect(speck.rough[mid]).toBeLessThan(0.5);
  });

  it('the red paint is paint, not rust', () => {
    const { rough, metal } = orm(map(64, 64, [190, 70, 55]), 64, 64);
    expect(rough[2080]).toBeCloseTo(0.6, 2);
    expect(metal[2080]).toBe(0);
  });
});
