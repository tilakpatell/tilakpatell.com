import { describe, expect, it } from 'vitest';
import { MOON_PARK, moonKeepOff, moonParkOff } from '../../expanse/shared/gen';
import { PARK_GAP, SHIP, clearOf } from '../ship';
import { placeReach } from './cards';
import { parkDistance } from './park';

// The generator keeps a moon's park clear of its sibling moons (expanse/gen/moonLanes.js) by the
// park's own numbers, which are the universe's: this holds the two equal, so a change to where a
// ship parks at a moon, or to how far off a moving body a stop is left be, fails here first.
describe('the park the generator keeps clear round a moon', () => {
  it('is the universe’s own: its reach, the gap past it, the lift, and what a stop keeps off', () => {
    for (const r of [3, 8, 12.1, 31]) {
      const off = parkDistance({ place: 'moon', reach: placeReach('moon', { radius: r }), deep: false });
      expect(moonParkOff(r)).toBeCloseTo(Math.hypot(off, SHIP.height), 9);
      expect(moonKeepOff(r)).toBeCloseTo(clearOf(r), 9);
    }
    expect(MOON_PARK.gap).toBe(PARK_GAP.near);
    expect(MOON_PARK.ship).toBe(SHIP.radius);
  });
});
