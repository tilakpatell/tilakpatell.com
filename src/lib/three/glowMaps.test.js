import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flareMap, flareProfile, flareSpokes, glowMap, glowProfile } from './glowMaps';
import { seeded } from '../seeded';

const fromHalf = THREE.DataUtils.fromHalfFloat;

describe('the glow maps', () => {
  it('a glow is brightest at its heart, falls all the way out and is nothing at its edge', () => {
    expect(glowProfile(0)).toBe(1);
    expect(glowProfile(1)).toBe(0);
    let last = 1;
    for (let r = 0.05; r <= 1; r += 0.05) {
      const v = glowProfile(r);
      expect(v).toBeLessThan(last);
      last = v;
    }
    // (a tight heart: half its light is gone a fifth of the way out)
    expect(glowProfile(0.2)).toBeLessThan(0.5);
  });

  it('a glow map is floats, not a painted canvas: white, its light in its alpha, no mipmaps', () => {
    const t = glowMap({ size: 32 });
    expect(t.isDataTexture).toBe(true);
    expect(t.type).toBe(THREE.HalfFloatType);
    expect(t.generateMipmaps).toBe(false);
    expect(t.colorSpace).toBe(THREE.NoColorSpace);
    const px = (x, y) => [0, 1, 2, 3].map((c) => fromHalf(t.image.data[(y * 32 + x) * 4 + c]));
    const mid = px(16, 16);
    // (white all over, the light in its alpha: a sprite's own colour tints it)
    expect(mid.slice(0, 3)).toEqual([1, 1, 1]);
    expect(mid[3]).toBeGreaterThan(0.85);
    expect(px(0, 0)).toEqual([1, 1, 1, 0]);
    expect(px(31, 16)[3]).toBeLessThan(0.01);
    t.dispose();
  });

  it('a flare has a heart, a streak across it and rays, the same every time for the same seed', () => {
    const spokes = flareSpokes(14, seeded(0x51ab));
    expect(spokes).toHaveLength(14);
    expect(flareSpokes(14, seeded(0x51ab))).toEqual(spokes);
    const heart = flareProfile(0, 0, spokes);
    // (the streak runs across: brighter out along x than the same way out along the diagonal between rays)
    expect(flareProfile(0.5, 0, spokes)).toBeGreaterThan(flareProfile(0, 0.5, spokes) * 0.99);
    expect(heart).toBeGreaterThan(flareProfile(0.5, 0, spokes));
    expect(flareProfile(1, 0, spokes)).toBe(0);
    expect(flareProfile(0.72, 0.72, spokes)).toBe(0); // (outside the circle)
    const t = flareMap({ size: 64 });
    expect(t.type).toBe(THREE.HalfFloatType);
    expect(t.image.width).toBe(64);
    t.dispose();
  });
});
