import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address.js';
import { cover } from '../flight';
import { POSITIONS, SECTORS } from '../layout';
import { MAW } from '../maw';
import { parkFor } from '../nav';
import { startAt } from '../ship';
import { byId } from '../universes';
import { ARRIVAL_FRAME, arrivalAt } from './parks';
import { startPlan } from './start';
import { MOVERS, worldAt } from '../systems';
import { WHERE, clearToResume, shipOfWhere, whereOf } from './where';

// a seeded stream, so two calls given the same seed draw the same numbers
const stream = (seed) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
};
// a phone held upright under its 68 px bar, its sheet resting (parks.test.js's `phone`)
const PHONE = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 68, sheet: 321 }) };
// lane 3's scenePlaces, faked: park(id, from) and missing(id) answer from a table, and say what they were asked
const fakePlaces = (table = {}) => {
  const asked = [];
  return {
    asked,
    park: (id, from) => (asked.push(['park', id, from]), table[id]?.park ?? null),
    rise: (id) => (asked.push(['rise', id]), table[id]?.rise ?? null),
    missing: (id) => (asked.push(['missing', id]), table[id]?.missing ?? false),
  };
};
// a save that throws on any look at it: what's never read
const unread = () =>
  new Proxy(
    {},
    {
      get: () => {
        throw new Error('read');
      },
      getPrototypeOf: () => {
        throw new Error('read');
      },
      has: () => {
        throw new Error('read');
      },
      ownKeys: () => {
        throw new Error('read');
      },
    },
  );
const finite = (s) => [s?.x, s?.y, s?.z, s?.heading].every(Number.isFinite);
const PLACE = 'E:1,0:3';
const THERE = { x: 120400, y: 5, z: -300, heading: 1 };
// (a clear spot 50,000 above home: where.test.js's)
const CLEAR = { x: 0, y: 50000, z: 0, heading: 0.5 };
const [mx, my, mz] = POSITIONS.marvel;
const IN_AIR = { x: mx + byId('marvel').size * 1.1, y: my, z: mz, heading: 0 };
const IN_MAW = { x: MAW.at[0] + MAW.reach, y: MAW.at[1], z: MAW.at[2], heading: 0 };

