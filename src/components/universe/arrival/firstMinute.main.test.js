import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RESTARTING } from '../../../lib/restart';
import { createSaves } from '../../../runtime/saves';
import { HOME_KEEP } from '../../expanse/shared/gen';
import { cover } from '../flight';
import { FIRST, createFirstMinute } from './firstMinute';
import { WHERE, readSaved, shipOfWhere, whereOf, writeSaved } from './where';

// The first minute beside main's (merged into the lanes' branch). Main's flight menu, opened offline, freezes the
// scene (Universe.jsx's frozen, which the saves' guard reads as it reads the page leaving), and the saves as the page
// or the scene goes keep where the ship was left. The scene has one note, which the first minute's line holds while
// it's up (lineUp: thingPlay's key waits for it). And the crews' "out into deep space" waits for the open, not the
// home system the arrival looks down on (deepHeld). Beside firstMinute.test.js, at its size.
const PHONE = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56, sheet: 276 }) };
const T0 = 1.76e9;
const CLEAR = { x: 0, y: 50000, z: 0, heading: 0.5 }; // (where.test.js's clear spot, 50,000 above home)
const PLANET = 'E:1,0:3:2';
const xyz = (s) => [s.x, s.y, s.z];

function rig({ saved = null, take = () => null } = {}) {
  const local = new Map();
  const writes = [];
  const saves = createSaves({ local: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => (k === WHERE.key && writes.push(JSON.parse(v)), local.set(k, String(v))), removeItem: (k) => local.delete(k) } });
  if (saved) writeSaved(saves, saved);
  writes.length = 0;
  const env = { wall: 100, now: T0, frozen: false, shown: true, here: null };
  const deps = {
    saves,
    shared: true,
    places: { resolve: () => null, find: () => null, missing: () => false, fetch: () => Promise.resolve(null), park: () => null, solids: () => [] },
    events: { arrive: () => {} },
    charted: { named: () => {} },
    frozen: () => env.frozen,
    here: () => env.here,
    shown: () => env.shown,
    wall: () => env.wall,
    now: () => env.now,
    view: () => PHONE,
    rand: () => 0.5,
    win: new EventTarget(),
    doc: Object.assign(new EventTarget(), { hidden: false }),
    takeArrival: take,
  };
  const first = createFirstMinute(deps);
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at: null, yaw: 0 };
  const spawn = (o = {}) => {
    state.ship = { ...first.start(o), speed: 0 };
    first.started(state.ship);
    return state.ship;
  };
  const tick = (n = 1, { dt = 0.5, move = null } = {}) => {
    for (let i = 0; i < n; i++) {
      env.wall += dt;
      env.now += dt;
      state.clock += dt;
      if (move) state.ship = { ...state.ship, ...move(state.ship) };
      first.update(dt, state);
    }
  };
  return { first, deps, env, state, saves, writes, spawn, tick };
}

describe('the saves past main’s flight menu, opened offline', () => {
  // (a ship flown at 1,000 units a second past the cadence's write at 5 s, and on for 1.5 s more)
  const flown = () => {
    const r = rig();
    r.spawn();
    r.state.ship = { ...r.state.ship, ...CLEAR };
    r.tick(1); // (the cadence's first look)
    r.tick(13, { move: (s) => ({ x: s.x + 500 }) });
    return r;
  };
  const going = {
    'the page goes': (r) => r.deps.win.dispatchEvent(new Event('pagehide')),
    'the tab is hidden': (r) => {
      r.deps.doc.hidden = true;
      r.deps.doc.dispatchEvent(new Event('visibilitychange'));
    },
    'the scene goes': (r) => r.first.dispose(),
  };
  for (const [how, go] of Object.entries(going))
    it(`writes where the ship was left, at its time then, as ${how}`, () => {
      const r = flown();
      const left = { ...r.state.ship };
      const t = r.env.now;
      expect(left.x - shipOfWhere(readSaved(r.saves)).x).toBeGreaterThan(1000); // (the cadence's write is behind it)
      r.env.frozen = true;
      r.tick(4); // (the scene frozen: the ship held where it is, and the cadence writes nothing)
      expect(r.writes).toHaveLength(1);
      go(r);
      expect(r.writes).toHaveLength(2);
      const w = readSaved(r.saves);
      for (let i = 0; i < 3; i++) expect(xyz(shipOfWhere(w))[i]).toBeCloseTo(xyz(left)[i], 1);
      expect(w.t).toBe(t);
    });
  it('writes nothing frozen with another guard up, nor once the site is starting over', () => {
    const held = flown();
    held.state.held = { name: 'overview' };
    held.env.frozen = true;
    held.deps.win.dispatchEvent(new Event('pagehide'));
    expect(held.writes).toHaveLength(1);
    // ("Start over" is on the flight menu's Map tab while a ship flies: the menu open, the scene frozen)
    const over = flown();
    over.env.frozen = true;
    over.deps.win.dispatchEvent(new Event(RESTARTING));
    over.deps.win.dispatchEvent(new Event('pagehide'));
    over.first.dispose();
    expect(over.writes).toHaveLength(1);
  });
  it('leaves the dive’s hand-over as it wrote it as the page leaves for the planet', () => {
    const r = flown();
    r.state.dive = { id: PLANET, generated: true };
    r.first.heard({ type: 'land', what: 'hand', id: PLANET });
    const handed = readSaved(r.saves);
    expect(handed.place).toBe(PLANET);
    r.env.frozen = true; // (the page leaving for the planet's)
    r.deps.win.dispatchEvent(new Event('pagehide'));
    r.first.dispose();
    expect(readSaved(r.saves)).toEqual(handed);
  });
});

