import { describe, expect, it } from 'vitest';
import { MOVERS, PLACES, SECTORS, SECTOR_RADIUS, SUN, mapSectorOf as sectorOf, ringAt, systemOf } from '../../universe/shared/space'; // (the Curve's or the main map's: a neighbourhood's places are out in the Expanse)
import { SECTOR, sectorAt } from '../../../lib/space/address.js';
import { HOME_KEEP, KEEP_OUTS, SUN_KEEP, clearOfKeepOuts, keepGap, keepOutsNear } from './keepOuts';
import { UNIVERSE } from './seed';
import { fullSector } from './space';

const ids = (rows) => rows.map((r) => r.id);
// the worlds that go round with a ring of their own: every mover of the main map but the stations, whose
// ring lies inside the home sphere (a station has no row: see below); the Curve's worlds go round inside
// the pocket, whose one sphere covers them (below)
const RINGED = MOVERS.filter((id) => systemOf(id).kind !== 'station' && sectorOf(...systemOf(id).at) === 'main');
const POCKET = MOVERS.filter((id) => sectorOf(...systemOf(id).at) === 'rickmorty');

describe('keep-outs', () => {
  it('puts home first', () => {
    expect(KEEP_OUTS[0]).toEqual({ id: 'home', at: [0, 0, 0], r: 8000 });
    expect(HOME_KEEP).toBe(8000);
  });

  it('keeps three reaches round each main-map place that is not a station: a sphere where it stands, the ring it sweeps if it goes round', () => {
    const wanted = PLACES.filter((p) => p.kind !== 'station' && sectorOf(...p.at) === 'main');
    expect(wanted.length).toBeGreaterThan(0);
    for (const p of wanted) {
      const sys = systemOf(p.id);
      // (ids are not unique across the sources, so a row is found by id and where it sits)
      const at = sys?.round ? sys.ring.centre : (sys?.at ?? p.at);
      const row = KEEP_OUTS.find((k) => k.id === p.id && k.at.every((v, i) => v === at[i]));
      expect(row, p.id).toBeDefined();
      expect(row.r).toBe(3 * p.reach);
      expect(row.at).not.toBe(p.at);
      expect(row.ring, p.id).toBe(sys?.round ? sys.ring.r : undefined);
    }
    expect(KEEP_OUTS.filter((k) => k.ring).map((k) => k.id).sort()).toEqual([...RINGED].sort());
  });

  it('keeps a ring clear wherever on it the world is, and is made from where the world was laid, not where it is now', () => {
    for (const id of RINGED) {
      const row = KEEP_OUTS.find((k) => k.id === id && k.ring);
      for (const t of [0, 40_000, 1_800_000_123, 1_800_090_000]) {
        const at = ringAt(id, t);
        expect(keepGap(row, at), id).toBeCloseTo(-row.r, 6);
        expect(clearOfKeepOuts(at, 0, [row]), id).toBe(false);
        // just past three reaches off the world, out from its star and above it: clear
        const out = [at[0] + ((at[0] - row.at[0]) / row.ring) * (row.r + 1), at[1], at[2] + ((at[2] - row.at[2]) / row.ring) * (row.r + 1)];
        expect(clearOfKeepOuts(out, 0, [row]), id).toBe(true);
        expect(clearOfKeepOuts([at[0], at[1] + row.r + 1, at[2]], 0, [row]), id).toBe(true);
        expect(clearOfKeepOuts([at[0], at[1] + row.r + 1, at[2]], 2, [row]), id).toBe(false);
      }
      // the star it goes round is not in its band, nor is the middle of the ring
      expect(clearOfKeepOuts(row.at, 0, [row]), id).toBe(true);
    }
    // a row is a copy of what never moves (where the world was laid, its star): it shares no array with
    // layout.js's live places, so the generator makes the same space at any hour (worldsFollow.test.js
    // steps the worlds and finds nothing of the map's that stays; these rows are not of the map's)
    for (const k of KEEP_OUTS) {
      for (const p of PLACES) expect(k.at, k.id).not.toBe(p.at);
      const sys = k.ring ? systemOf(k.id) : null;
      if (sys) {
        expect(Object.isFrozen(sys.ring.centre)).toBe(true);
        expect(k.at).not.toBe(sys.ring.centre);
        expect(k.at).toEqual([...sys.ring.centre]);
      }
    }
  });

  it('measures a ring as a band: every point within r of the circle, level at its height', () => {
    const ring = { id: 'x', at: [1000, 50, -2000], r: 300, ring: 5000 };
    expect(keepGap(ring, [6000, 50, -2000])).toBeCloseTo(-300, 9);
    expect(keepGap(ring, [1000, 50, 3000])).toBeCloseTo(-300, 9);
    expect(keepGap(ring, [6400, 50, -2000])).toBeCloseTo(100, 9);
    expect(keepGap(ring, [5600, 50, -2000])).toBeCloseTo(100, 9);
    expect(keepGap(ring, [6000, 450, -2000])).toBeCloseTo(100, 9);
    expect(keepGap(ring, [1000, 50, -2000])).toBeCloseTo(4700, 9);
    expect(clearOfKeepOuts([6350, 50, -2000], 40, [ring])).toBe(true);
    expect(clearOfKeepOuts([6350, 50, -2000], 60, [ring])).toBe(false);
    // a sphere is the ring of no radius
    const ball = { id: 'y', at: [0, 0, 0], r: 100 };
    expect(keepGap(ball, [0, 160, 0])).toBeCloseTo(60, 9);
    // a ring that crosses a sector's face is handed to both sectors, and to none it is nowhere near
    const across = { id: 'z', at: [58000, 0, 0], r: 300, ring: 5000 };
    expect(keepOutsNear(0, 0, 0, [across])).toEqual([across]);
    expect(keepOutsNear(1, 0, 0, [across])).toEqual([across]);
    expect(keepOutsNear(2, 0, 0, [across])).toEqual([]);
    expect(keepOutsNear(0, 1, 0, [across])).toEqual([]);
  });

  it('keeps the Rick and Morty pocket out as one sphere', () => {
    const rows = KEEP_OUTS.filter((k) => k.at.every((v, i) => v === SECTORS.rickmorty.origin[i]));
    expect(rows).toEqual([{ id: 'rickmorty', at: SECTORS.rickmorty.origin, r: SECTOR_RADIUS.rickmorty + 4000 }]);
  });

  it('needs no row for the Curve’s worlds, which go round the Curve’s Sun: each ring, three reaches round it, lies inside the pocket’s sphere', () => {
    expect(POCKET).toHaveLength(10);
    const pocket = KEEP_OUTS.find((k) => k.id === 'rickmorty' && k.at.every((v, i) => v === SECTORS.rickmorty.origin[i]));
    for (const id of POCKET) {
      const p = PLACES.find((o) => o.id === id);
      expect(KEEP_OUTS.some((k) => k.id === id), id).toBe(false);
      for (let i = 0; i < 64; i++) expect(keepGap(pocket, ringAt(id, (i / 64) * systemOf(id).year)), id).toBeLessThan(-3 * p.reach);
    }
  });

  it('needs no row for the stations, which go round the home sun: their whole ring, three reaches wide, lies inside the home sphere', () => {
    const stations = MOVERS.filter((id) => systemOf(id).kind === 'station');
    expect([0, 6]).toContain(stations.length); // (all six with the stations’ switch on, systems.js’s STATIONS_ORBIT; none with it off)
    for (const id of stations) {
      const p = PLACES.find((o) => o.id === id && o.kind === 'station');
      const { ring } = systemOf(id);
      // the farthest a point of its band comes from the home sphere's middle, well inside it
      expect(Math.hypot(Math.hypot(...[0, 2].map((k) => ring.centre[k])) + ring.r + 3 * p.reach, ring.centre[1]), id).toBeLessThan(HOME_KEEP / 10);
      for (const t of [0, 1_800_000_123, 1_800_000_500]) expect(clearOfKeepOuts(ringAt(id, t), 3 * p.reach, [KEEP_OUTS[0]]), id).toBe(false);
    }
  });

  it('has no row for a station or for a place inside the pocket', () => {
    const wanted = PLACES.filter((p) => p.kind !== 'station' && sectorOf(...p.at) === 'main');
    // home, the Sun an orbit from it, one per wanted place, and the pocket: nothing else
    expect(KEEP_OUTS).toHaveLength(wanted.length + 3);
    expect(KEEP_OUTS[1]).toEqual({ id: 'sun', at: [...SUN.at], r: SUN_KEEP });
    expect(SUN_KEEP).toBeGreaterThan(SUN.r * 4 + 2000); // (its corona's whole reach, four of its radii, with room over)
    expect(PLACES.some((p) => sectorOf(...p.at) === 'rickmorty' || p.kind === 'station')).toBe(true);
  });

  it('finds the keep-outs that meet a sector', () => {
    expect(ids(keepOutsNear(0, 0, 0))).toContain('home');
    expect(ids(keepOutsNear(0, 0, -1))).toContain('rickmorty');
    expect(keepOutsNear(5, 0, 5)).toEqual([]);
    expect(keepOutsNear(0, 2, 0)).toEqual([]);
  });

  it('clears a point only when it is a sphere plus its extent away', () => {
    expect(clearOfKeepOuts([0, 0, 8040], 50)).toBe(false);
    expect(clearOfKeepOuts([0, 0, 8100], 50)).toBe(true);
    expect(clearOfKeepOuts([0, 0, 8040], 50, [])).toBe(true);
  });

  it('has nothing generated in a ring’s band: no system of the old layer or the new, no wonder, no station, no thing', () => {
    const rings = KEEP_OUTS.filter((k) => k.ring);
    expect(rings.length).toBe(RINGED.length);
    // (a ring is level, and may cross a face into a sector of its own neighbourhood's, universe/worldRings.test.js:
    // every sector its band reaches, a keep round its level square, is looked in)
    const sectors = new Map();
    for (const k of rings) {
      const span = k.ring + k.r;
      const [lo, hi] = [sectorAt(k.at[0] - span, k.at[1], k.at[2] - span), sectorAt(k.at[0] + span, k.at[1], k.at[2] + span)];
      for (let sx = lo[0]; sx <= hi[0]; sx++) for (let sz = lo[2]; sz <= hi[2]; sz++) if (keepOutsNear(sx, lo[1], sz, [k]).length) sectors.set(`${sx},${lo[1]},${sz}`, [sx, lo[1], sz]);
    }
    // (each ring's own star's sector among them, and more where a band crosses a face)
    for (const k of rings) expect(sectors.has(sectorAt(...k.at).join(',')), k.id).toBe(true);
    expect(sectors.size).toBeGreaterThan(new Set(rings.map((k) => sectorAt(...k.at).join(','))).size);
    let legacy = 0;
    for (const [sx, sy, sz] of sectors.values()) {
      const s = fullSector(UNIVERSE, sx, sy, sz);
      const here = keepOutsNear(sx, sy, sz, rings);
      legacy += s.legacy.systems; // (the old middle layer's are among them: it never asked the keep-outs)
      for (const k of here) {
        for (const sys of s.systems) expect(keepGap(k, sys.at), `${k.id} by ${sys.id}`).toBeGreaterThanOrEqual(sys.reach);
        for (const w of s.wonders) expect(keepGap(k, w.at), `${k.id} by ${w.id}`).toBeGreaterThanOrEqual(w.r ?? 0);
        for (const st of s.stations ?? []) expect(keepGap(k, st.at), `${k.id} by ${st.id}`).toBeGreaterThan(0);
        for (let i = 0; i < s.things.count; i++) {
          const at = [0, 1, 2].map((a) => s.origin[a] + s.things.at[3 * i + a]);
          expect(keepGap(k, at), `${k.id} by thing ${s.things.slot[i]}`).toBeGreaterThanOrEqual(s.things.size[i]);
        }
      }
    }
    expect(legacy).toBeGreaterThan(0);
  });
});

