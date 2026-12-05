import { describe, expect, it } from 'vitest';
import { HELD, MOVERS, STATIONS_ORBIT, WORLDS_ORBIT, WORLD_IDS, ringAt, systemOf } from './systems';
import { BELT, BODIES, LAID, REACH, SUN } from './layout';
import { PARK_GAP, SHIP } from './ship';
import { hotEdge } from './starHeat';
import { PLACES, WONDERS, reachOf } from './deep';
import { NEIGHBOURHOOD_OF, neighbourhoodInSector } from './neighbourhoods';
import { REGIONS } from './regions';
import { NODES } from './waypoints';
import { SECTOR, sectorAt } from '../../lib/space/address';

// how far a point is from a world's ring: from its circle, level at the world's own height
const offRing = (ring, at) => Math.hypot(Math.hypot(at[0] - ring.centre[0], at[2] - ring.centre[2]) - ring.r, at[1] - ring.centre[1]);
// what a world keeps clear round itself, wherever on its ring it is: the generator's three reaches (expanse/gen/keepOuts.js)
const keep = (id) => 3 * REACH[id];
const rings = MOVERS.map((id) => ({ id, ...systemOf(id) }));
// two of one star's worlds whose rings are both their keeps apart; and two that turn as one: the same
// middle, the same ring and the same whole turns a cycle, so they keep the angle between them for good
const apartForGood = (a, b) => a.star !== b.star || Math.hypot(a.ring.r - b.ring.r, a.ring.centre[1] - b.ring.centre[1]) > keep(a.id) + keep(b.id);
const asOne = (a, b) => a.ring.centre[0] === b.ring.centre[0] && a.ring.centre[2] === b.ring.centre[2] && Math.abs(a.ring.r - b.ring.r) < 1e-9 && a.ring.revs === b.ring.revs;

describe('the rings the hand-made worlds go round', () => {
  it('moves the worlds whose ring fits, and says why of each that is held', () => {
    expect(WORLDS_ORBIT).toBe(true);
    const stations = STATIONS_ORBIT ? ['contact', 'experience', 'home', 'projects', 'resume', 'terminal'] : [];
    expect([...MOVERS].sort()).toEqual([...stations, 'breakingbad', 'caribbean', 'invincible', 'marvel', 'office', 'travel'].sort());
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
      for (const n of NODES) {
        if (n.kind !== 'ramp' || MOVERS.includes(n.place)) continue;
        expect(offRing(ring, n.at), `${id} by ${n.id}`).toBeGreaterThan(keep(id));
      }
    }
  });

  it('lets worlds share a ring only when they turn as one: the stations, a rigid hexagon, each as far from the next at any hour', () => {
    const one = rings.filter((a) => rings.some((b) => b.id !== a.id && !apartForGood(a, b)));
    expect(one.map((r) => r.id).sort()).toEqual(STATIONS_ORBIT ? ['contact', 'experience', 'home', 'projects', 'resume', 'terminal'] : []);
    for (const a of one) {
      for (const b of one) {
        if (a.id >= b.id) continue;
        expect(asOne(a, b), `${a.id} and ${b.id}`).toBe(true);
        const laid = Math.hypot(...LAID[a.id].map((v, k) => v - LAID[b.id][k]));
        expect(laid, `${a.id} and ${b.id}`).toBeGreaterThan(REACH[a.id] + REACH[b.id] + 60);
        for (const t of [0, 300, 1_800_000_123, 1_800_000_123 + a.year / 3]) {
          const p = ringAt(a.id, t);
          const q = ringAt(b.id, t);
          expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${a.id} and ${b.id} at ${t}`).toBeCloseTo(laid, 6);
        }
      }
    }
  });

  it('keeps the stations’ ring between the home sun’s heat and the belt, a parked ship and all', () => {
    for (const id of ['home', 'experience', 'projects', 'resume', 'contact', 'terminal']) {
      const { ring } = systemOf(id);
      // (a ship parked on the sun's side of a station is its park nearer the sun than the station)
      expect(ring.r - REACH[id] - PARK_GAP.near - SHIP.radius, id).toBeGreaterThan(hotEdge(SUN.r));
      expect(ring.r + REACH[id] + PARK_GAP.near, id).toBeLessThan(BELT.inner);
    }
  });

  it('keeps two worlds of one star apart for good: their rings never nearer than both their keeps', () => {
    for (const a of rings) {
      for (const b of rings) {
        if (a.id >= b.id || a.star !== b.star || asOne(a, b)) continue;
        const gap = Math.hypot(a.ring.r - b.ring.r, a.ring.centre[1] - b.ring.centre[1]);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThan(keep(a.id) + keep(b.id));
      }
    }
    // and a ramp rides with its world, 1.6 reaches off it: inside its own keep, so inside nothing else's
    for (const n of NODES) {
      if (n.kind !== 'ramp' || !MOVERS.includes(n.place)) continue;
      expect(Math.hypot(...n.at.map((v, k) => v - LAID[n.place][k])), n.id).toBeLessThan(keep(n.place));
    }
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
