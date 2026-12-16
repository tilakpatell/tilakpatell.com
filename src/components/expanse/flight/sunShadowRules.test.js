import { describe, expect, it } from 'vitest';
import { CASCADE, CONTACT, SEARCH, FLOOR, GAPS, PENUMBRA, REACH_GAP, SUN_HALF, TAPS, edgeAt, gapOf, cascadesOf, discOf, edgeOf, insetOf, reachOf, sliceSphere, texelOf } from './sunShadowRules';

const LENS = { near: 0.1, fov: 62, aspect: 16 / 9 };
const SIZES = [4096, 2048, 1024, 512];

describe('the sun’s shadow as two squares', () => {
  it('holds every corner of a slice of the view in its sphere, whichever way the lens turns', () => {
    for (const [near, far] of [[0.1, 16], [14.4, 160], [1, 16], [14, 1600]]) {
      for (const fov of [40, 62, 80]) {
        const { centre, radius } = sliceSphere({ near, far, fov, aspect: 16 / 9 });
        const t = Math.tan((fov * Math.PI) / 360);
        for (const z of [near, far]) {
          const corner = Math.hypot(z - centre, z * t, z * t * (16 / 9));
          expect(corner).toBeLessThanOrEqual(radius * (1 + 1e-9));
        }
        expect(centre).toBeLessThanOrEqual(far);
      }
    }
  });

  it('gives the near square’s edge the same softness on every level, a photograph’s', () => {
    for (const size of SIZES) {
      const [near] = cascadesOf({ size, lens: LENS });
      // (the hardware's ramp is a texel wide: it must fit inside the penumbra, or the edge is the texel's)
      expect(near.texel / 2).toBeLessThan(PENUMBRA);
      expect(near.edge).toBeGreaterThanOrEqual(PENUMBRA * 0.999);
      expect(near.edge).toBeLessThan(PENUMBRA * 1.001);
    }
    // (10 cm across: what the sun's half degree throws from 10.8 m)
    expect(2 * PENUMBRA).toBeCloseTo(10.8 * 2 * Math.tan((0.53 * Math.PI) / 360), 2);
  });

  it('holds a 3,840-wide frame where the walker stands: Ultra’s texel within a few of the frame’s pixels', () => {
    // (3.4 m behind the walker, the lens 62° tall: a pixel of 2,160 rows)
    const pixel = (2 * 3.4 * Math.tan((62 * Math.PI) / 360)) / 2160;
    const [ultra] = cascadesOf({ size: 4096, lens: LENS });
    expect(ultra.texel).toBeLessThan(0.01);
    expect(ultra.texel / pixel).toBeLessThan(6);
    // (and the soft edge is tens of pixels of it: softness the filter draws, not the texels)
    expect((2 * ultra.edge) / pixel).toBeGreaterThan(30);
  });

  it('reaches as far on every level, each square beginning inside the last one’s fade', () => {
    const reaches = SIZES.map((size) => cascadesOf({ size, lens: LENS }).at(-1).end);
    expect(new Set(reaches).size).toBe(1);
    expect(reaches[0]).toBe(CASCADE.far);
    const [near, far] = cascadesOf({ size: 512, lens: LENS });
    expect(near.end).toBe(CASCADE.split);
    expect(near.fadeStart).toBeLessThan(near.end);
    expect(far.begin).toBe(near.fadeStart);
    expect(far.fadeStart).toBeGreaterThan(near.end);
  });

  it('pays less lower down: coarser texels, fewer samples, never a wider edge near the lens', () => {
    const rows = SIZES.map((size) => ({ size, taps: TAPS[size], c: cascadesOf({ size, lens: LENS }) }));
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].c[0].texel).toBeGreaterThan(rows[i - 1].c[0].texel);
      expect(rows[i].c[1].texel).toBeGreaterThan(rows[i - 1].c[1].texel);
      expect(rows[i].taps).toBeLessThanOrEqual(rows[i - 1].taps);
    }
    // (the filter's disc is covered by its samples: no more than a texel and a half a sample across it)
    for (const r of rows) expect((2 * r.c[0].disc) / Math.sqrt(r.taps)).toBeLessThan(3.2);
  });

  it('never filters past the tile’s unused edge', () => {
    for (const size of SIZES) for (const c of cascadesOf({ size, lens: LENS })) expect(Math.ceil(c.disc) + 1).toBeLessThanOrEqual(Math.round(c.inset * size) + 1e-9);
    expect(insetOf(4.2, 4096)).toBeCloseTo(6 / 4096);
    expect(TAPS).toEqual({ 4096: 16, 2048: 8, 1024: 5, 512: 4 });
    expect(insetOf(400, 512)).toBe(0.25);
  });

  it('keeps a coarse square’s stair smoothed, and says the edge the texel allows', () => {
    expect(discOf(0.04, 0.5)).toBe(FLOOR);
    expect(edgeOf(0.04, 0.5)).toBeCloseTo(Math.hypot(0.25, 0.3));
    expect(discOf(0.04, 0.01)).toBeCloseTo(Math.sqrt(0.0016 - 0.000025) / 0.01);
    expect(edgeOf(0.04, 0.01)).toBeCloseTo(0.04);
    expect(texelOf(18, 4096)).toBeCloseTo(36 / 4096);
  });

  it('reaches further from high up, so a ship’s shadow is kept, within a bound', () => {
    expect(reachOf(0)).toBe(CASCADE.far);
    expect(reachOf(50)).toBe(CASCADE.far);
    expect(reachOf(400)).toBeCloseTo(680);
    expect(reachOf(1e6)).toBe(1600);
    expect(reachOf(NaN)).toBe(CASCADE.far);
    // (from up there the near square still ends where it did)
    expect(cascadesOf({ size: 2048, lens: LENS, reach: reachOf(400) })[0].end).toBe(CASCADE.split);
  });
});

describe('the edge, sharp at contact and softening with distance', () => {
  it('is the sun’s disc over the gap, from contact to the widest the squares are made for', () => {
    expect(edgeAt(0)).toBe(CONTACT);
    expect(edgeAt(1)).toBeCloseTo(CONTACT, 6);
    expect(edgeAt(4)).toBeCloseTo(4 * SUN_HALF, 9);
    expect(edgeAt(REACH_GAP)).toBeCloseTo(PENUMBRA, 9);
    expect(edgeAt(100)).toBe(PENUMBRA);
    expect(edgeAt(NaN)).toBeCloseTo(PENUMBRA, 9);
  });
  it('finds the gap from the share of the casters farther than each tested gap', () => {
    // (all at contact: half the first step; all far: the whole reach)
    expect(gapOf([0, 0, 0])).toBeCloseTo(GAPS[0] / 2, 9);
    expect(gapOf([1, 1, 1])).toBeCloseTo(REACH_GAP, 9);
    // (a caster 3 m up: farther than 0.5 and 2, not than 6)
    const three = gapOf([1, 1, 0]);
    expect(three).toBeGreaterThan(2);
    expect(three).toBeLessThan(6);
    // (more casters farther, a wider gap)
    expect(gapOf([1, 0.5, 0])).toBeLessThan(gapOf([1, 1, 0]));
  });
});

describe('the search for the casters, by level', () => {
  it('is off on every level until a graphics chip’s frame times are measured (R26)', () => {
    expect(Object.keys(SEARCH).sort()).toEqual(Object.keys(TAPS).sort());
    for (const n of Object.values(SEARCH)) expect(n).toBe(0);
  });
});