describe('the scene’s one note', () => {
  it('is the line’s from the spawn till it’s down, on an arrival and on a resume', () => {
    for (const saved of [null, whereOf(CLEAR, { place: null, t: T0 })]) {
      const r = rig({ saved });
      r.env.shown = false;
      r.spawn();
      expect(r.first.debug.plan().kind).toBe(saved ? 'resume' : 'arrival');
      expect(r.first.lineUp()).toBe(true); // (still to come: the canvas is held behind the loading veil)
      r.tick(4);
      expect(r.first.lineUp()).toBe(true);
      r.env.shown = true;
      r.tick(1);
      expect(r.first.debug.line()).not.toBeNull();
      r.tick(FIRST.line * 2 - 1);
      expect(r.first.lineUp()).toBe(true);
      r.tick(1);
      expect(r.first.lineUp()).toBe(false);
    }
  });
  it('is never the line’s on a link, a pick or Rick’s portal, nor before the spawn', () => {
    expect(rig().first.lineUp()).toBe(false);
    for (const [o, take] of [[{ link: 'aurelia' }], [{ sel: 'marvel' }], [{}, () => 'rickmorty']]) {
      const r = rig({ take });
      r.spawn(o);
      r.tick(2);
      expect(r.first.lineUp(), JSON.stringify(o)).toBe(false);
    }
  });
});

describe('the crews’ “out into deep space”', () => {
  it('waits at an arrival while the line is up, and till the ship is out past the home keep-out', () => {
    const r = rig();
    const park = r.spawn();
    expect(Math.hypot(...xyz(park))).toBeLessThan(HOME_KEEP);
    expect(r.first.deepHeld(park)).toBe(true);
    r.tick(FIRST.line * 2 + 2); // (the line down)
    expect(r.first.lineUp()).toBe(false);
    expect(r.first.deepHeld(park)).toBe(true); // (the home system below it)
    const out = (k) => ({ x: (park.x / Math.hypot(...xyz(park))) * k, y: (park.y / Math.hypot(...xyz(park))) * k, z: (park.z / Math.hypot(...xyz(park))) * k });
    expect(r.first.deepHeld(out(HOME_KEEP - 1))).toBe(true);
    expect(r.first.deepHeld(out(HOME_KEEP + 1))).toBe(false);
  });
  it('waits on a resume only while the line is up, and never on a link or a pick', () => {
    const r = rig({ saved: whereOf(CLEAR, { place: null, t: T0 }) });
    const ship = r.spawn();
    r.tick(1);
    expect(r.first.deepHeld(ship)).toBe(true);
    r.tick(FIRST.line * 2 + 2);
    expect(r.first.deepHeld(ship)).toBe(false);
    for (const o of [{ link: 'aurelia' }, { sel: 'marvel' }]) {
      const q = rig();
      const s = q.spawn(o);
      q.tick(1);
      expect(q.first.deepHeld(s), JSON.stringify(o)).toBe(false);
    }
  });
});

describe('the scene asks it', () => {
  // (its wiring, read from its source as other scene wiring is pinned)
  const scene = readFileSync(new URL('../scene.js', import.meta.url), 'utf8').split('\n');
  it('before its crews say they are out into deep space', () => {
    const deep = scene.filter((line) => line.includes('openness(live.x, live.y, live.z) > 0.6'));
    expect(deep).toHaveLength(1);
    expect(deep[0]).toMatch(/!state\.deepSaid && !first\.deepHeld\(live\) && openness/);
  });
  it('before a thing’s key takes the note', () => {
    const made = scene.filter((line) => line.includes('createThingPlay({'));
    expect(made).toHaveLength(1);
    expect(made[0]).toContain('noteHeld: () => first.lineUp()');
  });
});
