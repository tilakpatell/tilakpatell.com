import { describe, expect, it } from 'vitest';
import { noseOf } from './ship';
import { JUMP_FLIGHT, jumpFlight, jumpShipAt } from './jumpFlight';
import { GUN, gunOpen } from './gunPortal';
import { SINK } from './gunPull';

describe('flying through a crew jump portal', () => {
  for (const speed of [0, 3, 12, 300]) {
    it(`runs from the firing position through the open door at speed ${speed}`, () => {
      const ship = { x: 4500, y: -200, z: 190, heading: 1.3, pitch: -0.4, bank: 0.3, speed };
      const flight = jumpFlight(ship, []);
      const start = jumpShipAt(flight, 0);
      expect([start.x, start.y, start.z]).toEqual([ship.x, ship.y, ship.z]);
      const along = (s) => [s.x - ship.x, s.y - ship.y, s.z - ship.z].reduce((sum, v, i) => sum + v * flight.spot.normal[i], 0);
      const shot = along(jumpShipAt(flight, GUN.bolt));
      const opened = along(jumpShipAt(flight, GUN.bolt + GUN.open));
      expect(shot).toBeLessThan(opened);
      expect(opened).toBeLessThan(flight.distance);
      expect(gunOpen(JUMP_FLIGHT)).toBe(1);
      const crossed = jumpShipAt(flight, JUMP_FLIGHT);
      expect(flight.spot.normal).toEqual(noseOf(ship));
      expect([crossed.x, crossed.y, crossed.z]).toEqual(flight.spot.at);
      // on into the goo, its back in too, and stopped there short of the camera
      const sunk = (t) => along(jumpShipAt(flight, t)) - flight.distance;
      expect(sunk(JUMP_FLIGHT + 0.3)).toBeGreaterThan(0.13);
      expect(sunk(JUMP_FLIGHT + 7)).toBeCloseTo(SINK, 5);
      expect(jumpShipAt(flight, JUMP_FLIGHT + 7).heading).toBe(ship.heading);
    });
  }

  it('opens on this side of an obstruction', () => {
    const s = { x: 0, y: 0, z: 0, heading: 0, speed: 12 };
    const { spot } = jumpFlight(s, [{ at: [0, 0, -6], r: 2 }]);
    expect(spot.at[2]).toBeGreaterThan(-4);
    expect(spot.at[2]).toBeLessThan(0);
  });
});
