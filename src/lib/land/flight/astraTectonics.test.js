import { expect, it } from 'vitest';
import { plateGeology } from './astraTectonics.js';
import { dirOfLatLon } from './sphere.js';

const world = {
  id: 'e:1,0:4:1',
  round: { radius: 24000 },
  astra: { k: 1, radiusKm: 6910, gravity: 10.1, seed: 23.125, tidalHeating: .06 },
};

it('finds almost stationary interiors and the three kinds of fault', () => {
  const faults = plateGeology(world);
  expect(faults).toBe(plateGeology(world));
  expect(plateGeology({ ...world, round: null })).toBe(null);
  expect(plateGeology({ ...world, astra: { ...world.astra, k: 3 } })).toBe(null);
  const kinds = new Set();
  let near = 0, quiet = 0, high = 0, low = 0;
  for (let i = -75; i <= 75; i += 3) {
    for (let j = -179; j < 180; j += 3) {
      const dir = dirOfLatLon(i, j);
      const g = faults.sample(dir);
      if (g.distance < 100) {
        kinds.add(g.type);
        near = Math.max(near, g.activity);
      }
      if (g.distance > 1300) quiet = Math.max(quiet, g.activity);
      const h = faults.offset(dir);
      high = Math.max(high, h);
      low = Math.min(low, h);
    }
  }
  expect([...kinds].sort()).toEqual(['Convergent', 'Divergent', 'Transform']);
  expect(near).toBeGreaterThan(quiet * 4);
  expect(high).toBeGreaterThan(50);
  expect(low).toBeLessThan(-10);
});

it('gives the same offsets for a world around its longitude wrap and to independent workers', () => {
  const a = plateGeology(world);
  const b = plateGeology(structuredClone(world));
  for (let lat = -75; lat < 75; lat += 5) {
    const end = dirOfLatLon(lat, 180), start = dirOfLatLon(lat, -180);
    const next = dirOfLatLon(lat, -179.99999);
    expect(a.offset(start)).toBe(b.offset(start));
    expect(a.offset(start)).toBeCloseTo(a.offset(end), 8);
    expect(Math.abs(a.offset(start) - a.offset(next))).toBeLessThan(.02);
  }
});
