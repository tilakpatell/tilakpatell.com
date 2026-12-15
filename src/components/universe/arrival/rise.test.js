import { describe, expect, it } from 'vitest';
import { AIR, ENTRY } from '../entry';
import { SHIP } from '../ship';
import { CLIMB, risePose } from './rise';

// (a place that stays put: atTime reads a row's `at` for anything that is not a planet or a moon)
const world = (over = {}) => ({ place: 'rogue', r: 40, src: { row: { at: [1000, 20, -500] }, system: null }, ...over });
const nose = (heading) => [-Math.sin(heading), -Math.cos(heading)];

describe('a ship come back up out of a planet', () => {
  it('is just clear of the air it left, level with the planet', () => {
    const p = risePose(world(), 0);
    expect(Math.hypot(p.x - 1000, p.z + 500)).toBeCloseTo(40 * AIR + ENTRY.clear, 9);
    expect(p.y).toBe(20);
  });

  it('is on the day side, toward its star', () => {
    const p = risePose(world({ src: { row: { at: [1000, 20, -500] }, system: { at: [1000, 0, 4500] } } }), 0);
    expect(p.x).toBeCloseTo(1000, 6);
    expect(p.z).toBeGreaterThan(-500);
  });

  it('flies on up and out, never back at the planet: its nose the climb off the horizon', () => {
    for (const system of [null, { at: [-9000, 0, 200] }, { at: [1000, 0, -9000] }]) {
      const d = world({ src: { row: { at: [1000, 20, -500] }, system } });
      const p = risePose(d, 0);
      const out = [p.x - 1000, p.z + 500].map((v) => v / Math.hypot(p.x - 1000, p.z + 500));
      const [dx, dz] = nose(p.heading);
      expect(Math.asin(dx * out[0] + dz * out[1])).toBeCloseTo(CLIMB, 9);
      expect(p.speed).toBe(SHIP.cruise);
    }
  });

  it('has a side for a world standing on its star, and none for a place with no size', () => {
    const p = risePose(world({ src: { row: { at: [5, 0, 5] }, system: { at: [5, 0, 5] } } }), 0);
    expect(p.x).toBeCloseTo(5 + 40 * AIR + ENTRY.clear, 9);
    expect(risePose(world({ r: 0 }), 0)).toBeNull();
    expect(risePose(null, 0)).toBeNull();
    expect(risePose({ place: 'rogue', r: 4, src: {} }, 0)).toBeNull();
  });
});
