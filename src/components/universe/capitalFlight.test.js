import { describe, expect, it } from 'vitest';
import { hullOf, mapLength, mapSpeed } from '../../data/hulls';
import { holdOff } from './holdOff';
import { FLOWN_DRIVE, OPEN_SPACE, SHIP, autopilot, boostOf, cruiseOf, hullFlight, parkAt, pulsedSpace, spawn, step } from './ship';
import { capitalHelm } from './ships/capitalHelm';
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

describe('the capital the player flies', () => {
  it('has a drive of four on the throttle and brakes, her row untouched; another capital’s is one', () => {
    expect(FLOWN_DRIVE).toBe(4);
    expect(hullFlight('destroyer').drive).toBe(4);
    expect(hullFlight('venator').drive).toBe(1);
    expect(hullFlight('destroyer').accel).toBeCloseTo(mapSpeed(hullOf('destroyer').accel), 12);
    expect(hullFlight('destroyer').brake).toBeCloseTo(mapSpeed(hullOf('destroyer').brake), 12);
    expect(hullFlight('destroyer').cruise).toBeCloseTo(mapSpeed(hullOf('destroyer').cruise), 12);
  });

  it('has the flown turn on her helm, and another capital the true one', () => {
    expect(hullFlight('destroyer').helm.turnMax).toBeCloseTo((9 * Math.PI) / 180, 9);
    expect(hullFlight('venator').helm.turnMax).toBeCloseTo(capitalHelm('venator').turnMax, 12);
  });
});

describe('a capital ship under way', () => {
  it('keeps its local cruise and boost, even on approach and between the home stations', () => {
    const space = { ...deep, homeAt: () => 1, driveAlong: () => 0, approachAt: () => 1 };
    expect(fly({ throttle: 1 }, 12, { space }).speed).toBeCloseTo(cruise);
    expect(fly(burn, 3 / FLOWN_DRIVE, { space }).speed).toBeLessThan(cruise);
    expect(fly(burn, 12, { space }).speed).toBeCloseTo(boost);
    expect(Math.abs(fly({ throttle: -1 }, 15, { space }).speed)).toBeLessThan(cruise / 2);
    // Un-choked diagonal maneuvering: lateral + vertical thrust respond crisply, stay bounded, and combine cleanly with forward throttle.
    const strafe1s = fly({ strafe: 1 }, 1, { space });
    const strafe8s = fly({ strafe: 1 }, 8, { space });
    expect(strafe1s.side).toBeGreaterThan(0.25);
    expect(strafe1s.side).toBeLessThan(cruise * 0.6);
    expect(strafe8s.side).toBeCloseTo(cruise * 0.6, 2);
    expect(strafe8s.side).toBeLessThanOrEqual(cruise * 0.6 + 1e-9);
    // Simultaneous forward + lateral + vertical diagonal translation without cancelling each other
    const diag = fly({ throttle: 1, strafe: 1, hover: 1 }, 6, { space });
    expect(diag.speed).toBeGreaterThan(cruise * 0.9);
    expect(diag.side).toBeCloseTo(cruise * 0.6, 2);
    expect(diag.lift).toBeCloseTo(cruise * 0.35, 2);
    expect(diag.x).toBeGreaterThan(still.x + 1);
    expect(diag.y).toBeGreaterThan(still.y + 1);
    expect(diag.z).toBeLessThan(still.z - 1);
    // Smooth frame-to-frame lateral acceleration and coast-down on release
    const hz = 60;
    let s = still;
    let maxStep = 0;
    for (let i = 0; i < 3 * hz; i++) {
      const next = step(s, { ...stock, strafe: 1 }, 1 / hz, [], space).ship;
      maxStep = Math.max(maxStep, Math.abs(next.side - (s.side || 0)) * hz);
      s = next;
    }
    expect(maxStep).toBeLessThanOrEqual((cruise * 0.6) / 2.5 + 1e-6);
    const coast1s = fly({ strafe: 0 }, 1, { from: s, space });
    expect(coast1s.side).toBeGreaterThan(0.1);
    expect(coast1s.side).toBeLessThan(s.side);
    expect(fly({ strafe: 0 }, 6, { from: s, space }).side).toBe(0);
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

  it('gathers way and loses it smoothly out in the open, ahead and astern: no frame\'s speed jumps', () => {
    const hz = 60;
    let ship = still;
    let jump = 0;
    const leg = (throttle, seconds) => {
      for (let i = 0; i < seconds * hz; i++) {
        const next = step(ship, { ...stock, throttle }, 1 / hz, [], deep).ship;
        jump = Math.max(jump, Math.abs(next.speed - ship.speed) * hz);
        ship = next;
      }
      return ship.speed;
    };
    expect(leg(1, 12)).toBeCloseTo(cruise);
    expect(leg(0, 1)).toBeGreaterThan(cruise / 2);
    expect(leg(-1, 1)).toBeGreaterThan(0);
    expect(leg(-1, 14)).toBeLessThan(0);
    expect(leg(1, 6)).toBeGreaterThan(0);
    expect(leg(0, 30)).toBe(0);
    expect(jump).toBeLessThanOrEqual((boost / 3) * (1 + 1e-9)); // (the retros at their firmest, to rounding)
  });

  it('stops from her own boost in seconds under the retros, in the open as at home', () => {
    const from = { ...still, speed: boost };
    expect(fly({ throttle: -1 }, 2, { from }).speed).toBeGreaterThan(0);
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
