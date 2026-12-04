import { describe, expect, it } from 'vitest';
import { BAND_DRIFT, HEART, HEART_OUT, HOME_BEARING, HOME_OVER, REACH, spaceLightAt, vantageAt } from './place';
import { SECTOR } from '../../../lib/space/address';

const along = (k) => HOME_BEARING.map((v) => v * HEART_OUT * k);

describe('where the sky is seen from', () => {
  it('sees home as the sky always was: the bearing, and sky.js’s curves of the distance', () => {
    const v = vantageAt([0, 0, 0]);
    const n = 1 - HOME_OVER;
    expect(v.core[0]).toBeCloseTo(HOME_BEARING[0], 12);
    expect(v.core[1]).toBeCloseTo(0, 12);
    expect(v.core[2]).toBeCloseTo(HOME_BEARING[2], 12);
    expect(v.near).toBeCloseTo(n * n * 0.85 + n * 0.15, 12);
    expect(v.side).toBe(0);
    expect(v.inside).toBe(0);
    expect(v.drift).toEqual([0, 0, 0]);
    expect(HEART_OUT).toBe(4 * SECTOR);
    expect(Math.hypot(...HEART)).toBeCloseTo(HEART_OUT, 6);
    expect(REACH).toBeCloseTo(HEART_OUT / HOME_OVER, 6);
  });

  it('brings the heart on as you fly at it, and leaves it behind as you fly off', () => {
    let last = -1;
    for (let k = -1.5; k <= 1.0001; k += 0.125) {
      const v = vantageAt(along(k));
      expect(v.near).toBeGreaterThan(last);
      last = v.near;
    }
    expect(vantageAt(HEART).near).toBeCloseTo(1, 9);
    expect(vantageAt(along(-3)).side).toBeGreaterThan(0.5);
    // (past it, it is behind you)
    const past = vantageAt(along(1.5));
    expect(past.core[0]).toBeCloseTo(-HOME_BEARING[0], 9);
  });

  it('is finite everywhere: at the heart, far above the plane, and at no place at all', () => {
    for (const p of [HEART, [0, 500000, 0], [1e12, -1e12, 1e12], [NaN, undefined, Infinity], null]) {
      const v = vantageAt(p);
      for (const n of [...v.core, v.near, v.side, v.inside, ...v.drift]) expect(Number.isFinite(n)).toBe(true);
      expect(Math.hypot(...v.core)).toBeCloseTo(1, 9);
      const l = spaceLightAt(p);
      for (const n of [...l.colour, l.k]) expect(Number.isFinite(n)).toBe(true);
    }
    expect(vantageAt(HEART).inside).toBe(1);
    expect(vantageAt(along(0.85)).inside).toBe(0);
    expect(vantageAt(along(0.95)).inside).toBeGreaterThan(0);
  });

  it('reads the band’s noise at the place over BAND_DRIFT', () => {
    expect(vantageAt([BAND_DRIFT, 0, -BAND_DRIFT / 2]).drift).toEqual([1, 0, -0.5]);
  });

  it('lights nothing in the Core’s sector, the heart gold, a region in its own colour', () => {
    for (const p of [[0, 0, 0], [SECTOR * 0.49, 0, -SECTOR * 0.49], [-SECTOR * 0.45, 3000, SECTOR * 0.2]]) expect(spaceLightAt(p).k).toBe(0);
    const heart = spaceLightAt(HEART);
    expect(heart.k).toBe(1);
    expect(heart.colour[0]).toBeGreaterThan(heart.colour[2] * 2);
    // (well off the plane a region's light has thinned to nothing)
    const far = [40 * SECTOR, 0, 31 * SECTOR];
    expect(spaceLightAt([far[0], 6 * SECTOR, far[2]]).k).toBeLessThan(spaceLightAt(far).k + 1e-9);
    expect(spaceLightAt([far[0], 6 * SECTOR, far[2]]).k).toBeLessThan(1e-6);
    for (const p of [far, [-17 * SECTOR, 0, 5 * SECTOR]]) {
      const l = spaceLightAt(p);
      expect(l.k).toBeGreaterThanOrEqual(0);
      expect(l.k).toBeLessThanOrEqual(1);
    }
  });
});
