import { describe, expect, it } from 'vitest';
import { poreHeight, recolour, tile, whiteout } from './bake.mjs';

describe("bringing the game's maps to the bar", () => {
  it('recolours a texel to the tint, keeping its light and shade against the map', () => {
    const tint = [0.74, 0.68, 0.57];
    const mid = recolour([0.5, 0.2, 0.2], tint, 1, 0.0782); // a texel as light as the map's mean
    const dark = recolour([0.25, 0.1, 0.1], tint, 1, 0.0782);
    expect(mid[0]).toBeGreaterThan(mid[2]); // warm, as the tint is
    expect(dark[0]).toBeLessThan(mid[0]); // the shade survives
    expect(recolour([0.3, 0.4, 0.5], null, 1, 0.1)).toEqual([0.3, 0.4, 0.5]);
    expect(recolour([0.3, 0.4, 0.5], tint, 0, 0.1)).toEqual([0.3, 0.4, 0.5]);
  });

  it('lays a detail normal over a base normal, and keeps the base at no strength', () => {
    const up = [0, 0, 1];
    expect(whiteout(up, [0.6, 0, 0.8], 0)).toEqual([0, 0, 1]);
    const n = whiteout(up, [0.6, 0, 0.8], 1);
    expect(Math.hypot(...n)).toBeCloseTo(1, 6);
    expect(n[0]).toBeGreaterThan(0.5);
  });

  it('tiles the detail across the surface, wrapping', () => {
    expect(tile(0.25, 0.5, 2, 512)).toEqual([255.5, -0.5]);
    expect(tile(0.75, 0.75, 2, 512)[0]).toBeCloseTo(255.5);
    expect(tile(-0.25, 0, 1, 100)[0]).toBeCloseTo(74.5);
  });

  it('makes a pore field that is the same for the same seed and spans 0 to 1', () => {
    const a = poreHeight(64, 3);
    expect(a).toEqual(poreHeight(64, 3));
    expect(Math.min(...a)).toBe(0);
    expect(Math.max(...a)).toBe(1);
  });
});
