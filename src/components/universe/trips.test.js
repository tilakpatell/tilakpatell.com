import { afterEach, describe, expect, it, vi } from 'vitest';
import { POD_GOAL, createTrips, worldPark } from './trips';
import { POD_REACH } from './signatures/pod';
import { setWorldsTime, worldMoved, worldsLaid } from './worldsNow';
import { STATIONS_ORBIT } from './systems';
import { driveById, parkFor } from './nav';
import { OVERDRIVE, forward, goalAt, orbiting, spawn } from './ship';
import { SECTORS } from './layout';
import { JAMMED, jumpState } from './words';
import { resolvePlace } from './places/resolve';
import { atTime } from './places/ids';
import { followPark, parkPlace } from './places/park';

// (the deps as scene.js passes them: the page's props, the powers and the
// arms are thunks, read when they're needed, never when the trips are made)
const make = ({ state = {}, props = {}, deps = {} } = {}) => {
  const events = [];
  const st = { ship: { ...spawn('home') }, auto: null, jump: null, then: null, note: null, crash: null, dive: null, hyperAt: null, interdicted: false, stats: {}, view: 'chase', seat: 'chase', lastInput: 0, flown: true, yaw: 0, ...state };
  let now = { drive: 'super', frozen: false, ...props };
  const powers = { cancel() {} };
  const unique = { clear() {} };
  const trips = createTrips({
    state: st, props: () => now, emit: (e) => events.push(e),
    pilots: { pose: () => null }, powers: () => powers, unique: () => unique,
    heard() {}, retarget() {}, invalidate() {}, reduced: false, onFoot: () => false, wall: () => 100, settle() {}, ...deps,
  });
  return { state: st, events, trips, setProps: (next) => { now = { ...now, ...next }; } };
};
afterEach(() => vi.useRealTimers());

