import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { LAID, POSITIONS, SECTORS } from '../layout';
import { MAW } from '../maw';
import { parkFor } from '../nav';
import { byId } from '../universes';
import { ringAt } from '../systems';
import { WHERE, clearToResume, farFromHome, forgetSaved, goesRound, inTheWay, readSaved, readWhere, shipNow, shipOfWhere, whereOf, writeSaved } from './where';
import { DEEP_MOVERS, deepAt } from '../deep';
import { solarAt } from '../solarSystem';

// a stand-in for localStorage, over a Map
const store = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('where you were', () => {
  it('keeps the sector, where in it, the heading and the place, and gives the ship back', () => {
    const w = whereOf({ x: 125000.456, y: -70000, z: 3.2, heading: 7 }, { place: 'e:1,0,-1:3:2', t: 1.76e9 });
    expect(w).toEqual({ sector: [1, -1, 0], at: [5000.46, 50000, 3.2], heading: expect.closeTo(7 - 2 * Math.PI, 9), place: 'E:1,0,-1:3:2', t: 1.76e9 });
    const back = shipOfWhere(w);
    expect([back.x, back.y, back.z]).toEqual([expect.closeTo(125000.46, 6), -70000, expect.closeTo(3.2, 9)]);
    expect(back.heading).toBe(w.heading);
    const far = shipOfWhere(whereOf({ x: 9.6e6 + 0.37, y: 2, z: -3, heading: 0 }, { t: 0 }));
    expect(far.x).toBeCloseTo(9.6e6 + 0.37, 2);
    expect(whereOf({ x: NaN, y: 0, z: 0, heading: 0 }, { t: 0 })).toBeNull();
    expect(whereOf(null, { t: 0 })).toBeNull();
  });
  it('keeps a hand-made place, and drops one it can’t read', () => {
    expect(whereOf({ x: 0, y: 0, z: 0, heading: 0 }, { place: 'marvel', t: 1 }).place).toBe('marvel');
    expect(readWhere({ sector: [0, 0, 0], at: [1, 2, 3], heading: 0, place: 'nonsense', t: 1 })).toMatchObject({ at: [1, 2, 3], place: null });
  });
  it('reads nothing it can’t trust, and never throws', () => {
    for (const bad of [null, 'x', 7, [], {}, { sector: [1, 0], at: [0, 0, 0], heading: 0 }, { sector: [1e8, 0, 0], at: [0, 0, 0], heading: 0 }, { sector: [0, 0, WHERE.sectors + 1], at: [0, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [NaN, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [70000, 0, 0], heading: 0 }, { sector: [0, 0, 0], at: [0, 0, 0], heading: 'n' }]) {
      expect(readWhere(bad), JSON.stringify(bad)).toBeNull();
    }
    // (the furthest sector lane 2 pins drawing for: 8,000 × 120,000 = 9.6e8, inside its 10^9)
    expect(readWhere({ sector: [-WHERE.sectors, 0, WHERE.sectors], at: [0, 0, 0], heading: 0 })).not.toBeNull();
    expect(Object.isFrozen(WHERE)).toBe(true); // (the bounds every reader trusts, so nothing that reads them may change them)
  });
  it('lasts between visits through rt.saves, whoever reads it first, and survives a broken store', () => {
    const local = store();
    const w = whereOf({ x: 10, y: 20, z: 30, heading: 1 }, { place: null, t: 5 });
    expect(writeSaved(createSaves({ local }), w)).toBe(true);
    expect(JSON.parse(local.m.get(WHERE.key))).toEqual({ v: 1, data: w });
    expect(readSaved(createSaves({ local }))).toEqual(w); // (a fresh page, the flat map's, reading first)
    local.m.set(WHERE.key, JSON.stringify(w)); // (an unwrapped value, written by hand)
    expect(readSaved(createSaves({ local }))).toEqual(w);
    local.m.set(WHERE.key, '{oops');
    expect(readSaved(createSaves({ local }))).toBeNull();
    const broken = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('full');
      },
      removeItem() {},
    };
    expect(readSaved(createSaves({ local: broken }))).toBeNull();
    expect(() => writeSaved(createSaves({ local: broken }), w)).not.toThrow();
    expect(writeSaved(createSaves({ local }), null)).toBe(false);
    forgetSaved(createSaves({ local }));
    expect(readSaved(createSaves({ local }))).toBeNull();
    expect(() => forgetSaved(createSaves({ local: broken }))).not.toThrow();
  });
  it('takes no wrapper with nothing in it, writes nothing it couldn’t read back, and turns the heading the short way', () => {
    const local = store();
    for (const raw of ['{"v":1}', '{"v":1,"data":null}', '{"v":1,"data":"x"}', '{"v":1,"data":{"sector":[100000000,0,0],"at":[0,0,0],"heading":0}}']) {
      local.m.set(WHERE.key, raw);
      expect(readSaved(createSaves({ local })), raw).toBeNull();
    }
    // (a ship past the furthest sector kept: no Where, so nothing is written)
    const past = whereOf({ x: (WHERE.sectors + 1) * 120000, y: 0, z: 0, heading: 0 }, { t: 0 });
    expect(past).toBeNull();
    local.m.delete(WHERE.key);
    expect(writeSaved(createSaves({ local }), past)).toBe(false);
    expect(writeSaved(createSaves({ local }), { sector: [0, 0, 0], at: [0, 0, 0], heading: NaN })).toBe(false);
    expect(local.m.has(WHERE.key)).toBe(false);
    expect(whereOf({ x: 0, y: 0, z: 0, heading: -7 }, { t: 0 }).heading).toBeCloseTo(2 * Math.PI - 7, 9);
    expect(readWhere({ sector: [0, 0, 0], at: [0, 0, 0], heading: -Math.PI, t: NaN })).toMatchObject({ heading: Math.PI, t: 0 });
    expect(readWhere({ sector: [0, 0, 0], at: [0, 0, 0], heading: 0, extra: 1 })).toEqual({ sector: [0, 0, 0], at: [0, 0, 0], heading: 0, place: null, t: 0 });
  });
  it('resumes only where it’s safe: never in the Maw’s pull or a planet’s air', () => {
    const k = parkFor('marvel', [0, 0]);
    expect(clearToResume(k)).toBe(true);
    const [x, y, z] = POSITIONS.marvel; // (out in Hero Reach since the neighbourhoods)
    expect(clearToResume({ x: x + byId('marvel').size * 1.1, y, z })).toBe(false);
    expect(clearToResume({ x: MAW.at[0] + MAW.reach, y: MAW.at[1], z: MAW.at[2] })).toBe(false);
    expect(clearToResume({ x: 0, y: 50000, z: 0 })).toBe(true);
    // (a generated body that has come round onto the spot: only a list passed in knows it)
    const body = { id: 'E:1,0:3:2', at: [130000, 0, 0], r: 40 };
    const on = { x: 130000 + 45, y: 0, z: 0 };
    expect(clearToResume(on)).toBe(true);
    expect(inTheWay(on, [], [body])).toBe(body);
    expect(clearToResume(on, [body])).toBe(false);
    expect(clearToResume({ x: 130000 + 60, y: 0, z: 0 }, [body])).toBe(true);
    expect(inTheWay({ x: x + byId('marvel').size * 1.1, y, z })?.id).toBe('marvel');
  });
  it('says when the ship is far enough from home to offer the way back', () => {
    expect(farFromHome({ x: 0, y: 0, z: 0 })).toBe(false);
    expect(farFromHome({ x: 0, y: 50000, z: 0 })).toBe(false);
    expect(farFromHome({ x: 60000, y: 0, z: 0 })).toBe(true);
    expect(farFromHome({ x: 9.6e6, y: 0, z: 0 })).toBe(true);
    const [mx, my, mz] = POSITIONS.marvel;
    expect(farFromHome({ x: mx, y: my, z: mz })).toBe(true); // (every world is out in its neighbourhood)
    const o = SECTORS.rickmorty.origin;
    expect(farFromHome({ x: o[0], y: o[1], z: o[2] })).toBe(false);
  });
  it('puts a save beside a world that goes round its star back at the same offset from where the world is now', () => {
    // (the ring a world with a star would go round: the law is handed in, so this holds whichever worlds are flown)
    const opts = { at: ringAt, movers: ['marvel'] };
    const T0 = 1_800_000_000;
    const T1 = T0 + 12 * 3600;
    const was = ringAt('marvel', T0);
    const now = ringAt('marvel', T1);
    expect(Math.hypot(now[0] - was[0], now[2] - was[2])).toBeGreaterThan(2000);
    const off = [130, 4, -60];
    const w = whereOf({ x: was[0] + off[0], y: was[1] + off[1], z: was[2] + off[2], heading: 0.7 }, { place: 'marvel', t: T0 });
    const back = shipNow(w, T1, opts);
    expect(back.x - now[0]).toBeCloseTo(off[0], 1);
    expect(back.y - now[1]).toBeCloseTo(off[1], 1);
    expect(back.z - now[2]).toBeCloseTo(off[2], 1);
    expect(back.heading).toBeCloseTo(0.7, 9);
    // the same moment: just where it was
    expect(shipNow(w, T0, opts)).toEqual(shipOfWhere(w));
    // a save from before the worlds went round (unmarked): beside the laid place, whatever its t says
    const { round, ...old } = whereOf({ x: LAID.marvel[0] + off[0], y: LAID.marvel[1] + off[1], z: LAID.marvel[2] + off[2], heading: 0 }, { place: 'marvel', t: T0 });
    expect(round).toBe(true);
    const oldBack = shipNow(old, T1, opts);
    expect(oldBack.x - now[0]).toBeCloseTo(off[0], 1);
    expect(oldBack.z - now[2]).toBeCloseTo(off[2], 1);
    // a place that stays put (the Maw: every world goes round, 2026-12-06), a generated place (the scene settles it) and no place at all are never moved
    for (const place of ['maw', 'E:1,0:3:2', null]) {
      const still = whereOf({ x: 500, y: 1, z: 500, heading: 0 }, { place, t: T0 });
      expect(shipNow(still, T1, opts)).toEqual(shipOfWhere(still));
    }
    // and with no world going round, nothing is: the default is the worlds that do
    expect(shipNow(w, T1, { movers: [] })).toEqual(shipOfWhere(w));
  });
  it('trusts a save marked as made beside a place going round, though the ship was nearer where it was laid', () => {
    // a station a little way round from where it was laid, the ship parked on its side toward the laid place
    const T0 = 1_800_000_000 - (1_800_000_000 % 4194304) + 500; // (500 seconds into a cycle: about 150 round, at 0.3 a second on the ring of 1,600, 2026-12-17; it was 50 s, 36 round, on the ring of 286)
    const then = ringAt('projects', T0);
    const laid = LAID.projects;
    const apart = Math.hypot(then[0] - laid[0], then[2] - laid[2]);
    // (the ship parked 100 off it, clear of its body: 29.2 till the stations grew to their true size)
    expect(apart).toBeGreaterThan(120);
    expect(apart).toBeLessThan(180);
    const k = 100 / apart;
    const ship = { x: then[0] + (laid[0] - then[0]) * k, y: then[1], z: then[2] + (laid[2] - then[2]) * k, heading: 0 };
    // (marked as whereOf marks a save beside a place that goes round: with the stations' switch on, this one)
    const w = readWhere({ ...whereOf(ship, { place: 'projects', t: T0 }), round: true });
    expect(whereOf(ship, { place: 'marvel', t: T0 }).round).toBe(true);
    expect(whereOf(ship, { place: 'maw', t: T0 }).round).toBeUndefined();
    expect(readWhere(JSON.parse(JSON.stringify(w))).round).toBe(true);
    const T1 = T0 + 200;
    const now = ringAt('projects', T1);
    const opts = { at: ringAt, movers: ['projects'] };
    const back = shipNow(w, T1, opts);
    expect(Math.hypot(back.x - now[0], back.z - now[2])).toBeCloseTo(100, 1);
    // unmarked, the same save is taken for one made beside the laid place: the guess the mark is for
    const { round, ...unmarked } = w;
    expect(round).toBe(true);
    const guessed = shipNow(unmarked, T1, opts);
    expect(Math.hypot(guessed.x - now[0], guessed.z - now[2])).toBeLessThan(60); // (well inside where it was parked, in the station's body: under 15 till the stations grew, 2026-12-17)
    // a mark on a save with no place, or anything but true, is dropped
    expect(readWhere({ ...w, place: null }).round).toBeUndefined();
    expect(readWhere({ ...w, round: 'yes' }).round).toBeUndefined();
  });
  it('keeps a saved position when a corrupt timestamp cannot be used for an orbit', () => {
    const where = whereOf({ x: 1300, y: 0, z: 0, heading: 0 }, { place: 'moon', t: 1e300 });
    expect(shipNow(where, 1_800_000_000)).toEqual(shipOfWhere(where));
  });
  it('resumes a solar orbit at its current centre after a week away', () => {
    const t = 1_800_000_000;
    const later = t + 7 * 86400;
    for (const id of ['moon', 'mars', 'neptune']) {
      const p = solarAt(id, t);
      const saved = whereOf({ x: p[0] + 1200, y: p[1], z: p[2], heading: 1 }, { place: id, t });
      expect(saved).toMatchObject({ place: id, round: true });
      const ship = shipNow(readWhere(saved), later);
      const centre = solarAt(id, later);
      expect(ship.x - centre[0]).toBeCloseTo(1200, 2);
      expect(ship.y - centre[1]).toBeCloseTo(0, 2);
      expect(ship.z - centre[2]).toBeCloseTo(0, 2);
    }
    expect(goesRound('sun')).toBe(false);
  });
  it('puts a save beside a deep star’s planet back at the same offset from where it is now, by default', () => {
    const id = DEEP_MOVERS[0];
    const T0 = 1_800_000_000;
    const T1 = T0 + 300;
    const was = deepAt(id, T0);
    const now = deepAt(id, T1);
    expect(Math.hypot(now[0] - was[0], now[2] - was[2])).toBeGreaterThan(100);
    const off = [90, 0, -40];
    const w = whereOf({ x: was[0] + off[0], y: was[1] + off[1], z: was[2] + off[2], heading: 0.2 }, { place: id, t: T0 });
    const back = shipNow(w, T1);
    expect(back.x - now[0]).toBeCloseTo(off[0], 1);
    expect(back.z - now[2]).toBeCloseTo(off[2], 1);
    expect(goesRound(id)).toBe(true);
    expect(goesRound('twins')).toBe(false); // (gone to at its middle, which stands still)
  });
});
