import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { POSITIONS, SECTORS } from '../layout';
import { MAW } from '../maw';
import { parkFor } from '../nav';
import { byId } from '../universes';
import { WHERE, clearToResume, farFromHome, inTheWay, readSaved, readWhere, shipOfWhere, whereOf, writeSaved } from './where';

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
});