describe('trips (the scene’s travel, moved out)', () => {
  it('a jump comes round onto a line clear of a star standing between, and straight onto its place with none', () => {
    const straight = make();
    expect(straight.trips.travel('marvel', 'hyper')).toBe(true);
    const s = straight.state.ship;
    const { park, dir } = straight.state.jump;
    const l = Math.hypot(park.x - s.x, (park.y ?? 0) - s.y, park.z - s.z);
    expect(dir[0]).toBeCloseTo((park.x - s.x) / l, 9);
    expect(dir[2]).toBeCloseTo((park.z - s.z) / l, 9);
    // a star a tenth of the way along it
    const star = { id: 'star', at: [s.x + dir[0] * l * 0.1, s.y + dir[1] * l * 0.1, s.z + dir[2] * l * 0.1], r: l * 0.01 };
    const round = make({ deps: { solids: () => [star] } });
    round.trips.travel('marvel', 'hyper');
    const d = round.state.jump.dir;
    expect(Math.hypot(...d)).toBeCloseTo(1, 9);
    const c = star.at.map((v, i) => v - [s.x, s.y, s.z][i]);
    const along = c[0] * d[0] + c[1] * d[1] + c[2] * d[2];
    const off = Math.sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2 - along * along);
    expect(off).toBeGreaterThan(star.r * 1.4);
    expect(round.state.jump.park).toEqual(park); // (and out at its place all the same)
  });
  it('flies to a place on super speed, parked as nav.js parks it', () => {
    const { state, trips } = make();
    expect(trips.travel('marvel', 'super')).toBe(true);
    const park = parkFor('marvel', [state.ship.x, state.ship.z]);
    expect(state.auto).toEqual({ id: 'marvel', park, od: OVERDRIVE, world: { park, t: 0 } });
  });
  it('moves a hand-made world’s park on with it, as far as the world goes: the ship carried beside it stays on its park', () => {
    for (const id of [...(STATIONS_ORBIT ? ['projects'] : []), 'marvel']) {
      const t0 = 1_800_000_000;
      const { state, trips } = make({ state: { worldT: t0 } });
      trips.travel(id, 'super');
      const park = state.auto.park;
      expect(state.auto.world).toEqual({ park, t: t0 });
      // a minute on: the park has gone with the world, by the step worldCarry.js carries a ship by
      state.worldT = t0 + 60;
      trips.followPlace();
      const d = worldMoved(id, t0, t0 + 60);
      expect(Math.hypot(...d), id).toBeGreaterThan(id === 'projects' ? 15 : 5); // (a station: 0.72 a second since its ring moved out of the sun's glow, 2026-12-12, by Kepler's law 1/√1.39 of the 0.85 before; it was a unit; 0.3 on the ring of 1,600, 2026-12-17)
      expect([state.auto.park.x, state.auto.park.y, state.auto.park.z], id).toEqual([park.x + d[0], park.y + d[1], park.z + d[2]]);
      expect(state.auto.park.heading).toBe(park.heading);
      // the jump comes out where the world is at its flash, not where it was when the trip set off
      const flash = (later) => {
        setWorldsTime(t0);
        const j = make({ state: { worldT: t0 } });
        j.trips.travel(id, 'hyper');
        j.state.worldT = setWorldsTime(t0 + later);
        const out = j.trips.outOfJump(j.state.jump);
        worldsLaid();
        return out;
      };
      const [now, then] = [flash(0), flash(60)];
      expect([then.x - now.x, then.z - now.z].map((v, k) => v - d[2 * k]).every((v) => Math.abs(v) < 1e-6), id).toBe(true);
    }
    // a place that stands still (the Maw: every world goes round a star since 2026-12-06): its park is the one
    // worked out, the same object
    const { state, trips } = make({ state: { worldT: 1_800_000_000 } });
    trips.travel('maw', 'super');
    const park = state.auto.park;
    state.worldT += 600;
    trips.followPlace();
    expect(state.auto.park).toBe(park);
    expect(worldPark('maw', { park, t: 0 }, 600)).toBe(park);
  });
  it('jumps with the jump charged, and goes on super speed saying why when it isn’t', () => {
    const a = make();
    a.trips.travel('marvel', 'hyper');
    expect([a.state.jump?.phase, a.state.auto]).toEqual(['align', null]);
    const b = make({ state: { hyperAt: 98 } });
    b.trips.travel('marvel', 'hyper');
    expect(b.state.auto.od).toBe(OVERDRIVE);
    expect(b.events).toContainEqual({ type: 'hyper', why: 'charging', wait: 3 });
    expect(b.state.note.text).toBe(`${jumpState(false, 3)}: super speed instead`);
    const c = make({ state: { interdicted: true } });
    c.trips.travel('marvel', 'hyper');
    expect(c.state.note.text).toBe(JAMMED.long);
  });
  it('is simply there with reduced motion, and says so after the page’s own pick', () => {
    vi.useFakeTimers();
    const { state, events, trips } = make({ deps: { reduced: true } });
    const park = parkFor('marvel', [state.ship.x, state.ship.z]);
    trips.travel('marvel');
    expect([state.ship.x, state.ship.z, state.auto]).toEqual([park.x, park.z, null]);
    expect(events.some((e) => e.type === 'arrived')).toBe(false);
    vi.runAllTimers();
    expect(events).toContainEqual({ type: 'arrived', id: 'marvel', done: true });
  });
  it('jumps to a wider orbit the ship can still land from, including with reduced motion', () => {
    for (const reduced of [false, true]) {
      const { state, trips } = make({ deps: { reduced, aspect: () => 390 / 844 } });
      trips.travel('marvel', 'hyper');
      if (!reduced) trips.arriveAt(trips.outOfJump(state.jump));
      const p = goalAt('marvel');
      expect(Math.hypot(state.ship.x - p.at[0], state.ship.z - p.at[2])).toBeGreaterThan(10 * p.r);
      expect(orbiting(state.ship, null, state.arrived)).toBe('marvel');
      expect(state.ship.speed).toBe(0);
    }
  });
  it('flies to your cargo pod, parked inside its reach on the side you come from; none without one', () => {
    const at = [spawn('home').x + 900, 0, spawn('home').z];
    const { state, trips } = make({ deps: { pod: () => ({ crew: 'rv', at, lots: [] }) } });
    expect(trips.travel(POD_GOAL, 'super')).toBe(true);
    expect(state.auto.id).toBe(POD_GOAL);
    const p = state.auto.park;
    expect(Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2])).toBeLessThan(POD_REACH);
    expect(p.x).toBeLessThan(at[0]); // (between the ship and the pod)
    expect(make({ deps: { pod: () => null } }).trips.travel(POD_GOAL, 'super')).toBe(false);
  });
  it('goes to your cargo pod by the portal when it’s in the other sector of the map', () => {
    const o = SECTORS.rickmorty.origin;
    const { state, trips } = make({ state: { ship: { ...spawn(null), x: o[0], y: 0, z: o[2] + 500 } }, deps: { pod: () => ({ crew: 'rv', at: [spawn('home').x + 50, 0, spawn('home').z], lots: [] }) } });
    expect(trips.travel(POD_GOAL, 'super')).toBe(true);
    expect([state.auto.id, state.then]).toEqual(['rmportal-back', { id: POD_GOAL, drive: 'super', name: null }]);
  });
  it('goes by the portal into the other sector, and on from its far end', () => {
    const o = SECTORS.rickmorty.origin;
    const { state, trips } = make({ state: { ship: { ...spawn(null), x: o[0], y: 0, z: o[2] + 500 } } });
    trips.travel('marvel', 'super');
    expect([state.auto.id, state.then]).toEqual(['rmportal-back', { id: 'marvel', drive: 'super', name: null }]);
  });
  it('won’t go nowhere, on foot, frozen or mid-crash', () => {
    expect(make().trips.travel('nope')).toBe(false);
    expect(make({ deps: { onFoot: () => true } }).trips.travel('marvel')).toBe(false);
    expect(make({ props: { frozen: true } }).trips.travel('marvel')).toBe(false);
    expect(make({ state: { crash: {} } }).trips.travel('marvel')).toBe(false);
  });
  it('keeps the plotted next leg intact while a portal is taking the ship through', () => {
    let crossing = true;
    const next = { id: 'marvel', drive: 'super' };
    const { trips, state } = make({ state: { then: next }, deps: { crossing: () => crossing } });
    expect(trips.travel('potter', 'hyper')).toBe(false);
    expect([state.jump, state.auto, state.then]).toEqual([null, null, next]);
    crossing = false;
    expect(trips.travel(next.id, next.drive)).toBe(true);
    expect(state.auto.id).toBe('marvel');
  });
  it('drops a trip and tells the page', () => {
    const { state, events, trips } = make();
    trips.travel('marvel');
    trips.dropAuto();
    expect([state.auto, state.then]).toEqual([null, null]);
    expect(events.at(-1)).toEqual({ type: 'arrived', id: 'marvel', done: false });
  });
  it('reads the page’s props as they are now, not as they were when it was made', () => {
    const { state, trips, setProps } = make();
    setProps({ frozen: true });
    expect(trips.travel('marvel')).toBe(false);
    setProps({ frozen: false, drive: 'cruise' });
    expect(trips.navTo('marvel')).toBe(true);
    expect(state.auto.od).toBe(driveById('cruise').od);
    expect(state.auto.od).not.toBe(OVERDRIVE);
  });
  it('has no war front to go to', () => {
    const { state, trips } = make();
    expect(trips.travel('front', 'super')).toBe(false);
    expect(state.auto).toBeFalsy();
    expect(trips.frontSpace).toBeUndefined();
  });
  it('can be made before the powers and the arms exist, as scene.js makes it, and reads them only on a jump', () => {
    let powers;
    let unique;
    const { state, trips } = make({ deps: { powers: () => powers, unique: () => unique } });
    powers = { cancel: vi.fn() };
    unique = { clear: vi.fn() };
    trips.travel('marvel', 'super');
    expect([powers.cancel, unique.clear].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    trips.dropAuto();
    trips.travel('marvel', 'hyper');
    expect(state.jump?.phase).toBe('align');
    expect([powers.cancel, unique.clear].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });
});
describe('trips to generated places', () => {
  const resolve = (id) => resolvePlace(id, { t: 0 });
  const id = 'E:1,0:0:0';
  const xyz = (k) => ({ x: k.x, y: k.y, z: k.z, heading: k.heading });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  it('flies to a planet in any spelling, re-parked on it as its orbit carries it', () => {
    const { state, trips } = make({ state: { spaceT: 0 }, deps: { resolve } });
    expect(trips.travel('e:1,0:0:0', 'super')).toBe(true);
    const d = resolve(id);
    const park = parkPlace(d, [spawn('home').x, spawn('home').z], 0);
    expect(state.auto.id).toBe(id);
    expect(xyz(state.auto.park)).toEqual(xyz(park));
    expect(state.auto.space.goals[id]).toMatchObject({ id, r: d.r, reach: d.reach });
    state.spaceT = 600;
    trips.followPlace();
    expect(xyz(state.auto.park)).toEqual(xyz(followPark(d, park, 600)));
    expect(state.auto.space.goals[id].at).toEqual(atTime(d, 600));
  });
  it('comes out of a jump where the place is at the flash', () => {
    const { state, trips } = make({ state: { spaceT: 0 }, deps: { resolve } });
    trips.travel(id, 'hyper');
    state.spaceT = 900;
    const out = trips.outOfJump(state.jump);
    const d = resolve(id);
    const [x, y, z] = atTime(d, 900);
    const distance = Math.hypot(x - out.x, y - out.y, z - out.z);
    expect(distance).toBeGreaterThan(5 * d.r);
    expect(distance).toBeCloseTo(state.arrived.orbit, 8);
    expect(state.arrived.id).toBe(id);
    const [fx, fz] = forward(out.heading);
    expect((fx * (x - out.x) + fz * (z - out.z)) / Math.hypot(x - out.x, z - out.z)).toBeCloseTo(1, 8);
  });
  const far = 'E:10,0:0';
  const hops = { controls: { longJump: 'hops' } };
  const hopDeps = { resolve, range: () => 2 };
  const finish = ({ trips, state }) => {
    trips.arriveAt(trips.outOfJump(state.jump));
    state.jump = null;
  };
  it('makes a long jump directly by default and leaves no further legs', () => {
    const run = make({ state: { spaceT: 0 }, deps: hopDeps });
    expect(run.trips.travel(far, 'hyper')).toBe(true);
    expect(run.state.jump.id).toBe(far);
    finish(run);
    run.trips.continueHops();
    expect(run.state.jump).toBeNull();
    expect(run.state.arrived.id).toBe(far);
  });
  it('flies the ranged hops when selected, waiting for charge between them and finishing once', () => {
    const run = make({ state: { spaceT: 0 }, props: hops, deps: hopDeps });
    const { state, trips, events } = run;
    trips.travel(far, 'hyper');
    const { n } = state.hop;
    expect(n).toBeGreaterThan(1);
    for (let k = 1; k < n; k++) {
      expect(state.hop.k).toBe(k);
      finish(run);
      state.hyperAt = 99;
      trips.continueHops();
      expect(state.jump).toBeNull();
      state.hyperAt = null;
      trips.continueHops();
    }
    expect(state.jump.id).toBe(far);
    finish(run);
    trips.continueHops();
    expect([state.hop, state.jump]).toEqual([null, null]);
    expect(events.filter(e => e.type === 'hopRoute').map(e => e.active)).toEqual([true, false]);
  });
  it('can stop queued hops during a jump without interrupting its landing', () => {
    const run = make({ state: { spaceT: 0 }, props: hops, deps: hopDeps });
    const { trips, state } = run;
    trips.travel(far, 'hyper');
    const first = state.jump;
    expect(trips.stopHops()).toBe(true);
    expect(state.jump).toBe(first);
    finish(run);
    trips.continueHops();
    expect([state.hop, state.jump, trips.stopHops()]).toEqual([null, null, false]);
    expect(state.arrived.id).toBe(first.id);
  });
  it('discards a later hop whose sector finishes loading after Stop hops', async () => {
    let fetched;
    const fetch = () => new Promise(done => { fetched = done; });
    const run = make({ state: { spaceT: 0 }, props: hops, deps: {
      ...hopDeps, resolve: vi.fn().mockReturnValueOnce(resolve(far)), missing: () => true, fetch,
    } });
    run.trips.travel(far, 'hyper');
    finish(run);
    run.trips.continueHops();
    expect(run.state.pending.id).toBe(far);
    run.trips.stopHops();
    fetched(resolve(far));
    await flush();
    run.trips.continueHops();
    expect([run.state.hop, run.state.pending, run.state.jump]).toEqual([null, null, null]);
  });
  it('won’t go to a place that isn’t there, or one it can’t fetch', () => {
    expect(make({ deps: { resolve } }).trips.travel('E:1,0:0:99')).toBe(false);
    expect(make({ deps: { resolve: () => null } }).trips.travel('E:9,0:0')).toBe(false);
    // (its sector is at hand and holds nothing there: no wait, no fetch)
    const fetch = vi.fn(async () => null);
    const none = make({ deps: { resolve, fetch, missing: () => false } });
    expect(none.trips.travel('E:1,0:0:99')).toBe(false);
    expect([none.state.pending, fetch.mock.calls.length]).toEqual([null, 0]);
  });
  it('drops a destination fetch that completes during a portal crossing', async () => {
    let crossing = false;
    const { trips, state, events } = make({ state: { spaceT: 0 }, deps: { crossing: () => crossing, fetch: async () => resolve(id), missing: () => true } });
    expect(trips.travel(id, 'hyper')).toBe(true);
    crossing = true;
    await flush();
    expect([state.pending, state.jump, state.auto]).toEqual([null, null, null]);
    expect(events).toContainEqual({ type: 'arrived', id, done: false });
    expect(trips.travel(id, 'hyper')).toBe(false);
  });
  it('waits for a place whose sector isn’t made yet, then goes, unless something came first', async () => {
    let land;
    const fetch = vi.fn(() => new Promise((r) => { land = r; }));
    // (resolve still misses when the fetch lands: the trip goes with what landed, never resolving again)
    const missing = () => true;
    const a = make({ state: { spaceT: 0 }, deps: { resolve: () => null, fetch, missing } });
    expect(a.trips.travel(id, 'super')).toBe(true);
    expect([a.state.auto, a.state.pending]).toEqual([null, { id, drive: 'super' }]);
    land(resolve(id));
    await flush();
    expect([a.state.auto?.id, a.state.pending]).toEqual([id, null]);
    expect(xyz(a.state.auto.park)).toEqual(xyz(parkPlace(resolve(id), [spawn('home').x, spawn('home').z], 0)));
    expect(fetch).toHaveBeenCalledTimes(1);
    const b = make({ state: { spaceT: 0 }, deps: { resolve: () => null, fetch, missing } });
    b.trips.travel(id, 'super');
    b.trips.travel('marvel', 'super');
    land(resolve(id));
    await flush();
    expect(b.state.auto.id).toBe('marvel');
    const c = make({ state: { spaceT: 0 }, deps: { resolve: () => null, fetch, missing } });
    c.trips.travel(id, 'super');
    c.trips.dropAuto();
    land(resolve(id));
    await flush();
    expect(c.state.auto).toBeNull();
    const d = make({ deps: { resolve: () => null, fetch: async () => null, missing } });
    d.trips.travel('E:9,0:0', 'super');
    await flush();
    expect(d.events.at(-1)).toEqual({ type: 'arrived', id: 'E:9,0:0', done: false });
    const e = make({ deps: { resolve: () => null, fetch: async () => { throw new Error('the pool went away'); }, missing } });
    e.trips.travel('E:9,0:0', 'super');
    await flush();
    expect([e.state.pending, e.events.at(-1)]).toEqual([null, { type: 'arrived', id: 'E:9,0:0', done: false }]);
  });
  it('marks a trip’s end as an arrival, each time afresh, and a dropped one or a new one as none', () => {
    const { state, events, trips } = make({ state: { spaceT: 0 }, deps: { resolve } });
    trips.travel(id);
    trips.endTrip(id);
    const first = state.arrived;
    expect([state.auto, first]).toEqual([null, { id }]);
    expect(events.at(-1)).toEqual({ type: 'arrived', id, done: true });
    trips.travel(id);
    expect(state.arrived).toBeNull();
    trips.endTrip(id);
    expect(state.arrived).not.toBe(first);
    trips.travel(id);
    trips.dropAuto();
    expect(state.arrived).toBeNull();
  });
});

describe('a trip to a pilot in the other sector (after the move)', () => {
  it('goes by the portal first, the pilot the trip’s end', () => {
    const o = SECTORS.rickmorty.origin;
    const pose = { name: 'Fakey', x: o[0], y: 0, z: o[2] + 300, heading: 0, speed: 0 };
    const { state, trips } = make({ deps: { pilots: { pose: (id) => (id === 'fake' ? pose : null) } } });
    expect(trips.travel('pilot:fake', 'super')).toBe(true);
    expect([state.auto.id, state.then]).toEqual(['rmportal', { id: 'pilot:fake', drive: 'super', name: 'Fakey' }]);
  });
});
