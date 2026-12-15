import { describe, expect, it, vi } from 'vitest';
import { RESTARTING } from '../../../lib/restart';
import { createSaves } from '../../../runtime/saves';
import { cover } from '../flight';
import { SECTORS, mapSectorOf } from '../layout';
import { MAW } from '../maw';
import { destinationById, parkFor } from '../nav';
import { atTime } from '../places/ids';
import { resolvePlace } from '../places/resolve';
import { PACE, SHIP, startAt } from '../ship';
import { ARRIVAL_WORDS } from '../words';
import { FIRST, LOOK, createFirstMinute } from './firstMinute';
import { ARRIVAL_FRAME, ARRIVAL_ID, ARRIVAL_VIEW, arrivalLane, arrivalPark } from './parks';
import { WHERE, readSaved, shipOfWhere, whereOf, writeSaved } from './where';

// The views (parks.test.js's): the canvas before the runtime has measured it, a phone held upright with its
// sheet resting, and the same once flown with the thumbs' grid over its foot
const ONE = { w: 1, h: 1, rect: cover({ w: 1, h: 1 }) };
const PHONE = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 321 }) };
const THUMBS = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 336 }) };
const T0 = 1.76e9; // (the shared clock's seconds at a save)
const CLEAR = { x: 0, y: 50000, z: 0, heading: 0.5 }; // (where.test.js's clear spot, 50,000 above home)
const SYSTEM = 'E:1,0:3';
const PLANET = 'E:1,0:3:2';
const STATION = 'E:1,0:w20003'; // (a station's id: a list row's, as lane 3 names one)
const THUNKS = ['note', 'invalidate', 'travel', 'crew', 'bodies', 'onFoot', 'frozen', 'here', 'shown', 'wall', 'now', 'view'];
const xyz = (s) => [s.x, s.y, s.z];
const stream = (seed) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
};
// a stand-in for localStorage over a Map, counting what's read and written of the save
const store = () => {
  const m = new Map();
  const io = { reads: 0, writes: [] };
  return {
    m,
    io,
    getItem: (k) => (k === WHERE.key && io.reads++, m.has(k) ? m.get(k) : null),
    setItem: (k, v) => (k === WHERE.key && io.writes.push(JSON.parse(v)), m.set(k, String(v))),
    removeItem: (k) => m.delete(k),
  };
};

// The scene, faked: what the first minute is handed, each a spy, and `env` the test moves
function rig({ shared = true, view = PHONE, take = () => null, saved = null, find = () => null, resolve = () => null, park = () => null, missing = () => false, traffic: noTraffic = false } = {}) {
  const local = store();
  const saves = createSaves({ local });
  if (saved) writeSaved(saves, saved);
  local.io.writes.length = 0;
  local.io.reads = 0;
  const env = { n: 0, view, shown: true, here: null, bodies: [], solids: [], wall: 100, now: T0, onFoot: false, frozen: false };
  const progress = new Map();
  let ids = 0;
  const traffic = noTraffic
    ? null
    : {
        cross: vi.fn((pts) => {
          if (!pts || env.crossNull) return null;
          const id = `g${++ids}`;
          progress.set(id, 0);
          return id;
        }),
        progress: vi.fn((id) => progress.get(id) ?? null),
        end: vi.fn((id) => {
          const had = progress.get(id) != null;
          progress.set(id, null);
          return had;
        }),
      };
  const places = {
    park: vi.fn((id, from) => park(id, from)),
    find: vi.fn((id) => find(id, env.n)),
    fetch: vi.fn(() => Promise.resolve(null)),
    missing: vi.fn((id) => missing(id, env.n)),
    resolve: vi.fn((id) => resolve(id, env.n)),
    solids: vi.fn(() => env.solids),
  };
  const deps = {
    saves,
    shared,
    places,
    traffic,
    events: { arrive: vi.fn() },
    charted: { named: vi.fn() },
    note: vi.fn(),
    invalidate: vi.fn(),
    travel: vi.fn(),
    crew: vi.fn(),
    bodies: vi.fn(() => env.bodies),
    onFoot: vi.fn(() => env.onFoot),
    frozen: vi.fn(() => env.frozen),
    here: vi.fn(() => env.here),
    shown: vi.fn(() => env.shown),
    wall: vi.fn(() => env.wall),
    now: vi.fn(() => env.now),
    view: vi.fn(() => env.view),
    rand: stream(11),
    win: new EventTarget(),
    doc: Object.assign(new EventTarget(), { hidden: false }),
    takeArrival: vi.fn(take),
  };
  const first = createFirstMinute(deps);
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at: null, yaw: 0 };
  const spawn = (o = {}) => {
    state.ship = { ...first.start(o), speed: 0 };
    first.started(state.ship);
    return state.ship;
  };
  // n updates of dt seconds each, on every clock, the ship moved by `move` before each
  const tick = (n = 1, { dt = 0.5, move = null } = {}) => {
    for (let i = 0; i < n; i++) {
      env.n++;
      env.wall += dt;
      env.now += dt;
      state.clock += dt;
      if (move) state.ship = { ...state.ship, ...move(state.ship) };
      first.update(dt, state);
    }
  };
  const fly = (dx) => (s) => ({ x: s.x + dx });
  const kept = () => readSaved(createSaves({ local }));
  return { first, deps, env, state, local, saves, traffic, progress, places, spawn, tick, fly, kept };
}
// a save at a spot, kept as where.js writes it
const saveAt = (ship, place = null, t = T0) => whereOf(ship, { place, t });

