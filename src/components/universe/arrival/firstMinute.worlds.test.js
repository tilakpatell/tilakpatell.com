import { afterEach, describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { POSITIONS, REACH } from '../layout';
import { MOVERS, worldAt } from '../systems';
import { DEEP_MOVERS, deepAt } from '../deep';
import { setWorldsTime, worldsLaid } from '../worldsNow';
import { createFirstMinute } from './firstMinute';
import { ARRIVAL_FRAME } from './parks';
import { WHERE, readSaved, shipNow } from './where';

// A saves store kept in a map, as the page's localStorage is
const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

afterEach(() => worldsLaid());

// (the scene with motion reduced: the shared clock reads 0, the worlds' clock is where the visit began)
function visit(local, { worldT, at, beside = null }) {
  const env = { wall: 100 };
  const first = createFirstMinute({ saves: createSaves({ local }), shared: true, wall: () => env.wall, now: () => 0, worldT: () => worldT, view: () => ARRIVAL_FRAME, win: new EventTarget(), doc: Object.assign(new EventTarget(), { hidden: false }), takeArrival: () => null });
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at, beside, yaw: 0 };
  const start = first.start({});
  state.ship = { ...start, speed: 0 };
  first.started(state.ship);
  const tick = (n, move = null) => {
    for (let i = 0; i < n; i++) {
      env.wall += 0.5;
      state.clock += 0.5;
      if (move) state.ship = { ...state.ship, ...move };
      first.update(0.5, state);
    }
  };
  return { first, state, tick, plan: () => first.debug.plan() };
}

describe('the first minute beside a world that goes round its star', () => {
  it('keeps the worlds’ clock with the save, and comes back beside the world wherever it has gone', () => {
    expect(MOVERS).toContain('marvel');
    const local = store();
    const T0 = 1_800_000_000;
    setWorldsTime(T0);
    const park = { x: POSITIONS.marvel[0] + REACH.marvel + 4, y: POSITIONS.marvel[1], z: POSITIONS.marvel[2], heading: 0.3 };
    const a = visit(local, { worldT: T0, at: null });
    // flown to its park beside Marvel, and at it: the place changes, so it is written at once
    a.state.at = 'marvel';
    a.tick(1);
    a.tick(1, park);
    a.tick(24);
    const saved = readSaved(createSaves({ local }));
    expect(saved?.place).toBe('marvel');
    // the worlds' clock, not the shared one (0, with motion reduced): the time the world was where the ship was beside it
    expect(saved.t).toBe(T0);
    // twelve hours on, a new visit: the world is thousands off, and the ship is back at its park by it
    const T1 = T0 + 12 * 3600;
    setWorldsTime(T1);
    const now = worldAt('marvel', T1);
    expect(Math.hypot(now[0] - worldAt('marvel', T0)[0], now[2] - worldAt('marvel', T0)[2])).toBeGreaterThan(2000);
    const b = visit(local, { worldT: T1, at: null });
    expect(b.plan().kind).toBe('resume');
    expect(b.state.ship.x - now[0]).toBeCloseTo(REACH.marvel + 4, 1);
    expect(b.state.ship.y - now[1]).toBeCloseTo(0, 1);
    expect(b.state.ship.z - now[2]).toBeCloseTo(0, 1);
    expect(shipNow(saved, T1).x).toBeCloseTo(b.state.ship.x, 6);
    expect(WHERE.key).toBe('tp-universe-where'); // (the key and its shape as they were: nothing new is kept)
  });

  it('saves a ship beside a deep star’s planet by it, which nothing names but the carry (state.beside), and brings it back there', () => {
    const id = DEEP_MOVERS[0];
    const local = store();
    const T0 = 1_800_000_000;
    setWorldsTime(T0);
    const p0 = deepAt(id, T0);
    const park = { x: p0[0], y: p0[1], z: p0[2] + 80, heading: 1.1 };
    const a = visit(local, { worldT: T0, at: null });
    a.state.beside = id;
    a.tick(1);
    a.tick(1, park);
    a.tick(24);
    const saved = readSaved(createSaves({ local }));
    expect(saved?.place).toBe(id);
    expect(saved.t).toBe(T0);
    // (a third of its year on: it has gone a third of the way round, hundreds off)
    const T1 = T0 + 200;
    setWorldsTime(T1);
    const now = deepAt(id, T1);
    expect(Math.hypot(now[0] - p0[0], now[2] - p0[2])).toBeGreaterThan(300);
    const b = visit(local, { worldT: T1, at: null });
    expect(b.plan().kind).toBe('resume');
    expect(b.state.ship.x - now[0]).toBeCloseTo(0, 1);
    expect(b.state.ship.z - now[2]).toBeCloseTo(80, 1);
  });
});
