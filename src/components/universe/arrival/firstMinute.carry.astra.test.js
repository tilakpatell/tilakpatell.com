// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { hereZone, orbitingPlace } from '../places/around';
import { carry, carryFrames, carryZone } from '../places/carry';
import { atTime } from '../places/ids';
import { resolvePlace } from '../places/resolve';
import { createFirstMinute } from './firstMinute';
import { readSaved, whereOf, writeSaved } from './where';

// The scene carries a ship by the moving place it's at (places/carry.js) from state.carryT to the shared clock, each
// frame. Its first frame after a resume sets carryT to the clock as the page began, a minute or more before the
// sector comes in software; the settle has already put the pilot's offset back on the planet where it is now, so a
// carry from the page's start would move the ship again by all the planet went in between, out of its zone.
// And the place it's at is lane 3's here() (places/around.js's orbitingPlace), which keeps the place a still ship is
// at till it's left: one that came in before the settle, by a planet gone on round its orbit, is the system. So the
// settle is a trip's end (state.arrived), which here() prefers, as a jump's or the autopilot's is. Beside
// firstMinute.test.js, which is at its size.
const T0 = 1.76e9;
const SYSTEM = 'E:1,0:3';
const PLANET = 'E:1,0:3:2';
const xyz = (s) => [s.x, s.y, s.z];

// the first minute with a save, and the scene's state, on clocks the test moves
function rig({ saved, find, park = () => null, missing = () => false, now }) {
  const local = new Map();
  const saves = createSaves({ local: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: (k) => local.delete(k) } });
  writeSaved(saves, saved);
  const env = { n: 0, now, wall: 100, bodies: [] };
  const first = createFirstMinute({
    saves,
    shared: true,
    places: { find: (id) => find(id, env.n), resolve: (id) => find(id, Infinity), missing: (id) => missing(id, env.n), park, fetch: () => Promise.resolve(null), solids: () => [] },
    bodies: () => env.bodies,
    wall: () => env.wall,
    now: () => env.now,
    view: () => null,
    win: new EventTarget(),
    doc: Object.assign(new EventTarget(), { hidden: false }),
    takeArrival: () => null,
  });
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at: null, yaw: 0 };
  state.ship = { ...first.start(), speed: 0 };
  first.started(state.ship);
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      env.n++;
      env.wall += 0.5;
      state.clock += 0.5;
      first.update(0.5, state);
    }
  };
  return { first, env, state, tick, saves };
}

