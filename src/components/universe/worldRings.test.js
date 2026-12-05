import { describe, expect, it } from 'vitest';
import { HELD, MOVERS, WORLDS_ORBIT, WORLD_IDS, ringAt, systemOf } from './systems';
import { BODIES, LAID, REACH, SUN } from './layout';
import { PLACES, WONDERS, reachOf } from './deep';
import { NEIGHBOURHOOD_OF, neighbourhoodInSector } from './neighbourhoods';
import { REGIONS } from './regions';
import { HOME_BEACONS, NODES } from './waypoints';
import { PHONE } from './phone';
import { SOLIDS } from './ship';
import { SECTOR, sectorAt } from '../../lib/space/address';

// how far a point is from a world's ring: from its circle, level at the world's own height
const offRing = (ring, at) => Math.hypot(Math.hypot(at[0] - ring.centre[0], at[2] - ring.centre[2]) - ring.r, at[1] - ring.centre[1]);
// what a world keeps clear round itself, wherever on its ring it is: the generator's three reaches (expanse/gen/keepOuts.js)
const keep = (id) => 3 * REACH[id];
const rings = MOVERS.map((id) => ({ id, ...systemOf(id) }));
const STATIONS = BODIES.filter((id) => systemOf(id).kind === 'station');
const FANDOMS = ['breakingbad', 'caribbean', 'invincible', 'marvel', 'office', 'travel'];

// Two worlds of one star, apart for good. Either their rings are never nearer than both their keeps,
// or they are on one ring and turn as one: the same middle, the same radius and the same whole turns
// a cycle, so the gap between them is the gap they were laid with, for ever, and that gap is clear of
// both their reaches. Two on one ring with different years, or on rings a little apart, could meet.
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const asOne = (a, b) => a.ring.revs === b.ring.revs && Math.abs(a.ring.r - b.ring.r) < 1e-6 && Math.hypot(a.ring.centre[0] - b.ring.centre[0], a.ring.centre[2] - b.ring.centre[2]) < 1e-6;
function apartForGood(a, b, { keepOf = keep, reachOf: reach = (id) => REACH[id] } = {}) {
  if (asOne(a, b)) return far(a.at, b.at) > reach(a.id) + reach(b.id);
  return Math.hypot(a.ring.r - b.ring.r, a.ring.centre[1] - b.ring.centre[1]) > keepOf(a.id) + keepOf(b.id);
}

