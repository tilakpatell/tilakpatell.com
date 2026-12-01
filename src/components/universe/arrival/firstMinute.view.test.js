import { describe, expect, it, vi } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { cover } from '../flight';
import { createFirstMinute } from './firstMinute';
import { ARRIVAL_ID, arrivalLane, arrivalPark } from './parks';

// The arrival and the open part it's framed for, under main's quiet HUD (merged into the lanes' branch): a ship
// flying has no side panel and no site's nav, so the bar is the flight's 56 px and a phone has no sheet. Its first
// measure, as the canvas loads, is the whole height under the bar; the thumbs' three rows take the foot only once
// the canvas is shown (276 at 390 × 844 with touch, measured in Chromium). Made once only, the arrival was framed
// for a screen without the thumbs, and the home system sat under them. Beside firstMinute.test.js, at its size.
const ONE = { w: 1, h: 1, rect: cover({ w: 1, h: 1 }) };
const QUIET = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56 }) };
const THUMBS = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56, sheet: 276 }) };
const xyz = (s) => [s.x, s.y, s.z];

// a first visit (no save, no link) with the traffic's crossings faked, on a view the test moves
function rig() {
  const local = new Map();
  const saves = createSaves({ local: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: (k) => local.delete(k) } });
  const env = { view: ONE, wall: 100, now: 1.76e9 };
  const progress = new Map();
  let ids = 0;
  const traffic = {
    cross: vi.fn((pts) => (pts ? (progress.set(`g${++ids}`, 0), `g${ids}`) : null)),
    progress: (id) => progress.get(id) ?? null,
    end: vi.fn((id) => progress.set(id, null)),
  };
  const first = createFirstMinute({
    saves,
    shared: true,
    traffic,
    places: { resolve: () => null, solids: () => [] },
    events: { arrive: () => {} },
    charted: { named: () => {} },
    shown: () => true,
    wall: () => env.wall,
    now: () => env.now,
    view: () => env.view,
    rand: () => 0.5,
    win: new EventTarget(),
    doc: Object.assign(new EventTarget(), { hidden: false }),
    takeArrival: () => null,
  });
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at: null, yaw: 0 };
  state.ship = { ...first.start(), speed: 0 };
  first.started(state.ship);
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      env.wall += 0.5;
      env.now += 0.5;
      state.clock += 0.5;
      first.update(0.5, state);
    }
  };
  return { first, env, state, traffic, tick };
}

describe('the arrival framed for the open part under main’s quiet HUD', () => {
  it('is made again as the open part changes while it is as it was, the thumbs coming in with the canvas shown', () => {
    const r = rig();
    const { turn, near } = r.first.debug.plan().arrival;
    r.env.view = QUIET;
    r.tick(4); // (made again for the canvas loading, and the crossing laid across it)
    const loading = arrivalPark({ turn, near, view: QUIET });
    expect(xyz(r.state.ship)).toEqual(xyz(loading.ship));
    expect(r.traffic.cross.mock.calls.map((c) => c[0])).toEqual([arrivalLane(loading, QUIET)]);
    const old = r.first.debug.lane();
    r.env.view = THUMBS;
    r.tick();
    const shown = arrivalPark({ turn, near, view: THUMBS });
    for (const k of ['x', 'y', 'z', 'heading']) expect(r.state.ship[k], k).toBeCloseTo(shown.ship[k], 9);
    expect(r.state.yaw).toBeCloseTo(-shown.ship.heading, 12);
    expect(r.first.debug.arrival()).toMatchObject({ ship: shown.ship, giant: ARRIVAL_ID, turn, near });
    // (the crossing across the old view ended, and laid again across this one)
    expect(r.traffic.end).toHaveBeenCalledWith(old);
    r.tick();
    expect(r.traffic.cross.mock.calls.map((c) => c[0])).toEqual([arrivalLane(loading, QUIET), arrivalLane(shown, THUMBS)]);
    expect(r.first.debug.lane()).not.toBe(old);
  });
  it('moves nothing for a change once the stick’s taken', () => {
    const r = rig();
    r.env.view = QUIET;
    r.tick(2);
    r.state.flown = true;
    const flown = { ...r.state.ship };
    r.env.view = THUMBS;
    r.tick(3);
    expect(xyz(r.state.ship)).toEqual(xyz(flown));
  });
});
