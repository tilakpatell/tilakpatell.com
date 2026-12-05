import { describe, expect, it } from 'vitest';
import { WORLD_BODIES, besideOf, createWorldCarry, worldBody } from './worldCarry';
import { LAID, REACH } from './layout';
import { PARK_GAP, SHIP } from './ship';
import { MOVERS, ringAt } from './systems';
import { DEEP_LAID, DEEP_MOVERS, DEEP_SOLIDS, deepAt, orbitPeriod, WONDERS } from './deep';
import { STARS } from './lighting';
import { heatAt, hotEdge } from './starHeat';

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

  it('finds a deep star’s planet the ship is parked at by itself, as nothing names it there, and carries it an hour', () => {
    const id = DEEP_MOVERS[0];
    const b = WORLD_BODIES.find((o) => o.id === id);
    const c = createWorldCarry();
    const p0 = deepAt(id, T);
    let ship = { x: p0[0], y: p0[1] + 3, z: p0[2] - b.park, heading: 2, speed: 0 };
    for (let i = 0; i <= 3600 * 4; i++) ship = c.step(ship, { here: null, going: null, t: T + i / 4, dt: 0.25 });
    expect(c.beside()).toBe(id);
    const p1 = deepAt(id, T + 3600);
    expect(ship.x - p1[0]).toBeCloseTo(0, 6);
    expect(ship.y - p1[1]).toBeCloseTo(3, 6);
    expect(ship.z - p1[2]).toBeCloseTo(-b.park, 6);
    // (a world that names itself is the frame, and nothing is looked for)
    c.step(ship, { here: 'marvel', t: T + 3601, dt: 0.25 });
    expect(c.beside()).toBeNull();
  });

  it('finds none far from every deep star’s planet, and keeps the one it’s beside while the next one out goes by', () => {
    expect(besideOf({ x: 0, y: 0, z: 0 }, WORLD_BODIES, T)).toBeNull();
    // (Ember's two: the outer one passes the inner one's park on its far side once in about twenty minutes,
    // 122 off: the ship is parked so its side of the inner one is the far side when they line up, at `tc`)
    const [inner, outer] = DEEP_MOVERS.filter((id) => id.startsWith('ember-'));
    const sun = WONDERS.find((w) => w.id === 'ember').at;
    const b = WORLD_BODIES.find((o) => o.id === inner);
    const apart = (t) => Math.hypot(...deepAt(inner, t).map((v, k) => v - deepAt(outer, t)[k]));
    let tc = T;
    for (let s = 0; s < 1300; s++) if (apart(T + s) < apart(tc)) tc = T + s;
    const pc = deepAt(inner, tc);
    const out = Math.hypot(pc[0] - sun[0], pc[2] - sun[2]);
    const g0 = [((pc[0] - sun[0]) / out) * b.park, 0, ((pc[2] - sun[2]) / out) * b.park];
    const t0 = tc - 300;
    const p0 = deepAt(inner, t0);
    const c = createWorldCarry();
    let ship = { x: p0[0] + g0[0], y: p0[1], z: p0[2] + g0[2], heading: 0, speed: 0 };
    let closest = Infinity;
    for (let s = 0; s <= 600; s++) {
      ship = c.step(ship, { t: t0 + s, dt: 1 });
      expect(c.beside()).toBe(inner);
      const q = deepAt(outer, t0 + s);
      closest = Math.min(closest, Math.hypot(ship.x - q[0], ship.y - q[1], ship.z - q[2]));
    }
    expect(closest).toBeLessThan(WORLD_BODIES.find((o) => o.id === outer).zone.inner); // (well inside the outer one's zone)
    const p1 = deepAt(inner, t0 + 600);
    [ship.x - p1[0], ship.y - p1[1], ship.z - p1[2]].forEach((v, k) => expect(v).toBeCloseTo(g0[k], 6));
  });

  it('keeps a ship parked at any deep star’s planet out of its star’s heat all the way round', () => {
    for (const id of DEEP_MOVERS) {
      const w = WONDERS.find((o) => id.startsWith(`${o.id}-`));
      const star = STARS.find((o) => o.id === w.id);
      const b = WORLD_BODIES.find((o) => o.id === id);
      const p = w.planets[Number(id.split('-').pop()) - 1];
      const c = createWorldCarry();
      // (parked on its star's side: as the world goes round, so does the ship's side of it, so this is the
      // nearest a parked ship comes)
      const p0 = deepAt(id, T);
      const out = Math.hypot(p0[0] - star.at[0], p0[2] - star.at[2]);
      let ship = { x: p0[0] - ((p0[0] - star.at[0]) / out) * b.park, y: p0[1], z: p0[2] - ((p0[2] - star.at[2]) / out) * b.park, heading: 0, speed: 0 };
      let nearest = Infinity;
      for (let s = 0; s <= orbitPeriod(p); s += 2) {
        ship = c.step(ship, { t: T + s, dt: 2 });
        expect(heatAt(ship.x, ship.y, ship.z, star), id).toBeNull();
        nearest = Math.min(nearest, Math.hypot(ship.x - star.at[0], ship.y - star.at[1], ship.z - star.at[2]));
      }
      expect(nearest - hotEdge(star.r), id).toBeGreaterThan(SHIP.radius);
    }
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

  it('carries a ship from the moment it was placed, so a first frame a minute late finds it beside its station still', () => {
    const id = 'projects';
    expect(MOVERS).toContain(id);
    const body = worldBody(id, ringAt);
    const T0 = 1_800_000_000;
    const a = ringAt(id, T0);
    const off = [0, SHIP.height, REACH[id] + PARK_GAP.near];
    const ship = { x: a[0] + off[0], y: a[1] + off[1], z: a[2] + off[2], heading: 0 };
    // placed at T0, its first frame 47 seconds on: the station has gone 48 round its ring
    const b = ringAt(id, T0 + 47);
    expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeGreaterThan(45);
    const told = createWorldCarry([body]);
    told.since(T0, id);
    // (the scene knows it is at the station by then, or does not yet: a save resumed is at nothing until its first frame)
    for (const here of [id, null]) {
      const c = createWorldCarry([body]);
      c.since(T0, id);
      const s = c.step(ship, { here, t: T0 + 47, dt: 1 / 60 });
      expect([s.x - b[0], s.y - b[1], s.z - b[2]].map((v, i) => v - off[i]).every((v) => Math.abs(v) < 1e-6), String(here)).toBe(true);
    }
    // not told, the first step has no time to carry from, and the ship is left where the station was:
    // 48 from its park, inside the station's reach or far outside it by which side it was parked on
    const untold = createWorldCarry([body]).step(ship, { here: id, t: T0 + 47, dt: 1 / 60 });
    expect(untold).toBe(ship);
    expect(Math.abs(Math.hypot(ship.x - b[0], ship.y - b[1], ship.z - b[2]) - (REACH[id] + PARK_GAP.near))).toBeGreaterThan(10);
    // placed beside nothing, it is carried by nothing
    const free = createWorldCarry([body]);
    free.since(T0, null);
    const far = { x: 900, y: 0, z: 900, heading: 0 };
    expect(free.step(far, { t: T0 + 47, dt: 1 / 60 })).toBe(far);
    // and the world it was placed at is for the first step only
    told.step(ship, { t: T0 + 1, dt: 1 / 60 });
    expect(told.frames()[0].body.id).toBe(id);
    told.step(ship, { t: T0 + 20, dt: 9 });
    expect(told.frames()).toEqual([]);
  });

  it('starts over after a reset: no time to carry from', () => {
    const c = createWorldCarry([body()]);
    const ship = parked(T);
    c.step(ship, { here: 'marvel', t: T, dt: 1 });
    c.reset();
    expect(c.beside()).toBeNull();
    expect(c.step(ship, { here: 'marvel', t: T + 500, dt: 1 })).toBe(ship);
  });
});
