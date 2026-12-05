import { describe, expect, it } from 'vitest';
import { PLACES, SECTORS, SECTOR_RADIUS, mapSectorOf as sectorOf, systemOf } from '../../universe/shared/space'; // (the Curve's or the main map's: a neighbourhood's places are out in the Expanse)
import { MOVERS, ringAt } from '../../universe/systems';
import { setWorldsTime, worldsLaid } from '../../universe/worldsNow';
import { HOME_KEEP, KEEP_OUTS, clearOfKeepOuts, keepGap, keepOutsNear } from './keepOuts';

const ids = (rows) => rows.map((r) => r.id);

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
    expect(KEEP_OUTS.filter((k) => k.ring).map((k) => k.id).sort()).toEqual([...MOVERS].sort());
  });

  it('keeps a ring clear wherever on it the world is, and is made from where the world was laid, not where it is now', () => {
    for (const id of MOVERS) {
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
    // the worlds stepped on, the rows are what they were: the generator makes the same space at any hour
    const before = JSON.stringify(KEEP_OUTS);
    setWorldsTime(1_800_000_123, { at: ringAt, ids: ['marvel', 'office', 'music'] });
    expect(JSON.stringify(KEEP_OUTS)).toBe(before);
    worldsLaid();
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

  it('has no row for a station or for a place inside the pocket', () => {
    const wanted = PLACES.filter((p) => p.kind !== 'station' && sectorOf(...p.at) === 'main');
    // home, one per wanted place, and the pocket: nothing else
    expect(KEEP_OUTS).toHaveLength(wanted.length + 2);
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
});