describe('the first minute’s settle and the scene’s carry', () => {
  it('writes the shared clock’s time the ship’s place is for, the carry’s, and reads the offset at it', () => {
    // (each frame carries the ship to the clock the frame before had, then moves the clock on: a frame of 5 s, as in
    // software, leaves the ship 5 s of the planet's motion behind the clock till the next)
    const body = resolvePlace(PLANET, { t: T0 });
    const p0 = atTime(body, T0);
    const spot = { x: p0[0] + 30, y: p0[1], z: p0[2] - 140, heading: 1 };
    const r = rig({ saved: whereOf({ x: 0, y: 50000, z: 0, heading: 0 }, { t: T0 }), find: () => body, now: T0 + 5 });
    r.tick(); // (the first look)
    r.state.ship = { ...spot, speed: 0 };
    r.state.carryT = T0; // (carried to T0's planet; the clock's T0 + 5 by now)
    r.env.now = T0 + 5;
    expect(r.first.save()).toBe(true);
    const kept = readSaved(r.saves);
    expect(kept.t).toBe(T0);
    // (with no carry kept, the clock: as before)
    r.state.carryT = undefined;
    expect(r.first.save()).toBe(true);
    expect(readSaved(r.saves).t).toBe(T0 + 5);
  });

  it('reads the pilot’s offset from the place at the carry’s time too', () => {
    const body = resolvePlace(PLANET, { t: T0 });
    const p0 = atTime(body, T0);
    const r = rig({ saved: whereOf({ x: p0[0] + 30, y: p0[1], z: p0[2] - 140, heading: 1 }, { place: PLANET, t: T0 }), find: () => body, now: T0 });
    r.tick(); // (settled at once: kept or moved, the planet where it was)
    r.state.carryT = T0;
    r.env.now = T0 + 5;
    const o = r.first.debug.offset(); // (to the save's hundredths: at the clock's it was 1.74 off)
    expect(o[0]).toBeCloseTo(30, 1);
    expect(o[2]).toBeCloseTo(-140, 1);
  });

  it('starts the carry from the time it settled at, so the planet’s motion isn’t put on the ship twice', () => {
    const p0 = atTime(resolvePlace(PLANET, { t: T0 }), T0);
    // (parked inside the planet's carry, the way (300, 20, −40) points, at 0.6 of where its whole carry ends: a fixed
    // 300 out was inside it while the planet was the old law's, and is past a smaller Astra world's, 2026-12-15)
    const k = (0.6 * carryZone(resolvePlace(PLANET, { t: T0 })).inner) / Math.hypot(300, 20, 40);
    const saved = whereOf({ x: p0[0] + 300 * k, y: p0[1] + 20 * k, z: p0[2] - 40 * k, heading: 1.2 }, { place: PLANET, t: T0 });
    const body = resolvePlace(PLANET, { t: T0 + 600 });
    const r = rig({ saved, find: (id, n) => (n >= 3 && id === PLANET ? body : null), missing: (id, n) => n < 3, now: T0 + 580 });
    r.state.carryT = T0 + 580; // (the page's start, before its first frame)
    r.env.now = T0 + 600;
    // (till its sector comes, nothing's carried: the saved spot is by the planet as it was, not as it is)
    for (let i = 0; i < 2; i++) {
      r.state.carryT = T0 + 590; // (the scene's frame between: carried from its last time)
      r.tick();
      expect(r.first.debug.plan().settled).toBeNull();
      expect(r.state.carryT).toBe(T0 + 600);
    }
    r.state.carryT = T0 + 590;
    r.tick();
    expect(r.first.debug.plan().settled).toBe('moved');
    expect(r.state.carryT).toBe(T0 + 600);
    // the scene's next frame: carried by the planet from carryT to the clock, the offset as the settle left it
    const off = r.first.debug.offset();
    const frames = carryFrames([], body, 0.5);
    const was = xyz(r.state.ship);
    r.state.ship = carry(r.state.ship, frames, r.state.carryT, T0 + 600);
    expect(xyz(r.state.ship)).toEqual(was);
    const after = r.first.debug.offset();
    for (let i = 0; i < 3; i++) expect(after[i]).toBeCloseTo(off[i], 6);
    // (what a carry from the page's start would have done: the test means something)
    const twice = carry(r.state.ship, frames, T0 + 580, T0 + 600);
    expect(Math.hypot(twice.x - was[0], twice.y - was[1], twice.z - was[2])).toBeGreaterThan(1);
    // (and once settled, the carry's the scene's own again: the ship goes round with the planet)
    r.state.carryT = T0 + 600.5;
    r.tick();
    expect(r.state.carryT).toBe(T0 + 600.5);
  });

  it('starts it from the settle’s time too for a ship parked off a body that came onto the spot', () => {
    const sys = resolvePlace(SYSTEM, { t: T0 });
    const spot = { x: sys.at[0] + 500, y: sys.at[1], z: sys.at[2], heading: 0 };
    const hit = { id: 'E:1,0:3:1', at: [spot.x + 30, spot.y, spot.z], r: 40 };
    const r = rig({ saved: whereOf(spot, { place: SYSTEM, t: T0 }), find: (id, n) => (n >= 2 ? resolvePlace(id, { t: T0 }) : null), missing: (id, n) => n < 2, park: () => ({ x: spot.x + 140, y: spot.y, z: spot.z, heading: 2 }), now: T0 });
    r.tick(3);
    expect(r.first.debug.plan().settled).toBe('kept');
    r.state.carryT = T0 - 5; // (the scene's frame: kept moves nothing, so the carry's its own)
    r.tick();
    expect(r.state.carryT).toBe(T0 - 5);
    r.env.bodies = [hit];
    r.tick();
    expect(r.first.debug.plan().settled).toBe('parked');
    expect(r.state.carryT).toBe(T0);
  });

  it('is a trip’s end, so the place the ship is at is the planet it’s back by, not the system it was in before', () => {
    const p0 = atTime(resolvePlace(PLANET, { t: T0 }), T0);
    const saved = whereOf({ x: p0[0] + 30, y: p0[1], z: p0[2] - 140, heading: 1.2 }, { place: PLANET, t: T0 });
    const body = resolvePlace(PLANET, { t: T0 + 600 });
    const r = rig({ saved, find: (id, n) => (n >= 2 && id === PLANET ? body : null), missing: (id, n) => n < 2, now: T0 + 600 });
    r.state.arrived = null;
    r.tick();
    expect(r.state.arrived).toBeNull(); // (not settled yet)
    r.tick();
    expect(r.first.debug.plan().settled).toBe('moved');
    expect(r.state.arrived).toEqual({ id: PLANET });
    // lane 3's here(): the system kept for a still ship by the planet, but the trip's end preferred
    const sys = resolvePlace(SYSTEM, { t: T0 + 600 });
    const at = atTime(body, T0 + 600);
    const ship = { ...r.state.ship, speed: 0 };
    const rows = [
      { id: SYSTEM, at: sys.at, park: Math.hypot(ship.x - sys.at[0], ship.y - sys.at[1], ship.z - sys.at[2]) + 100 }, // (a ship inside the system's zone)
      { id: PLANET, at, park: 145 },
    ];
    expect(Math.hypot(ship.x - at[0], ship.y - at[1], ship.z - at[2])).toBeLessThan(hereZone(rows[1]).in);
    expect(orbitingPlace(ship, SYSTEM, rows)).toBe(SYSTEM);
    expect(orbitingPlace(ship, SYSTEM, rows, r.state.arrived.id)).toBe(PLANET);
    // once settled, it's never said again: the trip's end is the scene's own
    r.state.arrived = null;
    r.tick(3);
    expect(r.state.arrived).toBeNull();
    // a ship parked off a body that came onto the spot ends its trip there; kept, it's left alone
    const spot = { x: sys.at[0] + 500, y: sys.at[1], z: sys.at[2], heading: 0 };
    const hit = { id: 'E:1,0:3:1', at: [spot.x + 30, spot.y, spot.z], r: 40 };
    const q = rig({ saved: whereOf(spot, { place: SYSTEM, t: T0 }), find: (id, n) => (n >= 2 ? resolvePlace(id, { t: T0 }) : null), missing: (id, n) => n < 2, park: () => ({ x: spot.x + 140, y: spot.y, z: spot.z, heading: 2 }), now: T0 });
    q.state.arrived = null;
    q.tick(3);
    expect(q.first.debug.plan().settled).toBe('kept');
    expect(q.state.arrived).toBeNull();
    q.env.bodies = [hit];
    q.tick();
    expect(q.first.debug.plan().settled).toBe('parked');
    expect(q.state.arrived).toEqual({ id: hit.id });
  });
});