describe('the rings the hand-made worlds go round', () => {
  it('moves the worlds whose ring fits, and says why of each that is held', () => {
    expect(WORLDS_ORBIT).toBe(true);
    expect([...MOVERS].sort()).toEqual([...FANDOMS, ...STATIONS.filter((id) => systemOf(id).round)].sort());
    // every other world with a star is held, with a sentence
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      if (s.star && !s.round) expect(s.held, id).toMatch(/^[A-Z].*\.$/);
    }
    expect(Object.keys(HELD).sort()).toEqual(['aurelia', 'gaming', 'glacia', 'middleearth', 'music', 'potter', 'rickmorty', 'transformers']);
  });

  it('keeps every ring in its own sector, a keep’s width from each face, in its neighbourhood’s space', () => {
    for (const { id, ring } of rings) {
      const home = sectorAt(...LAID[id]);
      for (const axis of [0, 2]) {
        const mid = home[axis === 0 ? 0 : 2] * SECTOR;
        expect(ring.centre[axis] - ring.r - keep(id), id).toBeGreaterThan(mid - SECTOR / 2);
        expect(ring.centre[axis] + ring.r + keep(id), id).toBeLessThan(mid + SECTOR / 2);
      }
      for (let i = 0; i < 64; i++) {
        const p = ringAt(id, (i / 64) * systemOf(id).year);
        expect(sectorAt(...p), id).toEqual(home);
        expect(neighbourhoodInSector(sectorAt(...p))?.id, id).toBe(NEIGHBOURHOOD_OF[id]);
      }
    }
  });

  it('sweeps nothing that stands still: no wonder, no held world, no beacon, no other place’s ramp', () => {
    for (const { id, ring, star } of rings) {
      for (const w of WONDERS) {
        // (its own star is in the middle: the ring is well out past its reach, and its planets')
        const gap = offRing(ring, w.at) - Math.max(reachOf(w), w.cloud ?? 0);
        expect(gap, `${id} by ${w.id}`).toBeGreaterThan(w.id === star ? 3000 : keep(id));
      }
      for (const b of BODIES) {
        if (MOVERS.includes(b)) continue;
        expect(offRing(ring, LAID[b]) - REACH[b], `${id} by ${b}`).toBeGreaterThan(keep(id));
      }
      for (const r of REGIONS) expect(offRing(ring, r.hub), `${id} by ${r.name}’s beacon`).toBeGreaterThan(keep(id));
      // (the home system's four beacons, and the phone past the belt, which no table of worlds holds)
      for (const b of HOME_BEACONS) expect(offRing(ring, b.at), `${id} by ${b.id}`).toBeGreaterThan(keep(id));
      expect(offRing(ring, PHONE.at) - PHONE.reach, `${id} by the phone`).toBeGreaterThan(keep(id));
      for (const n of NODES) {
        if (n.kind !== 'ramp' || MOVERS.includes(n.place)) continue;
        expect(offRing(ring, n.at), `${id} by ${n.id}`).toBeGreaterThan(keep(id));
      }
    }
  });

  it('keeps two worlds of one star apart for good: their rings never nearer than both their keeps, or on one ring turning as one', () => {
    for (const a of rings) {
      for (const b of rings) {
        if (a.id >= b.id || a.star !== b.star) continue;
        expect(apartForGood(a, b), `${a.id} and ${b.id}`).toBe(true);
      }
    }
    // and a ramp rides with its world, 1.6 reaches off it: inside its own keep, so inside nothing else's
    for (const n of NODES) {
      if (n.kind !== 'ramp' || !MOVERS.includes(n.place)) continue;
      expect(Math.hypot(...n.at.map((v, k) => v - LAID[n.place][k])), n.id).toBeLessThan(keep(n.place));
    }
  });

  it('lets worlds share a ring only when they turn as one, and still fails two that could meet', () => {
    const world = (id, at, r, revs, y = at[1]) => ({ id, at, ring: { centre: [0, y, 0], r, revs } });
    const opts = { keepOf: () => 75, reachOf: () => 25 };
    const a = world('a', [140, 0, 0], 140, 4890);
    // one ring, one year, laid a sixth of a turn apart: the gap never changes
    expect(apartForGood(a, world('b', [70, 2, 121.24], 140, 4890, 2), opts)).toBe(true);
    // one ring, one year, laid touching: they would stay touching
    expect(apartForGood(a, world('b', [136, 0, 33], 140, 4890), opts)).toBe(false);
    // one ring, two years: the quicker catches the slower
    expect(apartForGood(a, world('b', [-140, 0, 0], 140, 4889), opts)).toBe(false);
    // rings a little apart, so two years: the inner laps the outer, 12 apart at the nearest
    expect(apartForGood(a, world('b', [-152, 0, 0], 152, 4322), opts)).toBe(false);
    // one radius round another middle: the rings cross
    expect(apartForGood(a, { id: 'b', at: [200, 0, 0], ring: { centre: [60, 0, 0], r: 140, revs: 4890 } }, opts)).toBe(false);
    // rings both their keeps apart: clear, as the fandoms' worlds are
    expect(apartForGood(a, world('b', [300, 0, 0], 300, 1558), opts)).toBe(true);
    // and the stations themselves, held or flown: one ring, one year, a ring's radius between neighbours
    const stations = STATIONS.map((id) => ({ id, ...systemOf(id) }));
    expect(stations).toHaveLength(6);
    expect(new Set(stations.map((s) => s.ring.revs)).size).toBe(1);
    for (const s of stations) {
      expect(s.ring.r).toBeCloseTo(stations[0].ring.r, 9);
      if (s.round) expect(s.year).toBe(stations[0].year);
      for (const o of stations) if (s.id < o.id) expect(apartForGood(s, o), `${s.id} and ${o.id}`).toBe(true);
    }
    const gaps = stations.flatMap((s) => stations.filter((o) => o.id !== s.id).map((o) => far(s.at, o.at)));
    expect(Math.min(...gaps)).toBeGreaterThan(139);
    // going round, a station stays clear of its own sun's heat: its near side past the sun's solid reach
    const sun = SOLIDS.find((o) => o.id === 'sun');
    for (const s of stations) expect(offRing(s.ring, SUN.at) - sun.reach, s.id).toBeGreaterThan(REACH[s.id]);
  });

  it('holds only for a reason that is true: each held ring measured', () => {
    const ringOf = (id) => systemOf(id).ring;
    const crosses = (id) => {
      const { centre, r } = ringOf(id);
      return [0, 2].some((axis) => Math.floor((centre[axis] - r + SECTOR / 2) / SECTOR) !== Math.floor((centre[axis] + r + SECTOR / 2) / SECTOR));
    };
    for (const id of ['transformers', 'music', 'gaming']) expect(crosses(id), id).toBe(true);
    // the nebulae's gas (deep.js's cloud) is in the way of the Old Roads' worlds and of Music
    const gas = (id) => WONDERS.find((w) => w.id === id);
    expect(offRing(ringOf('middleearth'), gas('veil').at)).toBeLessThan(gas('veil').cloud);
    expect(offRing(ringOf('potter'), gas('veil').at)).toBeLessThan(gas('veil').cloud);
    expect(offRing(ringOf('music'), gas('cradle').at)).toBeLessThan(gas('cradle').cloud);
    // the portal stands on Rick and Morty's world's ring
    expect(offRing(ringOf('rickmorty'), PLACES.find((p) => p.id === 'rmportal').at)).toBeLessThan(keep('rickmorty'));
    // and every world that does go round would cross nothing of the kind
    for (const id of MOVERS) expect(crosses(id), id).toBe(false);
  });
});
