import { describe, expect, it, vi } from 'vitest';
import { HULLS } from '../../../../data/hulls';
import { KEEL, SETDOWN, footprintOf } from '../../../../lib/land/flight/bigHull';
import { LAND } from '../../../../lib/land/flight/touchdown';
import { LAUNCH } from '../../../../lib/land/flight/launch';
import { CAPITAL, arrivalSite, capitalArrival, capitalDust, capitalLift } from './capital';

const start = { start: [42, -30], yaw: 0.8 };
const hill = (x, z) => 300 * Math.sin(x / 150) + 400 * Math.cos(z / 330);

describe('the two ways down on the flight’s ground', () => {
  it('looks beyond a wet shore and rejects a narrow ridge between coarse samples', () => {
    const shore = (x) => x < 300 ? -1 : 50;
    const site = arrivalSite('setdown', start, shore, { level: 0 });
    expect(site).toMatchObject({ mode: 'setdown', ground: 50, heading: start.yaw });
    for (const [x, z] of footprintOf(site, CAPITAL, 20)) expect(shore(x, z)).toBe(50);
    const blocked = arrivalSite('setdown', start, () => 50, null, [{ at: start.start, r: 150 }]);
    expect(blocked.mode).toBe('setdown');
    expect(Math.hypot(blocked.x - start.start[0], blocked.z - start.start[1])).toBeGreaterThan(500);
    const bump = (x, z) => Math.hypot(x, z) <= 40 ? 20 : 0;
    const away = arrivalSite('setdown', { start: [0, 0], yaw: 0 }, bump);
    expect(away.mode).toBe('setdown');
    expect(Math.hypot(away.x, away.z)).toBeGreaterThan(500);
  });

  it('holds clear of hills and water if there is nowhere dry and flat for a capital hull', () => {
    expect(CAPITAL.length).toBe(HULLS.destroyer.metres);
    const field = vi.fn(hill);
    const site = arrivalSite('setdown', start, field);
    expect(field.mock.calls.length).toBeLessThan(30000);
    expect(site).toMatchObject({ mode: 'hover', x: 42, z: -30, heading: start.yaw });
    for (const [x, z] of footprintOf(site, CAPITAL, 20)) expect(site.keel - hill(x, z)).toBeGreaterThanOrEqual(KEEL);
    const sea = arrivalSite('setdown', start, () => -3000, { level: 100 });
    expect(sea.mode).toBe('hover');
    expect(sea.keel).toBeGreaterThanOrEqual(100 + KEEL);
  });

  it('launches through the ventral opening, drops clear before lighting, then gives the fighter to the pilot', () => {
    const hold = arrivalSite('hover', start, () => 20);
    const a = capitalArrival(hold);
    expect(a.kind).toBe('hover');
    expect(a.at(0).beat).toBe('bay');
    const clamp = a.at(0).ship;
    expect(clamp.z).toBeCloseTo(hold.z - 110 * Math.cos(hold.heading));
    expect(clamp.y).toBeGreaterThan(hold.keel + 70);
    expect(a.at(LAUNCH.hold + 1).beat).toBe('drop');
    for (let t = 0; t < a.T; t += 0.05) {
      const { ship, camera } = a.at(t);
      expect(camera.at[1]).toBeLessThan(hold.keel + LAUNCH.height);
      expect(camera.at[1]).toBeGreaterThan(20);
      if (ship.engines) expect(ship.y).toBeLessThanOrEqual(hold.keel - LAUNCH.clear);
      expect(ship.y).toBeGreaterThan(20 + LAND.hover);
    }
    expect(a.end.phase).toBe('fly');
    expect(a.end.ship.speed).toBeGreaterThan(40);
    expect(a.at(a.T).ship).toEqual(a.end.ship);
    expect(capitalArrival(hold, true)).toMatchObject({ T: 0, end: a.end });
  });

  it('eases a level keel down to the highest sample, raises dust, and lifts clear before pitching up', () => {
    const site = arrivalSite('setdown', start, (x) => 50 + 4 * Math.cos(x / 400));
    expect(site.mode).toBe('setdown');
    expect(site.ground).toBeGreaterThan(53);
    const a = capitalArrival(site);
    let y = Infinity;
    for (let t = 0; t < a.T; t += 0.05) {
      const { ship, camera } = a.at(t);
      expect(ship.y).toBeLessThanOrEqual(y);
      expect(ship.y).toBeGreaterThanOrEqual(site.ground + LAND.rest);
      expect(ship.pitch).toBe(0);
      expect(camera.at[1]).toBeGreaterThan(site.ground + SETDOWN.flat);
      expect(Math.hypot(camera.at[0] - site.x, camera.at[2] - site.z)).toBeGreaterThan(CAPITAL.length);
      y = ship.y;
    }
    expect(a.end).toMatchObject({ phase: 'down', ship: { y: site.ground + LAND.rest, speed: 0, capital: true } });
    expect(capitalDust(a, 0, 12)).toEqual([]);
    expect(capitalDust(a, a.T * 0.9, 12)).toHaveLength(12);
    expect(capitalDust(a, a.T + 6, 12)).toEqual([]);
    expect(capitalArrival(site, true)).toMatchObject({ T: 0, end: a.end });
    const lift = capitalLift(a.end.ship);
    expect(lift.at(0).y).toBe(a.end.ship.y);
    expect(lift.at(lift.T)).toMatchObject({ pitch: 0, roll: 0 });
    expect(lift.at(lift.T).y).toBeGreaterThan(a.end.ship.y + CAPITAL.length / 2);
  });
});
