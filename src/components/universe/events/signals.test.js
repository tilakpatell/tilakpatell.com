import { describe, expect, it } from 'vitest';
import { THING_KINDS, UNIVERSE, fullSector, thingRow, traitsOf } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { noseOf } from '../ship';
import { FOLLOW, SIGNAL, SIGNALS, STRANDED, TREASURE, besideBeacon, createStranded, createTreasure, signalAhead, signalSpot } from './signals';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed = 11) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const types = (list) => list.map((e) => e.type);

describe('a signal’s spot', () => {
  it('lies 600 to 1,500 along the 3D nose, inside the cone and clear of a solid, for level and pitched ships', () => {
    const rand = seeded(5);
    for (let i = 0; i < 50; i++) {
      const ship = { x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 };
      const at = [ship.x, ship.y, ship.z];
      const nose = noseOf(ship);
      const solid = { id: 'in the way', at: at.map((v, k) => v + nose[k] * 1000), r: 200 };
      const p = signalSpot(ship, rand, [solid]);
      expect(p).not.toBeNull();
      const d = len(p, at);
      expect(d).toBeGreaterThanOrEqual(SIGNAL.near[0] - 1e-6);
      expect(d).toBeLessThanOrEqual(SIGNAL.near[1] + 1e-6);
      const cos = ((p[0] - at[0]) * nose[0] + (p[1] - at[1]) * nose[1] + (p[2] - at[2]) * nose[2]) / d;
      expect(cos).toBeGreaterThanOrEqual(SIGNAL.cone - 1e-9);
      expect(len(p, solid.at)).toBeGreaterThan(solid.r + SIGNAL.clear);
    }
  });

  it('gives null when nothing ahead is clear', () => {
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    expect(signalSpot(ship, seeded(), [{ id: 'wall', at: [0, 0, -1000], r: 5000 }])).toBeNull();
  });

  it('puts a forced one the nearest it comes straight along the nose, unless that’s inside something', () => {
    const ship = { x: 10, y: 20, z: 30, heading: 0.4, pitch: 0.3, bank: 0 };
    const nose = noseOf(ship);
    const p = signalAhead(ship, [{ id: 'near it', at: [10, 20, 30 + 1000], r: 200 }]);
    expect(len(p, [10, 20, 30].map((v, k) => v + nose[k] * SIGNAL.near[0]))).toBeLessThan(1e-9);
    expect(signalAhead(ship, [{ id: 'on it', at: p, r: 10 }])).toBeNull();
    expect(signalAhead(ship, [{ id: 'just off it', at: p.map((v, k) => v + (k === 0 ? 11 : 0)), r: 10 }])).toEqual(p);
  });
});

describe('a stranded ship', () => {
  const reached = () => {
    const call = createStranded({ at: [100, 0, 0] });
    const first = call.step(0.5, { you: [130, 0, 0], on: 0, cleared: true });
    return { call, first };
  };

  it('calls till you’re near, then sends the first wave at once', () => {
    const call = createStranded({ at: [100, 0, 0] });
    expect(call.phase).toBe('calling');
    expect(call.step(0.5, { you: [300, 0, 0], on: 0, cleared: true })).toEqual([]);
    const { first } = reached();
    expect(types(first)).toEqual(['reached', 'wave']);
    expect(first[1].n).toBe(1);
  });

  it('sends the second wave twenty seconds after the first is down, and is saved once both are', () => {
    const { call } = reached();
    expect(call.phase).toBe('defend');
    for (let k = 0; k < 10; k++) expect(call.step(0.5, { you: [130, 0, 0], on: 2, cleared: false }).filter((e) => e.type === 'wave')).toEqual([]);
    let t = 0;
    let second = null;
    for (let k = 0; k < 100 && !second; k++) {
      const out = call.step(0.5, { you: [130, 0, 0], on: 0, cleared: true });
      second = out.find((e) => e.type === 'wave') ?? null;
      if (!second) t += 0.5;
    }
    expect(second).toEqual({ type: 'wave', n: 2 });
    expect(t).toBeCloseTo(STRANDED.gap, 5);
    expect(call.step(0.5, { you: [130, 0, 0], on: 2, cleared: false })).toEqual([]);
    expect(types(call.step(0.5, { you: [130, 0, 0], on: 0, cleared: true }))).toEqual(['saved']);
    expect(call.phase).toBe('saved');
    expect(call.step(0.5, { you: [130, 0, 0], on: 0, cleared: true })).toEqual([]);
  });

  it('is lost once, when three pirates on it have worn its hull away', () => {
    const { call } = reached();
    let t = 0;
    let lost = 0;
    let at = null;
    for (let k = 0; k < 400; k++) {
      const out = call.step(0.1, { you: [130, 0, 0], on: 3, cleared: false });
      t += 0.1;
      for (const e of out)
        if (e.type === 'lost') {
          lost += 1;
          at ??= t;
        }
    }
    expect(lost).toBe(1);
    expect(Math.abs(at - 1 / (3 * STRANDED.bite))).toBeLessThan(0.1);
    expect(call.hull).toBe(0);
  });

  it('is gone when nobody comes in 300 seconds', () => {
    const call = createStranded({ at: [0, 0, 0] });
    const seen = [];
    for (let k = 0; k < 301; k++) seen.push(...call.step(1, { you: null, on: 0, cleared: true }));
    expect(types(seen)).toEqual(['gone']);
    expect(SIGNAL.life).toBe(300);
  });
});