describe('no generated system stands in what a hand-made place keeps', () => {
  // (every sector a keep-out could reach into: its sphere, or its ring's whole disc, and the widest claim over)
  const SECTOR_SIDE = SECTOR;
  const sectors = new Set();
  for (const k of KEEP_OUTS) {
    const R = k.r + (k.ring ?? 0) + 6500;
    const span = (i) => [Math.floor((k.at[i] - R) / SECTOR_SIDE + 0.5), Math.floor((k.at[i] + R) / SECTOR_SIDE + 0.5)];
    const [x0, x1] = span(0), [y0, y1] = span(1), [z0, z1] = span(2);
    for (let sx = x0; sx <= x1; sx++) for (let sy = y0; sy <= y1; sy++) for (let sz = z0; sz <= z1; sz++) sectors.add(`${sx},${sy},${sz}`);
  }

  it('by its whole claim: its star, its planets, their moons and rings, in every sector a keep-out reaches', () => {
    let systems = 0;
    const inside = [];
    for (const key of sectors) {
      const [sx, sy, sz] = key.split(',').map(Number);
      for (const s of fullSector(UNIVERSE, sx, sy, sz, { things: false, extras: false }).systems) {
        if (s.host) continue; // (a hand-made system's own row)
        systems++;
        for (const k of KEEP_OUTS) if (keepGap(k, s.at) < s.claim) inside.push(`${s.id} in ${k.id}'s by ${Math.round(s.claim - keepGap(k, s.at))}`);
      }
    }
    expect(sectors.size).toBeGreaterThanOrEqual(20);
    expect(systems).toBeGreaterThan(4000);
    expect(inside).toEqual([]);
  }, 60_000);

  it('stands E:-1,0:0 off the Sun, which it crowded, and moves no other system of its sector', () => {
    const sector = fullSector(UNIVERSE, -1, 0, 0, { things: false, extras: false });
    const first = sector.systems[0];
    expect(first.id).toBe('E:-1,0:0');
    // (it stood 8,304 from the Sun, whose keep is 8,000, and reached 3,836 into it)
    const away = Math.hypot(first.at[0] - SUN.at[0], first.at[1] - SUN.at[1], first.at[2] - SUN.at[2]);
    expect(away).toBeGreaterThanOrEqual(SUN_KEEP + first.claim);
    expect(away).toBeLessThan(SUN_KEEP + first.claim + 2);
    // (and its planets go round it where it stands now)
    for (const p of first.planets) expect(Math.hypot(p.at[0] - first.at[0], p.at[2] - first.at[2])).toBeLessThanOrEqual(first.claim);
    // (clear of its neighbours by both their claims)
    for (const s of sector.systems.slice(1)) expect(Math.hypot(s.at[0] - first.at[0], s.at[1] - first.at[1], s.at[2] - first.at[2])).toBeGreaterThan(s.claim + first.claim);
  });
});
