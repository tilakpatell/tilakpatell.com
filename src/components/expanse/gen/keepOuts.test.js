import { describe, expect, it } from 'vitest';
import { MOVERS, PLACES, SECTORS, SECTOR_RADIUS, mapSectorOf as sectorOf, ringAt, systemOf } from '../../universe/shared/space'; // (the Curve's or the main map's: a neighbourhood's places are out in the Expanse)
import { sectorAt } from '../../../lib/space/address.js';
import { HOME_KEEP, KEEP_OUTS, STATIONS_RING, clearOfKeepOuts, keepGap, keepOutsNear } from './keepOuts';
import { UNIVERSE } from './seed';
import { fullSector } from './space';

const ids = (rows) => rows.map((r) => r.id);
// the stations are six places on one ring: their keep-out is one row for that ring, not a row each
const STATIONS = PLACES.filter((p) => p.kind === 'station');
const flown = STATIONS.filter((p) => systemOf(p.id).round);
// the worlds with a ring of their own: every mover that is no station
const OWN_RING = MOVERS.filter((id) => !STATIONS.some((p) => p.id === id));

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
    expect(KEEP_OUTS.filter((k) => k.ring).map((k) => k.id).sort()).toEqual([...OWN_RING, ...(flown.length ? [STATIONS_RING] : [])].sort());
  });

  it('counts the stations’ ring as one ring: the band all six sweep, whole inside the home sphere', () => {
    const rows = KEEP_OUTS.filter((k) => k.id === STATIONS_RING);
    expect(rows).toHaveLength(flown.length ? 1 : 0);
    // (no station has a row of its own, held or flown)
    for (const p of STATIONS) expect(KEEP_OUTS.some((k) => k.at.every((v, i) => v === p.at[i])), p.id).toBe(false);
    if (!flown.length) return;
    expect(flown).toHaveLength(6);
    const [row] = rows;
    expect(row.ring).toBeCloseTo(140, 6);
    expect(row.at[0]).toBe(0);
    expect(row.at[2]).toBe(0);
    for (const p of STATIONS) {
      for (const t of [0, 215, 40_000, 1_800_000_123]) {
        const at = ringAt(p.id, t);
        // wherever on the ring a station is, three of its reaches round it are in the band
        expect(keepGap(row, at), p.id).toBeLessThanOrEqual(-3 * p.reach + 1e-6);
        expect(clearOfKeepOuts([at[0], at[1] + 3 * p.reach - 1, at[2]], 0, [row]), p.id).toBe(false);
      }
    }
    // the sun in the middle is not in the band, and a point past it is clear
    expect(clearOfKeepOuts([0, 0, 0], 0, [row])).toBe(true);
    expect(clearOfKeepOuts([row.ring + row.r + 1, 0, 0], 0, [row])).toBe(true);
    // the home sphere holds all of it, so the row takes nothing from the generator that home had not
    const home = KEEP_OUTS[0];
    expect(row.ring + row.r).toBeLessThan(home.r / 10);
    for (const at of [[row.ring + row.r, 0, 0], [0, row.r, row.ring], [-row.ring, -row.r, 0]]) expect(clearOfKeepOuts(at, 0, [home])).toBe(false);
    // and it is handed to the Core's sector alone
    expect(ids(keepOutsNear(0, 0, 0))).toContain(STATIONS_RING);
    expect(ids(keepOutsNear(1, 0, 0))).not.toContain(STATIONS_RING);
  });

  it('keeps a ring clear wherever on it the world is, and is made from where the world was laid, not where it is now', () => {
    for (const id of OWN_RING) {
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
      const sys = k.ring && k.id !== STATIONS_RING ? systemOf(k.id) : null;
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

  it('has no row for a station of its own or for a place inside the pocket', () => {
    const wanted = PLACES.filter((p) => p.kind !== 'station' && sectorOf(...p.at) === 'main');
    // home, one per wanted place, the stations' one ring while they go round, and the pocket: nothing else
    expect(KEEP_OUTS).toHaveLength(wanted.length + 2 + (flown.length ? 1 : 0));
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
    expect(rings.length).toBe(OWN_RING.length + (flown.length ? 1 : 0));
    // (a ring fits in its star's sector, universe/worldRings.test.js, and is level: its band is all in that one cube)
    const sectors = new Map(rings.map((k) => [sectorAt(...k.at).join(','), sectorAt(...k.at)]));
    for (const [sx, sy, sz] of sectors.values()) {
      const s = fullSector(UNIVERSE, sx, sy, sz);
      const here = rings.filter((k) => sectorAt(...k.at).join(',') === `${sx},${sy},${sz}`);
      // (the old middle layer's are among them: it never asked the keep-outs. The Core has none of them:
      // the stations' ring is in the home sphere, where nothing generated is)
      if (here.some((k) => k.id !== STATIONS_RING)) expect(s.legacy.systems).toBeGreaterThan(0);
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
  });
});
