import { describe, expect, it } from 'vitest';
import { RANGE, kinds, paintColour, surfaceOf } from './xwing-surface.mjs';

// texels picked off the X-wing's own maps (galaxy/hero/xwing.glb: xwing_fuselage, xwing_wings)
const PALE = [205, 203, 196]; // the hull paint
const RED = [196, 74, 60]; // a stripe
const STEEL_BLUE = [150, 166, 185]; // the canopy surround's grey-blue
const RUST = [96, 66, 44]; // the machinery bay's brown
const ENGINE = [92, 94, 96]; // an engine's mid grey
const SOOT = [18, 17, 16];

describe('the X-wing’s surfaces', () => {
  it('reads its paint as paint, its machinery as metal and its black as recess', () => {
    for (const c of [PALE, RED, STEEL_BLUE]) expect(kinds(...c).paint, c.join()).toBeGreaterThan(0.9);
    for (const c of [RUST, ENGINE]) expect(kinds(...c).metal, c.join()).toBeGreaterThan(0.9);
    expect(kinds(...SOOT).recess).toBeGreaterThan(0.9);
  });

  it('makes paint dielectric and machinery metal', () => {
    for (const c of [PALE, RED, STEEL_BLUE]) expect(surfaceOf(...c).metalness).toBeLessThan(0.05);
    for (const c of [RUST, ENGINE]) expect(surfaceOf(...c).metalness).toBeGreaterThan(0.55);
  });

  it('roughens worn edges and grime', () => {
    const plain = surfaceOf(...PALE).roughness;
    expect(surfaceOf(...PALE, 0, 1).roughness).toBeGreaterThan(plain + 0.15);
    expect(surfaceOf(...PALE, 1, 0).roughness).toBeGreaterThan(plain + 0.15);
  });

  it('keeps every texel in its physical range', () => {
    for (let r = 0; r < 256; r += 17) {
      for (let g = 0; g < 256; g += 17) {
        for (let b = 0; b < 256; b += 17) {
          for (const [grime, wear] of [[0, 0], [1, 1]]) {
            const s = surfaceOf(r, g, b, grime, wear);
            expect(s.metalness).toBeGreaterThanOrEqual(RANGE.metalness[0]);
            expect(s.metalness).toBeLessThanOrEqual(RANGE.metalness[1]);
            expect(s.roughness).toBeGreaterThanOrEqual(RANGE.roughness[0]);
            expect(s.roughness).toBeLessThanOrEqual(RANGE.roughness[1]);
          }
        }
      }
    }
  });

  it('takes the hull paint’s median colour for a part with no map', () => {
    const rgba = new Uint8ClampedArray(4 * 7 * 30);
    for (let i = 0; i < 7 * 30; i++) rgba.set([...(i % 3 ? PALE : RED), 255], 4 * i);
    const [r, g, b] = paintColour(rgba);
    expect(r).toBeCloseTo(((205 / 255 + 0.055) / 1.055) ** 2.4, 3);
    expect(g).toBeLessThan(r);
    expect(b).toBeLessThan(g);
  });
});