describe('the first minute', () => {
  it('is made where the scene’s clock is still to come, and calls none of its thunks while it is', () => {
    for (const late of [11.9, 12.1]) {
      let allowed = false;
      const env = { wall: 50 };
      const guard = (fn) =>
        vi.fn((...a) => {
          if (!allowed) throw new ReferenceError('Cannot access ‘wall’ before initialization');
          return fn(...a);
        });
      const thunks = { note: guard(() => {}), invalidate: guard(() => {}), travel: guard(() => {}), crew: guard(() => {}), bodies: guard(() => []), onFoot: guard(() => false), frozen: guard(() => false), here: guard(() => null), shown: guard(() => true), wall: guard(() => env.wall), now: guard(() => T0), view: guard(() => PHONE) };
      expect(Object.keys(thunks).sort()).toEqual([...THUNKS].sort());
      const take = vi.fn(() => 'rickmorty');
      let first;
      expect(() => (first = createFirstMinute({ saves: createSaves({ local: store() }), shared: true, places: null, traffic: null, events: null, charted: null, ...thunks, win: new EventTarget(), doc: new EventTarget(), takeArrival: take }))).not.toThrow();
      for (const [k, fn] of Object.entries(thunks)) expect(fn, k).not.toHaveBeenCalled();
      expect(take).toHaveBeenCalledTimes(1);
      allowed = true;
      const state = { clock: 0, ship: null, kind: null, held: null, jump: null };
      first.update(0.05, state); // (the 12 s stamped from here)
      env.wall = 50 + late;
      state.kind = 'cruiser';
      state.ship = { x: 0, y: 0, z: 1000, heading: 0 };
      expect(first.portalDue(state), `${late} s on`).toBe(late < 12);
    }
  });

  it('parks a first visit above the home system for the screen it’s on, asks for the gentle minute, and sends one column across', () => {
    const r = rig({ view: PHONE });
    const ship = r.spawn();
    const plan = r.first.debug.plan();
    expect(plan).toMatchObject({ kind: 'arrival', settled: null });
    const park = arrivalPark({ turn: plan.arrival.turn, near: plan.arrival.near, view: PHONE });
    expect(xyz(ship)).toEqual(xyz(park.ship));
    expect(ship.heading).toBe(park.ship.heading);
    expect(r.deps.events.arrive).toHaveBeenCalledTimes(1);
    r.tick(1); // (the first update after the spawn: the scene's clock counted from here)
    r.tick(1);
    expect(r.traffic.cross).not.toHaveBeenCalled();
    r.tick(2); // (past FIRST.cross)
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
    expect(r.traffic.cross).toHaveBeenCalledWith(arrivalLane(park, PHONE), { speed: ARRIVAL_VIEW.lane.speed * PACE });
    expect(r.first.debug.lane()).toBe('g1');
    r.progress.set('g1', 0.1);
    r.tick(40);
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
    expect(r.deps.events.arrive).toHaveBeenCalledTimes(1);
    expect(r.deps.travel).not.toHaveBeenCalled();
    expect(r.first.straightIn()).toBe(false);
  });

  it('makes the arrival’s park again for the canvas once it’s measured, on that first update', () => {
    const r = rig({ view: ONE });
    const ship = r.spawn();
    const { turn, near } = r.first.debug.plan().arrival;
    expect(xyz(ship)).toEqual(xyz(arrivalPark({ turn, near }).ship)); // (ARRIVAL_FRAME's: a desktop's)
    r.env.view = PHONE;
    r.tick();
    const again = arrivalPark({ turn, near, view: PHONE });
    for (const k of ['x', 'y', 'z', 'heading']) expect(r.state.ship[k], k).toBeCloseTo(again.ship[k], 9);
    expect(r.state.yaw).toBeCloseTo(-again.ship.heading, 12);
    expect(r.first.debug.arrival()).toMatchObject({ dist: again.dist, sep: again.sep, toWorld: again.toWorld, ship: again.ship, giant: ARRIVAL_ID, turn, near });
    r.tick(4);
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
    expect(r.traffic.cross.mock.calls[0][0]).toEqual(arrivalLane(again, PHONE));
    const settled = { ...r.state.ship };
    r.tick(10); // (the same open part: nothing moves)
    expect(r.state.ship).toEqual(settled);
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
  });
  it('moves nothing for the measured canvas once the stick’s taken, at a held pose, off its park, for Rick’s portal, or for a start that isn’t the arrival', () => {
    const marvel = saveAt(parkFor('marvel', [0, 0]), 'marvel');
    const cases = {
      flown: [{}, (r) => (r.state.flown = true)],
      held: [{}, (r) => (r.state.held = { name: 'overview' })],
      'off its park': [{}, (r) => (r.state.ship = { ...r.state.ship, x: r.state.ship.x + 2 })],
      portal: [{ take: () => 'rickmorty' }, () => {}],
      resume: [{ saved: marvel }, () => {}],
      link: [{ link: 'aurelia' }, () => {}],
      pick: [{ sel: 'marvel' }, () => {}],
    };
    for (const [name, [o, before]] of Object.entries(cases)) {
      const r = rig({ view: ONE, take: o.take, saved: o.saved });
      r.spawn({ sel: o.sel, link: o.link });
      before(r);
      const was = { ...r.state.ship };
      r.env.view = PHONE;
      r.tick(3);
      expect(xyz(r.state.ship), name).toEqual(xyz(was));
    }
    // (made for a measured canvas at the spawn: as it is while that holds, and made again for a change of it)
    const r = rig({ view: PHONE });
    const ship = { ...r.spawn() };
    r.tick(3);
    expect(xyz(r.state.ship)).toEqual(xyz(ship));
    r.env.view = THUMBS;
    r.tick();
    const { turn, near } = r.first.debug.plan().arrival;
    expect(xyz(r.state.ship)).toEqual(xyz(arrivalPark({ turn, near, view: THUMBS }).ship));
  });

  it('asks for the crossing again when a change of crew takes it away, until it has passed in front of the home system', () => {
    // (cleared before halfway: asked again on that update)
    const a = rig();
    a.spawn();
    a.tick(4);
    expect(a.traffic.cross).toHaveBeenCalledTimes(1);
    a.progress.set('g1', 0.1);
    a.tick(2);
    a.progress.set('g1', null); // (setCrew cleared it)
    a.tick(1);
    expect(a.traffic.cross).toHaveBeenCalledTimes(2);
    expect(a.first.debug.lane()).toBe('g2');
    // (past halfway, then gone: done)
    const b = rig();
    b.spawn();
    b.tick(4);
    b.progress.set('g1', 0.6);
    b.tick(2);
    b.progress.set('g1', null);
    b.tick(20);
    expect(b.traffic.cross).toHaveBeenCalledTimes(1);
    expect(b.first.debug.lane()).toBeNull();
    // (none to be had: asked once an update until FIRST.crossBy s past the spawn, never after)
    const c = rig();
    c.env.crossNull = true;
    c.spawn();
    const asked = [];
    c.traffic.cross.mockImplementation(() => (asked.push(c.state.clock), null));
    c.tick(80); // (40 s of the clock)
    const born = 0.5; // (the first update's clock)
    const due = Array.from({ length: 80 }, (_, i) => 0.5 * (i + 1)).filter((t) => t - born >= FIRST.cross && t - born <= FIRST.crossBy);
    expect(asked).toEqual(due);
  });

  it('shows the line for its seconds from the first frame the canvas is shown, not from the spawn', () => {
    const r = rig();
    r.env.shown = false;
    r.spawn();
    r.tick(40, { dt: 0.75 }); // (30 s of the wall's)
    expect(r.deps.note).not.toHaveBeenCalled();
    expect(r.first.debug.line()).toBeNull();
    r.env.shown = true;
    r.tick(1);
    const w = r.env.wall;
    expect(r.deps.note).toHaveBeenCalledTimes(1);
    expect(r.deps.note).toHaveBeenCalledWith(ARRIVAL_WORDS.here, FIRST.line);
    expect(r.first.debug.line()).toEqual({ text: ARRIVAL_WORDS.here, from: w, until: w + FIRST.line });
    r.tick(30);
    expect(r.deps.note).toHaveBeenCalledTimes(1);
    // (and never at a held pose)
    const held = rig();
    held.env.shown = false;
    held.spawn();
    held.state.held = { name: 'overview' };
    held.tick(2);
    held.env.shown = true;
    held.tick(4);
    expect(held.deps.note).not.toHaveBeenCalled();
  });

  it('marks the giant as named once the core’s sector is at hand, and gives up after its minute', () => {
    const giant = { id: ARRIVAL_ID, name: 'Tempest' };
    const r = rig({ resolve: (id, n) => (id === ARRIVAL_ID && n >= 3 ? giant : null) });
    r.spawn();
    r.tick(2);
    expect(r.deps.charted.named).not.toHaveBeenCalled();
    r.tick(1);
    expect(r.deps.charted.named).toHaveBeenCalledTimes(1);
    expect(r.deps.charted.named).toHaveBeenCalledWith([ARRIVAL_ID]);
    r.tick(20);
    expect(r.deps.charted.named).toHaveBeenCalledTimes(1);
    // (never at hand: no try after FIRST.name s)
    const never = rig();
    never.spawn();
    never.tick(2 * FIRST.name + 2); // (just past the minute)
    const tries = never.places.resolve.mock.calls.length;
    expect(tries).toBeGreaterThan(0);
    never.tick(60);
    expect(never.places.resolve.mock.calls.length).toBe(tries);
    expect(never.deps.charted.named).not.toHaveBeenCalled();
  });

  it('sends no crossing once the stick’s been taken, nor at a held pose, and ends one flying as a pose is held', () => {
    const flown = rig();
    flown.spawn();
    flown.state.flown = true;
    flown.tick(40);
    expect(flown.traffic.cross).not.toHaveBeenCalled();
    const held = rig();
    held.spawn();
    held.state.held = { name: 'overview' };
    held.tick(120);
    expect(held.traffic.cross).not.toHaveBeenCalled();
    // (flying, then held: ended once, and none again)
    const r = rig();
    r.spawn();
    r.tick(4);
    expect(r.first.debug.lane()).toBe('g1');
    r.progress.set('g1', 0.3);
    r.state.held = { name: 'overview' };
    r.tick(1);
    expect(r.traffic.end).toHaveBeenCalledTimes(1);
    expect(r.traffic.end).toHaveBeenCalledWith('g1');
    expect(r.first.debug.lane()).toBeNull();
    r.tick(120); // (60 s of the clock)
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
    expect(r.traffic.end).toHaveBeenCalledTimes(1);
    // (reduced motion: no traffic at all, and nothing breaks)
    const still = rig({ traffic: true });
    still.spawn();
    expect(() => still.tick(40)).not.toThrow();
  });

  it('resumes a returning pilot where they left off, says so once the canvas shows, and frames it straight in', () => {
    // (parked where the Marvel planet was laid: where it is at 0 on the worlds' clock, which nothing steps here)
    const at = parkFor('marvel', [0, 0]);
    const r = rig({ saved: saveAt(at, 'marvel', 0), view: ONE });
    const ship = r.spawn();
    const want = shipOfWhere(saveAt(at, 'marvel', 0));
    expect(xyz(ship)).toEqual(xyz(want));
    expect(r.first.debug.plan()).toMatchObject({ kind: 'resume', place: 'marvel', settle: false, settled: null });
    expect(r.first.straightIn()).toBe(true);
    r.env.shown = false;
    r.env.view = PHONE;
    r.tick(3);
    expect(xyz(r.state.ship)).toEqual(xyz(want));
    r.env.shown = true;
    r.tick(40);
    expect(r.deps.charted.named).not.toHaveBeenCalled();
    expect(r.traffic.cross).not.toHaveBeenCalled();
    expect(r.deps.events.arrive).toHaveBeenCalledTimes(1);
    expect(destinationById('marvel').name).toBe('The Citadel at the End of Time');
    expect(r.deps.note).toHaveBeenCalledTimes(1);
    expect(r.deps.note).toHaveBeenCalledWith(ARRIVAL_WORDS.back('The Citadel at the End of Time'), FIRST.line);
    expect(r.first.debug.plan().settled).toBeNull(); // (a hand-made place: never settled)
    // (a generated place: its sector asked for at the start)
    const g = rig({ saved: saveAt({ x: 120400, y: 5, z: -300, heading: 1 }, SYSTEM) });
    g.spawn();
    expect(g.places.fetch).toHaveBeenCalledWith(SYSTEM);
    expect(g.first.debug.plan()).toMatchObject({ kind: 'resume', place: SYSTEM, settle: true });
  });

  it('leaves a pilot between the planets exactly where they were: a system never moves the ship', () => {
    const sys = resolvePlace(SYSTEM, { t: T0 });
    const between = { x: sys.at[0], y: sys.at[1], z: sys.at[2] - 750, heading: 0.3 }; // (inside the zone, past the second planet's band)
    const saved = saveAt(between, SYSTEM);
    const r = rig({ saved, find: (id, n) => (n >= 3 && id === SYSTEM ? resolvePlace(id, { t: T0 + 600 }) : null), missing: (id, n) => n < 3 });
    r.env.now = T0 + 600;
    r.spawn();
    const want = shipOfWhere(saved);
    r.tick(40); // (20 s of the clock: the whole of WHERE.settle)
    for (const k of ['x', 'y', 'z', 'heading']) expect(r.state.ship[k], k).toBeCloseTo(want[k], 9);
    expect(r.places.park).not.toHaveBeenCalled();
    expect(r.first.debug.plan().settled).toBe('kept');
  });

  it('keeps the pilot’s offset from a planet that has gone on round its orbit while they were away', () => {
    const d0 = resolvePlace(PLANET, { t: T0 });
    const p0 = atTime(d0, T0);
    const saved = saveAt({ x: p0[0] + 300, y: p0[1] + 20, z: p0[2] - 40, heading: 1.2 }, PLANET, T0);
    const off = (() => {
      const s = shipOfWhere(saved);
      return [s.x - p0[0], s.y - p0[1], s.z - p0[2]];
    })();
    const find = (id, n) => (n >= 3 && id === PLANET ? resolvePlace(id, { t: T0 + 600 }) : null);
    const r = rig({ saved, find, resolve: (id) => resolvePlace(id, { t: T0 + 600 }), missing: (id, n) => n < 3 });
    r.env.now = T0 + 600;
    r.spawn();
    r.env.now = T0 + 600; // (the shared clock 10 minutes on: held there while it settles)
    const tick = () => {
      r.env.n++;
      r.state.clock += 0.5;
      r.env.wall += 0.5;
      r.first.update(0.5, r.state);
    };
    tick();
    tick();
    expect(r.first.debug.plan().settled).toBeNull();
    tick();
    const p1 = atTime(resolvePlace(PLANET, { t: T0 + 600 }), T0 + 600);
    expect(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])).toBeGreaterThan(100); // (it has moved: the test means something)
    for (let i = 0; i < 3; i++) expect(xyz(r.state.ship)[i]).toBeCloseTo(p1[i] + off[i], 6);
    expect(r.first.debug.plan().settled).toBe('moved');
    const o = r.first.debug.offset();
    for (let i = 0; i < 3; i++) expect(o[i]).toBeCloseTo(off[i], 6);
    const once = xyz(r.state.ship);
    for (let i = 0; i < 10; i++) tick();
    expect(xyz(r.state.ship)).toEqual(once);
    // (the stick taken first, the window passed, a trip begun or the ship put somewhere else: not moved)
    for (const late of ['flown', 'window', 'trip', 'moved']) {
      const q = rig({ saved, find: (id, n) => (n >= (late === 'window' ? 25 : 3) && id === PLANET ? resolvePlace(id, { t: T0 + 600 }) : null), missing: () => true });
      q.env.now = T0 + 600;
      const s0 = { ...q.spawn() };
      if (late === 'flown') q.state.flown = true;
      if (late === 'trip') q.state.auto = { id: 'E:1,0:0' };
      if (late === 'moved') q.state.ship = { ...q.state.ship, x: (s0.x += 500) };
      q.tick(30);
      expect(xyz(q.state.ship), late).toEqual(xyz(s0));
      expect(q.first.debug.plan().settled, late).toBeNull();
    }
  });

  it('parks the ship off a generated body that has come onto the saved spot, within the window', () => {
    const sys = resolvePlace(SYSTEM, { t: T0 });
    const spotAt = { x: sys.at[0] + 500, y: sys.at[1], z: sys.at[2], heading: 0 };
    const saved = saveAt(spotAt, SYSTEM);
    const body = { id: 'E:1,0:3:1', at: [spotAt.x + 30, spotAt.y, spotAt.z], r: 40 }; // (the ship inside 1.25 of its radius)
    expect(30).toBeLessThan(WHERE.air * body.r + SHIP.radius);
    const off = { x: spotAt.x + 140, y: spotAt.y, z: spotAt.z, heading: 2 };
    for (const late of [false, true]) {
      const r = rig({ saved, find: (id, n) => (n >= 2 ? resolvePlace(id, { t: T0 }) : null), missing: (id, n) => n < 2, park: (id) => (id === body.id ? off : null) });
      r.spawn();
      const from = [r.state.ship.x, r.state.ship.z];
      r.tick(late ? 22 : 3); // (past WHERE.settle, 11 s of the clock, or 1.5 s)
      r.env.bodies = [body];
      r.tick(5);
      if (late) {
        expect(r.places.park).not.toHaveBeenCalled();
        expect(xyz(r.state.ship)).toEqual(xyz(shipOfWhere(saved)));
        continue;
      }
      expect(r.places.park).toHaveBeenCalledTimes(1);
      expect(r.places.park).toHaveBeenCalledWith(body.id, from);
      expect(r.state.ship).toMatchObject(off);
      expect(r.first.debug.plan().settled).toBe('parked');
    }
  });

  it('starts where a link says, save or none, with no line, crossing or gentle minute', () => {
    const saved = saveAt(CLEAR, null);
    for (const [link, park] of [
      ['aurelia', null],
      [PLANET, { x: 120500, y: 4, z: 900, heading: 0.4 }],
    ]) {
      const r = rig({ saved, park: (id) => (id === PLANET ? park : null) });
      const ship = r.spawn({ link });
      const want = park ?? parkFor('aurelia', [0, 0]);
      expect(xyz(ship), link).toEqual(xyz(want));
      expect(r.first.debug.plan().kind).toBe('link');
      r.tick(40);
      expect(r.deps.note, link).not.toHaveBeenCalled();
      expect(r.traffic.cross, link).not.toHaveBeenCalled();
      expect(r.deps.events.arrive, link).not.toHaveBeenCalled();
      expect(r.kept(), link).toEqual(saved); // (unchanged: the ship hasn't moved for the cadence to write)
      expect(r.first.straightIn()).toBe(false);
    }
    // (a link whose sector hasn't come: the jump once it does)
    const far = rig({ missing: (id) => id === 'E:9,0:0' });
    far.spawn({ link: 'E:9,0:0' });
    expect(far.deps.travel).toHaveBeenCalledWith('E:9,0:0', 'hyper');
    // (the same link as the way back up out of that place's flight: put over its air by the scene, no jump)
    const up = rig({ missing: (id) => id === 'E:9,0:0' });
    up.deps.rise = vi.fn();
    const risen = createFirstMinute(up.deps);
    risen.started(risen.start({ link: 'E:9,0:0', risen: true }));
    expect(up.deps.rise).toHaveBeenCalledWith('E:9,0:0');
    expect(up.deps.travel).not.toHaveBeenCalled();
    expect(risen.debug.plan()).toMatchObject({ kind: 'link', travel: true, rise: true });
    // (a scene with no way to do so: the jump, as before)
    const old = rig({ missing: (id) => id === 'E:9,0:0' });
    old.first.started(old.first.start({ link: 'E:9,0:0', risen: true }));
    expect(old.deps.travel).toHaveBeenCalledWith('E:9,0:0', 'hyper');
    // (a pick: today's start, the gentle minute as before)
    const pick = rig();
    pick.spawn({ sel: 'marvel' });
    expect(pick.first.debug.plan().kind).toBe('sel');
    expect(pick.deps.events.arrive).toHaveBeenCalledTimes(1);
    expect(pick.first.straightIn()).toBe(false);
  });

  it('sets the traffic’s crew for the sector the ship starts in, Rick’s pocket among them for a pick', () => {
    const rm = SECTORS.rickmorty.origin;
    const pocket = { x: rm[0] + 2500, y: rm[1] + 1800, z: rm[2] + 1500, heading: 0.3 };
    expect(mapSectorOf(pocket.x, pocket.y, pocket.z)).toBe('rickmorty');
    // (a pilot who left the ship in the pocket doesn't resume there: the page sends them on to the
    // Curve, curve/wayIn.js's fromSave, and the map arrives by the home system with its traffic)
    const r = rig({ saved: saveAt(pocket, null) });
    r.spawn();
    expect(r.first.debug.plan().kind).toBe('arrival');
    expect(r.deps.crew).toHaveBeenCalledTimes(1);
    expect(r.deps.crew).toHaveBeenCalledWith('main');
    // (the arrival, by the home system)
    const a = rig();
    a.spawn();
    expect(a.deps.crew).toHaveBeenCalledWith('main');
    // (a pick of one of Rick's worlds: the ship spawn() parked there, not the plan's)
    const pick = rig();
    pick.first.start({ sel: 'nuptia' });
    pick.first.started({ ...pocket, speed: 0 });
    expect(pick.deps.crew).toHaveBeenCalledWith('rickmorty');
    // (a start Rick's portal takes over, and one in a pocket universe: the same, once)
    for (const q of [rig({ take: () => 'rickmorty' }), rig({ shared: false })]) {
      q.spawn();
      expect(q.deps.crew).toHaveBeenCalledTimes(1);
    }
  });

  it('reads and writes nothing in a pocket universe, and starts as startAt does', () => {
    const r = rig({ shared: false, saved: saveAt(CLEAR) });
    const ship = r.spawn();
    expect(xyz(ship)).toEqual(xyz(startAt(stream(11))));
    expect(r.first.debug.plan().kind).toBe('fallback');
    expect(r.first.straightIn()).toBe(false);
    r.tick(80, { move: r.fly(2) });
    r.first.heard({ type: 'place', what: 'dock', id: STATION });
    r.deps.win.dispatchEvent(new Event('pagehide'));
    r.first.dispose();
    expect(r.local.io.reads).toBe(0);
    expect(r.local.io.writes).toEqual([]);
    expect(r.deps.note).not.toHaveBeenCalled();
  });

  describe('the saves', () => {
    // a ship spawned and then put at a clear spot, the cadence's first look taken
    const flying = (o = {}) => {
      const r = rig({ view: PHONE, ...o });
      r.spawn();
      r.state.ship = { ...r.state.ship, ...CLEAR };
      r.tick(1);
      return r;
    };
    it('writes on its cadence: after 5 s and 20 units, at the shared clock’s time', () => {
      const r = flying();
      const nows = [];
      r.deps.now.mockImplementation(() => (nows.push(r.env.now), r.env.now));
      let at = null; // (the shared clock at the update that wrote)
      for (let i = 0; i < 12; i++) {
        r.tick(1, { move: r.fly(25 / 12) }); // (25 units over 6 s)
        if (at === null && r.local.io.writes.length) at = r.env.now;
      }
      expect(r.local.io.writes).toHaveLength(1);
      const w = r.local.io.writes[0].data;
      expect(w.t).toBe(at);
      expect(nows).toContain(w.t);
      expect(shipOfWhere(w).x).toBeGreaterThan(20 - 0.01);
      const slow = flying();
      slow.tick(120, { move: slow.fly(10 / 120) }); // (10 units over 60 s)
      expect(slow.local.io.writes).toEqual([]);
    });
    it('writes at once when the place changes', () => {
      const r = flying();
      r.env.here = SYSTEM;
      r.tick(1);
      expect(r.local.io.writes).toHaveLength(1);
      expect(r.local.io.writes[0].data.place).toBe(SYSTEM);
    });
    it('writes nothing held, diving, on foot, crashing, jumping or frozen', () => {
      const guards = {
        held: (r) => (r.state.held = { name: 'overview' }),
        dive: (r) => (r.state.dive = { id: PLANET }),
        'on foot': (r) => (r.env.onFoot = true),
        crash: (r) => (r.state.crash = { age: 0 }),
        jump: (r) => (r.state.jump = { id: SYSTEM }),
        frozen: (r) => (r.env.frozen = true),
      };
      for (const [name, set] of Object.entries(guards)) {
        const r = flying();
        set(r);
        r.tick(60, { move: r.fly(2) }); // (30 s of moving)
        r.env.here = SYSTEM;
        r.tick(2);
        expect(r.local.io.writes, name).toEqual([]);
      }
    });
    it('writes nothing in a generated body’s air, a station’s or the Maw’s pull', () => {
      const spots = {
        'a body’s air': (r) => (r.env.bodies = [{ id: PLANET, at: [CLEAR.x + 30, CLEAR.y, CLEAR.z], r: 40 }]),
        'a station’s': (r) => (r.env.solids = [{ id: STATION, at: [CLEAR.x, CLEAR.y, CLEAR.z + 20], r: 30 }]),
        'the Maw’s pull': (r) => (r.state.ship = { ...r.state.ship, x: MAW.at[0] + MAW.reach, y: MAW.at[1], z: MAW.at[2] }),
      };
      for (const [name, set] of Object.entries(spots)) {
        const r = flying();
        set(r);
        r.tick(60, { move: (s) => ({ x: s.x + 0.1 }) });
        r.env.here = SYSTEM;
        r.tick(2);
        expect(r.local.io.writes, name).toEqual([]);
      }
    });
    it('writes at once when a place is docked or arrived at, keeping every guard', () => {
      for (const what of ['dock', 'arrive']) {
        const r = flying();
        r.first.heard({ type: 'place', what, id: STATION });
        expect(r.local.io.writes, what).toHaveLength(1);
        expect(r.local.io.writes[0].data.place).toBe(STATION);
        for (const [name, set] of Object.entries({
          held: (q) => (q.state.held = { name: 'overview' }),
          frozen: (q) => (q.env.frozen = true),
          'in a station’s air': (q) => (q.env.solids = [{ id: STATION, at: [CLEAR.x, CLEAR.y, CLEAR.z + 20], r: 30 }]),
        })) {
          const q = flying();
          set(q);
          q.first.heard({ type: 'place', what, id: STATION });
          expect(q.local.io.writes, `${what}, ${name}`).toEqual([]);
        }
      }
    });
    it('writes where the dive began, with the planet as the place, as it hands over to the planet’s page', () => {
      const r = flying();
      r.tick(6, { move: r.fly(4) });
      const p = { ...r.state.ship };
      r.state.dive = { id: PLANET, generated: true };
      r.tick(6, { move: r.fly(30) });
      for (const what of ['turned', 'cancel']) r.first.heard({ type: 'land', what, id: PLANET });
      const before = r.local.io.writes.length;
      r.first.heard({ type: 'land', what: 'hand', id: PLANET });
      expect(r.local.io.writes).toHaveLength(before + 1);
      const w = r.local.io.writes.at(-1).data;
      expect(w.place).toBe(PLANET);
      for (let i = 0; i < 3; i++) expect(xyz(shipOfWhere(w))[i]).toBeCloseTo(xyz(p)[i], 1);
      // (turned back or cancelled: nothing)
      const q = flying();
      q.state.dive = { id: PLANET, generated: true };
      for (const what of ['turned', 'cancel']) q.first.heard({ type: 'land', what, id: PLANET });
      expect(q.local.io.writes).toEqual([]);
    });
    it('writes the dive’s ship at the shared clock’s time it was taken, so a resume puts its offset from the moving planet back', () => {
      const r = flying();
      r.tick(6, { move: r.fly(4) });
      const p = { ...r.state.ship };
      const t1 = r.env.now; // (the shared clock as the ship last passed every guard)
      r.state.dive = { id: PLANET, generated: true };
      r.tick(6, { move: r.fly(30) });
      r.env.now += 300; // (a long way down: the planet goes on round its orbit)
      r.first.heard({ type: 'land', what: 'hand', id: PLANET });
      const w = r.local.io.writes.at(-1).data;
      expect(w.place).toBe(PLANET);
      expect(w.t).toBe(t1);
      const then = atTime(resolvePlace(PLANET, { t: t1 }), t1);
      const off = [p.x - then[0], p.y - then[1], p.z - then[2]];
      // (the resume, ten minutes on: settled once the planet's sector is at hand)
      const later = t1 + 600;
      const q = rig({ saved: w, find: (id, n) => (n >= 2 && id === PLANET ? resolvePlace(id, { t: later }) : null), missing: (id, n) => n < 2 });
      q.env.now = later;
      q.spawn();
      q.tick(2); // (settled on the second: the shared clock then is q.env.now)
      expect(q.first.debug.plan().settled).toBe('moved');
      const now = atTime(resolvePlace(PLANET, { t: later }), q.env.now);
      expect(Math.hypot(now[0] - then[0], now[1] - then[1], now[2] - then[2])).toBeGreaterThan(50); // (it has moved: the test means something)
      for (let i = 0; i < 3; i++) expect(xyz(q.state.ship)[i]).toBeCloseTo(now[i] + off[i], 1);
    });
    it('looks a few times a second, not on every frame, and still writes a change of place within a look', () => {
      const r = flying();
      const looks = ['here', 'bodies', 'onFoot', 'frozen'];
      for (const k of looks) r.deps[k].mockClear();
      r.tick(60, { dt: 1 / 60, move: r.fly(1) }); // (a second of frames, flying)
      for (const k of looks) expect(r.deps[k].mock.calls.length, k).toBeLessThanOrEqual(1 / LOOK + 1);
      expect(r.local.io.writes).toEqual([]);
      r.env.here = SYSTEM;
      r.tick(Math.ceil(LOOK * 60) + 1, { dt: 1 / 60 });
      expect(r.local.io.writes).toHaveLength(1);
      expect(r.local.io.writes[0].data.place).toBe(SYSTEM);
    });
    it('writes as the page goes, and as the scene goes, then listens no more', () => {
      const r = flying();
      r.deps.win.dispatchEvent(new Event('pagehide'));
      expect(r.local.io.writes).toHaveLength(1);
      r.deps.doc.hidden = true;
      r.deps.doc.dispatchEvent(new Event('visibilitychange'));
      expect(r.local.io.writes).toHaveLength(2);
      r.first.dispose();
      expect(r.local.io.writes).toHaveLength(3);
      r.deps.win.dispatchEvent(new Event('pagehide'));
      r.deps.doc.dispatchEvent(new Event('visibilitychange'));
      expect(r.local.io.writes).toHaveLength(3);
      // (shown again: nothing)
      const shownAgain = flying();
      shownAgain.deps.doc.dispatchEvent(new Event('visibilitychange'));
      expect(shownAgain.local.io.writes).toEqual([]);
      // (held: nothing)
      const held = flying();
      held.state.held = { name: 'overview' };
      held.deps.win.dispatchEvent(new Event('pagehide'));
      expect(held.local.io.writes).toEqual([]);
    });
    it('writes nothing once the site is starting over, however it’s asked', () => {
      const r = flying();
      r.deps.win.dispatchEvent(new Event(RESTARTING));
      r.local.m.delete(WHERE.key); // (as forgetVisit does)
      r.tick(60, { move: r.fly(25 / 12) });
      r.env.here = SYSTEM;
      r.tick(2);
      r.first.heard({ type: 'place', what: 'dock', id: STATION });
      r.first.heard({ type: 'land', what: 'hand', id: PLANET });
      expect(r.first.save('check')).toBe(false);
      r.deps.win.dispatchEvent(new Event('pagehide'));
      r.deps.doc.hidden = true;
      r.deps.doc.dispatchEvent(new Event('visibilitychange'));
      r.first.dispose();
      expect(r.local.io.writes).toEqual([]);
      expect(r.local.m.has(WHERE.key)).toBe(false);
    });
    it('writes nothing for a resume by a generated place till it has settled, so its place and time stay the save’s', () => {
      const saved = saveAt({ x: 120400, y: 5, z: -300, heading: 1 }, PLANET);
      const r = rig({ saved, missing: () => true });
      r.spawn();
      r.tick(4, { move: r.fly(10) });
      r.deps.win.dispatchEvent(new Event('pagehide'));
      expect(r.local.io.writes).toEqual([]);
      expect(r.kept()).toEqual(saved);
    });
    it('moves nothing of the ship when another tab writes', () => {
      const r = flying();
      const was = { ...r.state.ship };
      r.deps.win.dispatchEvent(Object.assign(new Event('storage'), { key: WHERE.key, newValue: JSON.stringify({ v: 1, data: saveAt({ x: 9e5, y: 0, z: 0, heading: 0 }) }) }));
      r.saves.set(WHERE.key, saveAt({ x: 8e5, y: 0, z: 0, heading: 0 }));
      r.tick(4);
      expect(r.state.ship).toEqual(was);
    });
  });

  it('brings Rick’s cruiser out of the cockpit’s portal in his dimension, once, and the arrival gives way', () => {
    let given = ['curve'];
    const r = rig({ take: () => given.shift() ?? null });
    r.spawn();
    expect(r.first.debug.plan().kind).toBe('arrival');
    expect(r.first.portalDue({ kind: 'cruiser', ship: null })).toBe(false); // (no ship yet)
    r.tick(1);
    expect(r.first.portalDue({ ...r.state, kind: 'falcon' })).toBe(false);
    expect(r.first.portalDue({ ...r.state, kind: 'cruiser' })).toBe(true);
    expect(r.first.portalDue({ ...r.state, kind: 'cruiser' })).toBe(false); // (once)
    // (pending at the spawn: no line, no crossing)
    r.tick(40);
    expect(r.deps.note).not.toHaveBeenCalled();
    expect(r.traffic.cross).not.toHaveBeenCalled();
    expect(r.first.debug.line()).toBeNull();
    expect(r.first.debug.lane()).toBeNull();
    // (gone stale: 12 s of the wall's)
    const stale = rig({ take: () => 'curve' });
    stale.spawn();
    stale.tick(1);
    stale.env.wall += 12.5;
    expect(stale.first.portalDue({ ...stale.state, kind: 'cruiser' })).toBe(false);
    // (heard as the map's already up: taken again, its 12 s from then, and a frame asked for)
    given = ['curve'];
    const up = rig();
    up.spawn();
    up.tick(1);
    up.deps.takeArrival.mockImplementation(() => given.shift() ?? null);
    up.deps.win.dispatchEvent(new Event('tp:arrive'));
    expect(up.deps.invalidate).toHaveBeenCalledTimes(1);
    up.env.wall += 11.5;
    expect(up.first.portalDue({ ...up.state, kind: 'cruiser' })).toBe(true);
    // (and for no other ship)
    const falcon = rig({ take: () => 'rickmorty' });
    falcon.spawn();
    for (let i = 0; i < 30; i++) {
      falcon.tick(1);
      expect(falcon.first.portalDue({ ...falcon.state, kind: 'falcon' })).toBe(false);
    }
  });

  it('frames only a resume straight in', () => {
    const at = { resume: { saved: saveAt(CLEAR) }, arrival: {}, sel: { sel: 'marvel' }, link: { link: 'aurelia' }, fallback: { shared: false } };
    for (const [kind, o] of Object.entries(at)) {
      const r = rig({ saved: o.saved, shared: o.shared ?? true });
      r.spawn({ sel: o.sel, link: o.link });
      expect(r.first.debug.plan().kind).toBe(kind);
      expect(r.first.straightIn(), kind).toBe(kind === 'resume');
    }
    expect(ARRIVAL_FRAME.w).toBe(1280);
  });
});
