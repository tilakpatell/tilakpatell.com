import { describe, expect, it } from 'vitest';
import { mapLength } from '../../data/hulls';
import { holdOff } from './holdOff';
import { OPEN_SPACE, SHIP, autopilot, boostOf, cruiseOf, hullFlight, parkAt, pulsedSpace, spawn, step } from './ship';
import { coreStats } from './ships/profiles';

const hull = hullFlight('destroyer');
const core = coreStats('destroyer');
const stock = { hull, tune: { core } };
const boost = boostOf(stock.tune, hull);
const cruise = cruiseOf(stock.tune, hull);
const deep = pulsedSpace(OPEN_SPACE, core.pulse);
const still = { ...spawn(null), x: 4e6, y: 3e5, z: -4e6, heading: 0, speed: 0 };
const burn = { throttle: 1, boost: true };
const fly = (input, seconds, { from = still, space = deep, hz = 30 } = {}) => {
  let ship = from;
  for (let i = 0; i < seconds * hz; i++) ship = step(ship, { ...stock, ...input }, 1 / hz, [], space).ship;
  return ship;
};

describe('a capital ship under way', () => {
  it('keeps its local cruise and boost, even on approach and between the home stations', () => {
    const space = { ...deep, homeAt: () => 1, driveAlong: () => 0, approachAt: () => 1 };
    expect(fly({ throttle: 1 }, 12, { space }).speed).toBeCloseTo(cruise);
    expect(fly(burn, 3, { space }).speed).toBeLessThan(cruise);
    expect(fly(burn, 12, { space }).speed).toBeCloseTo(boost);
    expect(Math.abs(fly({ throttle: -1 }, 15, { space }).speed)).toBeLessThan(cruise / 2);
    expect(fly({ strafe: 1 }, 1, { space }).side).toBeLessThan(0.25);
    expect(fly({ strafe: 1 }, 8, { space }).side).toBeLessThan(cruise / 2);
  });

  it('builds pulse speed slowly in open space, with an upper limit even on overdrive', () => {
    const early = fly(burn, 2).speed;
    expect(early).toBeGreaterThan(boost);
    expect(early).toBeLessThan(deep.pulse / 10);
    const top = fly(burn, 30).speed;
    expect(top).toBeGreaterThan(deep.pulse / 3);
    expect(top).toBeLessThan(deep.pulse / 2);
    expect(fly({ ...burn, overdrive: 3 }, 12).speed).toBeCloseTo(top * 3);
    expect(fly(burn, 2, { hz: 10 }).speed).toBeCloseTo(early, 7);
    expect(fly(burn, 2, { hz: 60 }).speed).toBeCloseTo(early, 7);
  });

  it('coasts farther with less assist and brakes more firmly than it coasts, also at pulse speed', () => {
    for (const [speed, interdicted] of [[boost, true], [fly(burn, 30).speed, false]]) {
      const from = { ...still, speed };
      const drift = fly({ throttle: 0, assist: 0, interdicted }, 0.5, { from });
      const coast = fly({ throttle: 0, interdicted }, 0.5, { from });
      const brake = fly({ throttle: -1, interdicted }, 0.5, { from });
      expect(drift.speed).toBeGreaterThan(coast.speed);
      expect(coast.speed).toBeGreaterThan(brake.speed);
      expect(brake.speed).toBeGreaterThan(0);
      expect(fly({ throttle: -1, interdicted }, 6, { from }).speed).toBeLessThanOrEqual(0);
    }
  });

  it('gathers way and loses it smoothly out in the open, ahead and astern: no frame’s speed jumps', () => {
    // (the owner, 2026-12-16: “doesn't actually go forward and stuff and backwards it's like hopping”. Out where
    // the drive is open the coasting and the brakes were the pulse drive's, some twenty times the home's: the
    // hull took ten seconds to gather way and lost it all in one frame)
    const hz = 60;
    let ship = still;
    let worst = 0;
    const run = (input, seconds) => {
      for (let i = 0; i < seconds * hz; i++) {
        const next = step(ship, { ...stock, ...input }, 1 / hz, [], deep).ship;
        const moved = Math.hypot(next.x - ship.x, next.y - ship.y, next.z - ship.z);
        const before = Math.abs(ship.speed) / hz;
        worst = Math.max(worst, Math.abs(moved - before) * hz * hz); // (the change in way, a second a second)
        ship = next;
      }
    };
    run({ throttle: 1 }, 12);
    expect(ship.speed).toBeCloseTo(cruise);
    run({ throttle: 0 }, 1);
    expect(ship.speed).toBeGreaterThan(cruise / 2); // (let go, she carries her way)
    run({ throttle: -1 }, 0.25);
    expect(ship.speed).toBeGreaterThan(0); // (and the retros take their time, not a frame)
    run({ throttle: -1 }, 14);
    expect(ship.speed).toBeLessThan(0);
    run({ throttle: 1 }, 6);
    expect(ship.speed).toBeGreaterThan(0);
    run({ throttle: 1, boost: false }, 6);
    run({ throttle: 0 }, 30);
    expect(ship.speed).toBe(0);
    // never a change of way harder than her retros at home (ship.js's CAPITAL.stop of the map's brakes); the
    // frame that took all her way off at once was some ten times that
    expect(worst).toBeLessThanOrEqual(SHIP.brake * 0.2 + 1e-6);
  });

  it('stops from her own boost over a second or so under the retros, in the open as at home', () => {
    const from = { ...still, speed: boost };
    expect(fly({ throttle: -1 }, 0.5, { from }).speed).toBeGreaterThan(0);
    expect(fly({ throttle: -1 }, 6, { from }).speed).toBeLessThanOrEqual(0);
    expect(fly({ throttle: 0 }, 3, { from }).speed).toBeGreaterThan(fly({ throttle: -1 }, 3, { from }).speed);
  });

  it('keeps a small ship and a garage build at the full open drive speed', () => {
    for (const kind of ['cruiser', 'rv', 'xwing', 'falcon', null]) {
      const tune = { core: coreStats(kind) };
      const space = pulsedSpace(OPEN_SPACE, tune.core.pulse);
      expect(fly({ ...burn, hull: hullFlight(kind), tune }, 5, { space }).speed).toBeCloseTo(space.pulse ?? SHIP.pulse);
    }
  });

  it('can fly the autopilot to the next station and hold off without a collision', () => {
    const length = mapLength('destroyer');
    const bodies = deep.solids.filter((o) => !o.ship && o.r > 0);
    const start = holdOff(spawn('home'), bodies, length);
    expect(start.body).toBe('home');
    let s = start.ship;
    const park = parkAt('experience', [s.x, s.z]);
    let fastest = 0;
    let held;
    let arrival;
    for (let i = 0; i < 120 * 10; i++) {
      const { input } = autopilot(s, 'experience', park, deep, 1, null, [], hull);
      const { ship, events } = step(s, { ...input, hull }, 1 / 10, deep.solids, deep);
      if (events.length) expect(events.filter((e) => e.type === 'crash' || e.type === 'bump')).toEqual([]);
      fastest = Math.max(fastest, ship.speed);
      held = holdOff(ship, bodies, length);
      s = held.ship;
      if (held.body === 'experience') {
        arrival = ship.speed;
        break;
      }
    }
    expect(held.body).toBe('experience');
    expect(s.speed).toBe(0);
    expect(arrival).toBeLessThan(0.5);
    expect(fastest).toBeLessThan(16);
  });
});