describe('where a new ship starts', () => {
  it('starts at the page’s pick before a link, a save or the arrival, and reads no save', () => {
    const plan = startPlan({ sel: 'marvel', link: 'aurelia', saved: unread(), shared: true, rand: stream(7), places: fakePlaces() });
    expect(plan).toEqual({ kind: 'sel', ship: startAt(stream(7)) });
  });

  it('starts beside a hand-made place a link names, save or none, and by the Maw never', () => {
    expect(startPlan({ link: 'aurelia', saved: unread(), shared: true, rand: stream(1), places: fakePlaces() })).toEqual({ kind: 'link', ship: parkFor('aurelia', [0, 0]) });
    expect(startPlan({ link: 'marvel', shared: true, rand: stream(1) })).toEqual({ kind: 'link', ship: parkFor('marvel', [0, 0]) });
    // (the Maw's pull would have a new ship before it had flown: as today, startAt's)
    expect(startPlan({ link: MAW.id, saved: unread(), shared: true, rand: stream(2), places: fakePlaces() })).toEqual({ kind: 'link', ship: startAt(stream(2)) });
    // (a link that names nothing: startAt's, as today)
    expect(startPlan({ link: 'nowhere', saved: unread(), shared: true, rand: stream(3), places: fakePlaces() })).toEqual({ kind: 'link', ship: startAt(stream(3)) });
  });

  it('starts at a generated place a link names, or jumps there once its sector lands, save or none', () => {
    const here = fakePlaces({ [PLACE]: { park: THERE, missing: false } });
    expect(startPlan({ link: PLACE, shared: true, rand: stream(4), places: here })).toEqual({ kind: 'link', ship: THERE, travel: false });
    expect(here.asked).toContainEqual(['park', PLACE, [0, 0]]);
    const away = fakePlaces({ [PLACE]: { park: null, missing: true } });
    expect(startPlan({ link: PLACE, shared: true, rand: stream(4), places: away })).toEqual({ kind: 'link', ship: startAt(stream(4)), travel: true });
    // (lane 5b's take-off back to /universe/E:…, with a save behind it: the link, never the save)
    expect(startPlan({ link: PLACE, saved: unread(), shared: true, rand: stream(4), places: away })).toEqual({ kind: 'link', ship: startAt(stream(4)), travel: true });
    expect(startPlan({ link: PLACE, saved: unread(), shared: true, rand: stream(4), places: here })).toEqual({ kind: 'link', ship: THERE, travel: false });
    // (a sector at hand that holds no such place: startAt's, and no jump)
    expect(startPlan({ link: PLACE, shared: true, rand: stream(4), places: fakePlaces() })).toEqual({ kind: 'link', ship: startAt(stream(4)), travel: false });
  });

  it('comes back up out of a generated place’s flight over its air, never beside it or at home with a jump', () => {
    const UP = { x: 120380, y: 0, z: -310, heading: 2, speed: 3.3 };
    const here = fakePlaces({ [PLACE]: { park: THERE, rise: UP, missing: false } });
    expect(startPlan({ link: PLACE, risen: true, shared: true, rand: stream(4), places: here })).toEqual({ kind: 'link', ship: UP, travel: false, rose: true });
    // (the same link opened any other way parks beside it, and asks for no rise)
    const plain = fakePlaces({ [PLACE]: { park: THERE, rise: UP, missing: false } });
    expect(startPlan({ link: PLACE, shared: true, rand: stream(4), places: plain }).ship).toBe(THERE);
    expect(plain.asked.some(([what]) => what === 'rise')).toBe(false);
    // (its sector not yet at hand: startAt's until it is, and the scene told to put it over the air then, not to jump)
    const away = fakePlaces({ [PLACE]: { missing: true } });
    expect(startPlan({ link: PLACE, risen: true, shared: true, rand: stream(4), places: away })).toEqual({ kind: 'link', ship: startAt(stream(4)), travel: true, rise: true });
    // (a place with nothing to rise from: beside it, as any link; a hand-made place takes no notice)
    const flat = fakePlaces({ [PLACE]: { park: THERE, missing: false } });
    expect(startPlan({ link: PLACE, risen: true, shared: true, rand: stream(4), places: flat })).toEqual({ kind: 'link', ship: THERE, travel: false });
    expect(startPlan({ link: 'marvel', risen: true, shared: true, rand: stream(1) })).toEqual({ kind: 'link', ship: parkFor('marvel', [0, 0]) });
  });

  it('resumes where a clear save says, even with an arrival to be had, and settles only a generated place', () => {
    const w = whereOf(CLEAR, { place: null, t: 1.76e9 });
    const plan = startPlan({ saved: w, shared: true, view: PHONE, rand: stream(5), places: fakePlaces() });
    expect(plan).toEqual({ kind: 'resume', ship: shipOfWhere(w), saved: w, place: null, settle: false });
    const generated = whereOf(CLEAR, { place: PLACE, t: 1.76e9 });
    expect(startPlan({ saved: generated, shared: true, rand: stream(5) })).toEqual({ kind: 'resume', ship: shipOfWhere(generated), saved: generated, place: PLACE, settle: true });
    const handMade = whereOf(CLEAR, { place: 'marvel', t: 1.76e9 });
    // (the same moment on the worlds' clock: a world that goes round is where the save was made beside it)
    expect(startPlan({ saved: handMade, shared: true, rand: stream(5), t: 1.76e9 })).toMatchObject({ kind: 'resume', ship: shipOfWhere(handMade), place: 'marvel', settle: false });
  });

  it('parks off a hand-made place a save inside its air names, and arrives from one with none to fall back on', () => {
    const w = whereOf(IN_AIR, { place: 'marvel', t: 1 });
    const plan = startPlan({ saved: w, shared: true, rand: stream(6) });
    expect(plan).toEqual({ kind: 'resume', ship: parkFor('marvel', [IN_AIR.x, IN_AIR.z]), saved: w, place: 'marvel', settle: false });
    expect(clearToResume(plan.ship)).toBe(true);
    // (the Maw's pull, with no place, with the Maw for one, and with a portal, whose park is through it: the arrival)
    for (const place of [null, MAW.id, 'rmportal']) {
      const maw = whereOf(IN_MAW, { place, t: 1 });
      expect(startPlan({ saved: maw, shared: true, rand: stream(6) }), String(place)).toMatchObject({ kind: 'arrival', ship: arrivalAt(stream(6)).ship });
    }
    // (in an air with a generated place: nothing generated is known at the spawn, so the arrival)
    expect(startPlan({ saved: whereOf(IN_AIR, { place: PLACE, t: 1 }), shared: true, rand: stream(6) }).kind).toBe('arrival');
  });

  it('arrives rather than resume inside the map’s old pocket of the Curve, which the page sends to /curve', () => {
    const o = SECTORS.rickmorty.origin;
    const inPocket = whereOf({ x: o[0] + 200, y: o[1], z: o[2] + 200, heading: 0 }, { t: 1 });
    expect(inPocket).not.toBe(null);
    expect(startPlan({ saved: inPocket, shared: true, rand: stream(9) }).kind).toBe('arrival');
  });

  it('never throws on a save it can’t trust: it resumes only where it’s safe, else arrives', () => {
    const c = [0, 0, 0];
    const bad = [
      'x',
      NaN,
      7,
      [],
      { junk: true },
      { v: 1 }, // (a wrapper with no data)
      { sector: [1e8, 0, 0], at: c, heading: 0 },
      { sector: [WHERE.sectors + 1, 0, 0], at: c, heading: 0 },
      { sector: [0, 0, 0], at: [SECTOR, 0, 0], heading: 0 }, // (in the cube past its walls)
      { sector: [0, 0, 0], at: [NaN, 0, 0], heading: 0 },
      whereOf(IN_MAW, { t: 1 }),
      whereOf(IN_AIR, { t: 1 }),
      // (a getter that throws: whatever a store hands back)
      Object.defineProperty({}, 'sector', {
        enumerable: true,
        get() {
          throw new Error('denied');
        },
      }),
    ];
    for (const [i, saved] of bad.entries()) {
      let plan;
      expect(() => (plan = startPlan({ saved, shared: true, rand: stream(8) })), `bad save ${i}`).not.toThrow();
      expect(plan, `bad save ${i}`).toMatchObject({ kind: 'arrival', ship: arrivalAt(stream(8)).ship });
    }
    // (an unknown place id is dropped, and the position kept)
    const named = startPlan({ saved: { ...whereOf(CLEAR, { t: 1 }), place: 'nonsense' }, shared: true, rand: stream(8) });
    expect(named).toMatchObject({ kind: 'resume', ship: shipOfWhere(whereOf(CLEAR, { t: 1 })), place: null, settle: false });
  });

  it('arrives in the core with no save, parked for the screen it’s given, and as for a desktop with none', () => {
    const phone = startPlan({ shared: true, view: PHONE, rand: stream(9), places: fakePlaces() });
    const want = arrivalAt(stream(9), PHONE);
    expect(phone.kind).toBe('arrival');
    expect(phone.arrival).toEqual(want);
    for (const k of ['x', 'y', 'z', 'heading']) expect(Math.abs(phone.ship[k] - want.ship[k])).toBeLessThan(1);
    const none = startPlan({ shared: true, rand: stream(9) });
    const desk = arrivalAt(stream(9), ARRIVAL_FRAME);
    expect(none).toEqual({ kind: 'arrival', ship: desk.ship, arrival: desk });
    // (one place for every screen, the start's, framed for each: till 2026-12-17 each screen parked at its own distance)
    expect(Math.hypot(phone.ship.x - none.ship.x, phone.ship.y - none.ship.y, phone.ship.z - none.ship.z)).toBeLessThan(1e-9);
    expect(phone.ship.heading).not.toBe(none.ship.heading);
    // (a view not measured yet parks as for ARRIVAL_FRAME too)
    expect(startPlan({ shared: true, view: { w: 0, h: 0, rect: null }, rand: stream(9) }).ship).toEqual(desk.ship);
  });

  it('starts a pocket universe’s ship as before, and never reads a save there', () => {
    expect(startPlan({ shared: false, rand: stream(10) })).toEqual({ kind: 'fallback', ship: startAt(stream(10)) });
    expect(startPlan({ saved: unread(), shared: false, rand: stream(10), places: fakePlaces() })).toEqual({ kind: 'fallback', ship: startAt(stream(10)) });
    expect(startPlan()).toMatchObject({ kind: 'fallback' });
  });

  it('gives every ship a finite place and heading', () => {
    const plans = [];
    for (let seed = 1; seed <= 40; seed++) {
      const rand = stream(seed);
      const view = seed % 2 ? PHONE : undefined;
      plans.push(
        startPlan({ sel: 'marvel', rand, view }),
        startPlan({ link: 'aurelia', rand, view }),
        startPlan({ link: MAW.id, rand, view }),
        startPlan({ link: PLACE, rand, view, places: fakePlaces({ [PLACE]: { park: null, missing: true } }) }),
        startPlan({ saved: whereOf(CLEAR, { t: seed }), shared: true, rand, view }),
        startPlan({ saved: whereOf(IN_AIR, { place: 'marvel', t: seed }), shared: true, rand, view }),
        startPlan({ shared: true, rand, view }),
        startPlan({ shared: false, rand, view }),
      );
    }
    plans.push(startPlan({ shared: true }));
    for (const p of plans) expect(finite(p.ship), JSON.stringify(p)).toBe(true);
  });

  it('resumes beside a world that has gone on round its star: the same offset from where it is now', () => {
    expect(MOVERS).toContain('marvel');
    const T0 = 1_800_000_000;
    const T1 = T0 + 12 * 3600;
    const was = worldAt('marvel', T0);
    const now = worldAt('marvel', T1);
    expect(Math.hypot(now[0] - was[0], now[2] - was[2])).toBeGreaterThan(2000);
    // (well off it, so where it comes back to is clear of the world as it was laid, too)
    const off = [600, 20, -300];
    const saved = whereOf({ x: was[0] + off[0], y: was[1] + off[1], z: was[2] + off[2], heading: 0.4 }, { place: 'marvel', t: T0 });
    const plan = startPlan({ saved, shared: true, view: ARRIVAL_FRAME, t: T1 });
    expect(plan.kind).toBe('resume');
    expect(plan.place).toBe('marvel');
    expect(plan.ship.x - now[0]).toBeCloseTo(off[0], 1);
    expect(plan.ship.y - now[1]).toBeCloseTo(off[1], 1);
    expect(plan.ship.z - now[2]).toBeCloseTo(off[2], 1);
    // a place that stands still is resumed just where the ship was (a wonder that is no world: every world goes round)
    const still = whereOf({ x: 300, y: 5, z: 300, heading: 0 }, { place: 'maw', t: T0 });
    expect(startPlan({ saved: still, shared: true, view: ARRIVAL_FRAME, t: T1 }).ship).toEqual(shipOfWhere(still));
  });
});
