import { describe, expect, it } from 'vitest';
import { WORLD_BODIES, createWorldCarry, worldBody } from './worldCarry';
import { LAID, REACH } from './layout';
import { PARK_GAP } from './ship';
import { MOVERS, ringAt } from './systems';
import { DEEP_LAID, DEEP_MOVERS, DEEP_SOLIDS, deepAt } from './deep';

// (the ring a world with a star would go round, whether or not it is flown yet)
const body = () => worldBody('marvel', ringAt);
const T = 1_800_000_000;
const parked = (t) => {
  const c = ringAt('marvel', t);
  return { x: c[0] + REACH.marvel + PARK_GAP.near, y: c[1], z: c[2], heading: 1, speed: 0 };
};
const gap = (ship, t) => {
  const c = ringAt('marvel', t);
  return [ship.x - c[0], ship.y - c[1], ship.z - c[2]];
};

describe('a ship carried by a hand-made world', () => {
  it('has a body for every world that goes round, parked where the autopilot stops', () => {
    expect(WORLD_BODIES.map((b) => b.id)).toEqual([...MOVERS, ...DEEP_MOVERS]);
    const b = body();
    expect(b.park).toBe(REACH.marvel + PARK_GAP.near);
    expect(b.move(null, 0)).toEqual([...LAID.marvel]);
  });

  it('keeps a parked ship at its park for an hour, frame by frame', () => {
    const c = createWorldCarry([body()]);
    let ship = parked(T);
    const g0 = gap(ship, T);
    for (let i = 0; i <= 3600 * 4; i++) ship = c.step(ship, { here: 'marvel', t: T + i / 4, dt: 0.25 });
    const g1 = gap(ship, T + 3600);
    expect(Math.hypot(...ringAt('marvel', T + 3600).map((v, k) => v - ringAt('marvel', T)[k]))).toBeGreaterThan(300);
    g1.forEach((v, k) => expect(v).toBeCloseTo(g0[k], 6));
    // and what else it is stays as it was
    expect(ship.heading).toBe(1);
  });

  it('carries a ship parked at a deep star’s planet, at the autopilot’s deep stop, for an hour', () => {
    const id = DEEP_MOVERS[0];
    const b = WORLD_BODIES.find((o) => o.id === id);
    const solid = DEEP_SOLIDS.find((o) => o.id === id);
    expect(b.park).toBe(solid.reach + PARK_GAP.deep);
    expect(b.move(null, 0)).toEqual(DEEP_LAID[id]);
    const c = createWorldCarry([b]);
    const at = (t) => deepAt(id, t);
    const p0 = at(T);
    let ship = { x: p0[0] + b.park, y: p0[1], z: p0[2], heading: 1, speed: 0 };
    for (let i = 0; i <= 3600 * 4; i++) ship = c.step(ship, { here: id, t: T + i / 4, dt: 0.25 });
    const p1 = at(T + 3600);
    expect(ship.x - p1[0]).toBeCloseTo(b.park, 6);
    expect(ship.y - p1[1]).toBeCloseTo(0, 6);
    expect(ship.z - p1[2]).toBeCloseTo(0, 6);
  });

  it('carries across a gap in the clock: a page an hour in the background finds the ship where the world went', () => {
    const c = createWorldCarry([body()]);
    let ship = parked(T);
    const g0 = gap(ship, T);
    ship = c.step(ship, { here: 'marvel', t: T, dt: 0.016 });
    ship = c.step(ship, { here: 'marvel', t: T + 3600, dt: 0.016 });
    gap(ship, T + 3600).forEach((v, k) => expect(v).toBeCloseTo(g0[k], 6));
  });

  it('is carried by the trip’s goal coming in, and by nothing at a world that stands still or far from any', () => {
    const c = createWorldCarry([body()]);
    const far = { x: 0, y: 0, z: 0, heading: 0 };
    expect(c.step(far, { going: 'marvel', t: T, dt: 0.1 })).toBe(far);
    expect(c.step(far, { going: 'marvel', t: T + 60, dt: 0.1 })).toBe(far); // (thousands out: none of its motion)
    let ship = parked(T + 60);
    const g0 = gap(ship, T + 60);
    ship = c.step(ship, { going: 'marvel', t: T + 120, dt: 0.1 });
    gap(ship, T + 120).forEach((v, k) => expect(v).toBeCloseTo(g0[k], 6));
    const still = createWorldCarry([body()]);
    const s0 = parked(T);
    still.step(s0, { here: 'home', t: T, dt: 0.1 });
    expect(still.step(s0, { here: 'home', t: T + 60, dt: 0.1 })).toBe(s0);
    expect(still.frames()).toEqual([]);
    expect(still.step(null, { t: T })).toBeNull();
  });

  it('starts over after a reset: no time to carry from', () => {
    const c = createWorldCarry([body()]);
    const ship = parked(T);
    c.step(ship, { here: 'marvel', t: T, dt: 1 });
    c.reset();
    expect(c.step(ship, { here: 'marvel', t: T + 500, dt: 1 })).toBe(ship);
  });
});