describe('a treasure signal', () => {
  it('shows its cache when you’re near and opens it for 5 when you’re at it', () => {
    const cache = createTreasure({ at: [0, 0, 0], rand: () => 0.9 });
    expect(cache.guarded).toBe(false);
    expect(types(cache.step(0.5, { you: [0, 0, 35] }))).toEqual(['reached']);
    expect(cache.step(0.5, { you: [0, 0, 10] })).toEqual([{ type: 'opened', pay: TREASURE.pay }]);
    expect(TREASURE.pay).toBe(5);
    expect(cache.step(0.5, { you: [0, 0, 0] })).toEqual([]);
  });

  it('brings guards with a guarded one, three in ten of them', () => {
    const guarded = createTreasure({ at: [0, 0, 0], rand: () => 0.1 });
    expect(types(guarded.step(0.5, { you: [0, 0, 0] }))).toEqual(['reached', 'guards', 'opened']);
    const rand = seeded(9);
    let n = 0;
    for (let k = 0; k < 1000; k++) if (createTreasure({ at: [0, 0, 0], rand }).guarded) n += 1;
    expect(Math.abs(n / 1000 - TREASURE.guarded)).toBeLessThanOrEqual(0.04);
  });

  it('is gone when nobody comes in its life', () => {
    const cache = createTreasure({ at: [0, 0, 0], rand: () => 0.9 });
    const seen = [];
    for (let k = 0; k < TREASURE.life + 1; k++) seen.push(...cache.step(1, { you: [0, 0, 5000] }));
    expect(types(seen)).toEqual(['gone']);
  });
});

describe('a beacon followed', () => {
  it('plays a kind of this player’s for every lead a beacon of E:1,0 gives', () => {
    const s = fullSector(UNIVERSE, 1, 0, 0);
    const beacon = THING_KINDS.findIndex((k) => k.kind === 'beacon');
    const leads = new Set();
    for (let i = 0; i < s.things.count; i++) if (s.things.kind[i] === beacon) leads.add(traitsOf(thingRow(s, i)).leads);
    expect([...leads].sort()).toEqual(['distress', 'treasure']);
    for (const lead of leads) {
      expect(Object.hasOwn(FOLLOW, lead)).toBe(true);
      expect(SIGNALS).toContain(FOLLOW[lead]);
      expect(Object.hasOwn(EVENTS, FOLLOW[lead])).toBe(true);
    }
    expect(FOLLOW).toEqual({ distress: 'stranded', treasure: 'treasure' });
  });

  it('puts what it leads to beside the beacon, toward you, clear of what’s there but the beacon itself', () => {
    const row = { id: 'E:1,0:w9', kind: 'beacon', at: [1000, 50, -2000], size: 30 };
    const ship = { x: 1000, y: 50, z: -1800, heading: 0 };
    const p = besideBeacon(row, ship, [{ id: row.id, at: row.at, r: row.size }]);
    expect(len(p, row.at)).toBeCloseTo(60, 6);
    expect(p).toEqual([1000, 50, -1940]);
    expect(besideBeacon(row, ship, [{ id: 'a rock', at: [1000, 50, -1900], r: 10 }])).toBeNull();
    expect(besideBeacon(row, ship, [{ id: 'a rock', at: [1000, 50, -1700], r: 10 }])).toEqual([1000, 50, -1940]);
  });
});
