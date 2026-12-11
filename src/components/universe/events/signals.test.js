import { describe, expect, it } from 'vitest';
import { sectorAt, sectorKey } from '../../../lib/space/address.js';
import { THING_KINDS, UNIVERSE, fullSector, rowAt, thingRow, traitsOf, universeOf, wormholeExit } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { noseOf } from '../ship';
import { SIDES } from '../sides';
import { NPC } from '../npcs/brains/common';
import { FOLLOW, SIGNAL, SIGNALS, STRANDED, TRADER, TREASURE, WORMHOLE, besideBeacon, createStranded, createTreasure, sectorsApart, signalAhead, signalSpot, strandedPath, traderPlan, wormholeFrom, wormholeSpot } from './signals';
import { zonesAround } from './zones';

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

describe('a wormhole', () => {
  // (out in E:1,0, nowhere near anything hand-made)
  const ship = { x: 130000, y: 2000, z: -9000, heading: 0.3, pitch: 0, speed: 0 };

  it('throws from the sector it opens in, the same for the same universe, sector and n, and another for another n or universe', () => {
    const a = wormholeFrom(UNIVERSE, ship, 1);
    expect(a.sector).toEqual(sectorAt(ship.x, ship.y, ship.z));
    expect(a.sector).toEqual([1, 0, 0]);
    expect(wormholeFrom(UNIVERSE, { ...ship, x: ship.x + 5000, z: ship.z - 3000 }, 1)).toEqual(a); // (elsewhere in that sector)
    expect(wormholeFrom(UNIVERSE, ship, 2).seed).not.toEqual(a.seed);
    expect(wormholeFrom(universeOf('marble'), ship, 1).seed).not.toEqual(a.seed);
    expect(wormholeFrom(UNIVERSE, { ...ship, x: ship.x + 120000 }, 1).seed).not.toEqual(a.seed); // (the next sector over)
  });

  it('is what lane 4a’s one rule throws by: 30 to 80 sectors on, said in whole sectors straight across', () => {
    for (let n = 1; n <= 40; n++) {
      const from = wormholeFrom(UNIVERSE, ship, n);
      const exit = wormholeExit(from, UNIVERSE);
      const d = Math.hypot(...exit.sector.map((v, k) => v - from.sector[k]));
      expect(d, `n ${n}`).toBeGreaterThanOrEqual(29.5);
      expect(d, `n ${n}`).toBeLessThanOrEqual(80.5);
      expect(exit.key).toBe(sectorKey(...exit.sector));
      expect(sectorsApart(from.sector, exit.sector), `n ${n}`).toBe(Math.round(d));
    }
  });

  it('counts sectors apart straight across, rounded', () => {
    expect(sectorsApart([1, 0, 0], [41, -3, 7])).toBe(41);
    expect(sectorsApart([1, 0, 0], [1, 0, 0])).toBe(0);
    expect(sectorsApart([2, 0, 0], [-1, 0, 0])).toBe(3);
    expect(sectorsApart([0, 0, 0], [30, 30, 30])).toBe(52);
  });

  it('opens 120 to 220 along the 3D nose, off to one side by twice its size, clear of a solid, for level and pitched ships', () => {
    const rand = seeded(13);
    for (let i = 0; i < 50; i++) {
      const s = { x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 };
      const at = [s.x, s.y, s.z];
      const nose = noseOf(s);
      const solid = { id: 'in the way', at: at.map((v, k) => v + nose[k] * 170), r: 20 };
      const p = wormholeSpot(s, rand, i % 3 ? [] : [solid]);
      expect(p).not.toBeNull();
      const v = p.map((c, k) => c - at[k]);
      const along = v[0] * nose[0] + v[1] * nose[1] + v[2] * nose[2];
      expect(along).toBeGreaterThanOrEqual(WORMHOLE.ahead[0] - 1e-6);
      expect(along).toBeLessThanOrEqual(WORMHOLE.ahead[1] + 1e-6);
      expect(Math.hypot(...v.map((c, k) => c - nose[k] * along))).toBeCloseTo(2 * WORMHOLE.r, 6);
      if (!(i % 3)) expect(len(p, solid.at)).toBeGreaterThan(solid.r + WORMHOLE.clear);
    }
    expect(wormholeSpot({ x: 0, y: 0, z: 0, heading: 0, pitch: 0 }, seeded(), [{ id: 'wall', at: [0, 0, -170], r: 2000 }])).toBeNull();
  });
});

describe('a trader’s hail', () => {
  const s = fullSector(UNIVERSE, 1, 0, 0, { lattice: false });
  const st = s.stations[0];
  const top = s.stations.reduce((a, b) => (b.at[1] > a.at[1] ? b : a));
  const zonesAt = (ship) => zonesAround(new Map([[s.id, s]]), [ship.x, ship.y, ship.z], { rowAt });
  const by = { x: st.at[0] + 2000, y: st.at[1] + 300, z: st.at[2] - 1000, heading: 1.1, pitch: 0, speed: 0 };

  it('places the side’s merchant outside the nearest station with a deal: Lando for Star Wars, Saul for Breaking Bad', () => {
    const zones = zonesAt(by);
    const lando = traderPlan({ side: SIDES.starwars, zones, ship: by });
    expect(lando.npc).toBe('lando');
    expect(lando.station).toEqual({ id: st.id, name: st.name, at: st.at });
    const host = zones.find((z) => z.id === st.id);
    expect(lando.at).toEqual({ x: st.at[0], y: st.at[1] + host.reach + NPC.park, z: st.at[2] });
    expect(traderPlan({ side: SIDES.breakingbad, zones, ship: by }).npc).toBe('saul');
  });

  it('brings nobody for a side with no merchant, nor 40,000 from any station, nor with no side or ship', () => {
    expect(traderPlan({ side: SIDES.rickmorty, zones: zonesAt(by), ship: by })).toBeNull();
    const away = { x: top.at[0], y: top.at[1] + 40000, z: top.at[2], heading: 0, pitch: 0 };
    const zones = zonesAt(away);
    expect(zones.some((z) => z.what === 'station' && len(z.at, [away.x, away.y, away.z]) - z.reach <= TRADER.near)).toBe(false);
    expect(traderPlan({ side: SIDES.starwars, zones, ship: away })).toBeNull();
    expect(traderPlan({ side: null, zones: zonesAt(by), ship: by })).toBeNull();
    expect(traderPlan({ side: SIDES.starwars, zones: zonesAt(by), ship: null })).toBeNull();
  });
});

describe('a rescued ship’s way out', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
  const at = [0, 0, -700];
  it('takes the clear side of its beacon when its first departure path crosses rock', () => {
    const rock = { at: [20, 0, -700], r: 12 };
    expect(strandedPath(at, ship, [rock])[2][0]).toBe(-SIGNAL.clear);
    expect(strandedPath(at, ship, [{ at, r: 1 }])).toBeNull();
  });
});
