import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, SHIP, SPACE, bandAt, ceilingAt, outOf, roomIn, step } from './ship';

// The band a point flies in (ship.js's bandAt): the roof as a band with a middle, so a system laid off the map's
// plane can have one of its own (the three-dimensional ceiling, step 1). Today there is one band, the map's plane.
describe('the band a ship flies in', () => {
  it('is the map’s plane today, as far up and down as the ceiling', () => {
    for (const [x, z] of [[0, 0], [400, -300], [20000, 9000], [-150000, 0]]) {
      expect(bandAt(x, 0, z)).toEqual({ mid: 0, half: ceilingAt(x, z) });
    }
  });

  it('says how far inside it a height is, and which way is out', () => {
    const band = { mid: 40, half: 100 };
    expect(roomIn(band, 40)).toBe(100);
    expect(roomIn(band, 120)).toBe(20);
    expect(roomIn(band, -70)).toBe(-10);
    expect(outOf(band, 41)).toBe(1);
    expect(outOf(band, 39)).toBe(-1);
  });

  it('turns a climbing ship back at the band’s edge, and none in the Expanse, which has no roof', () => {
    const climb = (space) => {
      let s = { x: 0, y: SHIP.ceiling - 5, z: 200, heading: 0, pitch: 0.6, bank: 0, speed: SHIP.cruise };
      for (let i = 0; i < 600; i++) s = step(s, { throttle: 1, pitch: 1 }, 1 / 30, [], space).ship;
      return s.y;
    };
    expect(climb(SPACE)).toBeLessThan(SHIP.ceiling + 15);
    expect(climb(OPEN_SPACE)).toBeGreaterThan(SHIP.ceiling + 15);
  });
});
