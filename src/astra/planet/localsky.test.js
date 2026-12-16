import { describe, expect, it } from 'vitest';
import { frameOf, placeOf, sunsAt, toPlanet } from './localsky.js';

const close = (a, b, eps = 1e-12) => a.every((x, k) => Math.abs(x - b[k]) < eps);
// a stand-in sky: one sun, straight up at local noon, on the horizon to the east at dawn
const sky = (time) => {
  const h = 2 * Math.PI * (time.dayFraction - 0.5);
  return [{ name: 'sun', direction: [-Math.sin(h), Math.cos(h), 0] }];
};

describe('the local sky on the planet', () => {
  it('keeps the local frame right-handed on the ground: east, up and north at right angles', () => {
    const { up, east, north } = frameOf([0.3, 0.5, -0.8]);
    expect(Math.abs(up[0] * east[0] + up[1] * east[1] + up[2] * east[2])).toBeLessThan(1e-12);
    expect(Math.abs(north[0] * east[0] + north[1] * east[1] + north[2] * east[2])).toBeLessThan(1e-12);
    // north climbs toward the pole (+y)
    expect(north[1]).toBeGreaterThan(0);
  });

  it('turns local up into the place\'s radial, and local north (−z) toward the pole', () => {
    const up = [1, 0, 0];
    expect(close(toPlanet([0, 1, 0], up), [1, 0, 0])).toBe(true);
    expect(close(toPlanet([0, 0, -1], up), [0, 1, 0])).toBe(true);
    expect(placeOf([0, 1e-3, 1]).longitudeDeg).toBeCloseTo(90, 6);
  });

  it('gives day on one side of the planet and night on the other at one instant', () => {
    const time = { day: 0, dayFraction: 0.5, yearFraction: 0 };
    const here = sunsAt(sky, time, [1, 0, 0])[0], there = sunsAt(sky, time, [-1, 0, 0])[0];
    // at longitude 0 it is local noon: the sun is overhead
    expect(close(here.planet, [1, 0, 0], 1e-9)).toBe(true);
    // half a turn round, local midnight: the same sun, the same direction in space, under that place's feet
    expect(close(there.planet, here.planet, 1e-9)).toBe(true);
    expect(there.direction[1]).toBeLessThan(-0.99);
  });
});
