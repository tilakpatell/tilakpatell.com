import { describe, expect, it } from 'vitest';
import { HELD, MOVERS, STATIONS_ORBIT, WORLDS_ORBIT, WORLD_IDS, ringAt, systemOf } from './systems';
import { HOME_BAND, BODIES, LAID, REACH, SECTORS, SECTOR_OF, SUN } from './layout';
import { PARK_GAP, SHIP } from './ship';
import { hotEdge } from './starHeat';
import { PLACES, WONDERS, reachOf } from './deep';
import { NEIGHBOURHOOD_OF, neighbourhoodInSector } from './neighbourhoods';
import { REGIONS } from './regions';
import { NODES } from './waypoints';
import { RIDES_WITH } from './worldsNow';
import { SPREAD } from './scale';
import { SECTOR, sectorAt } from '../../lib/space/address';

// how far a point is from a world's ring: from its circle, level at the world's own height
const offRing = (ring, at) => Math.hypot(Math.hypot(at[0] - ring.centre[0], at[2] - ring.centre[2]) - ring.r, at[1] - ring.centre[1]);
// a world's reach: a body's (layout.js), a wonder world's its own (deep.js's reachOf, as PLACES has it)
const reach = (id) => REACH[id] ?? reachOf(WONDERS.find((w) => w.id === id));
// what a world keeps clear round itself, wherever on its ring it is: the generator's three reaches (expanse/gen/keepOuts.js)
const keep = (id) => 3 * reach(id);
// where it was laid (a wonder's own `at` moves: its row keeps a copy)
const laid = (id) => LAID[id] ?? systemOf(id).at;
// how far a ring keeps from its own star's middle: well out past its reach and its planets', 3,000 on the main map; the
// pocket's layout is a spread smaller than the main map's (layout.js), and so is what it keeps
const ownGap = (id) => (SECTOR_OF[id] === 'rickmorty' ? 3000 / SPREAD : 3000);
const rings = MOVERS.map((id) => ({ id, ...systemOf(id) }));
// two of one star's worlds whose rings are both their keeps apart; and two that turn as one: the same
// middle, the same ring and the same whole turns a cycle, so they keep the angle between them for good
const apartForGood = (a, b) => a.star !== b.star || Math.hypot(a.ring.r - b.ring.r, a.ring.centre[1] - b.ring.centre[1]) > keep(a.id) + keep(b.id);
const asOne = (a, b) => a.ring.centre[0] === b.ring.centre[0] && a.ring.centre[2] === b.ring.centre[2] && Math.abs(a.ring.r - b.ring.r) < 1e-9 && a.ring.revs === b.ring.revs;
// every sector the band a ring sweeps can reach, a keep round it: the cells its level square spans
function cellsOf({ id, ring }) {
  const k = keep(id);
  const lo = sectorAt(ring.centre[0] - ring.r - k, ring.centre[1], ring.centre[2] - ring.r - k);
  const hi = sectorAt(ring.centre[0] + ring.r + k, ring.centre[1], ring.centre[2] + ring.r + k);
  const out = [];
  for (let sx = lo[0]; sx <= hi[0]; sx++) for (let sz = lo[2]; sz <= hi[2]; sz++) out.push([sx, lo[1], sz]);
  return out;
}

describe('the rings the hand-made worlds go round', () => {
  it('moves every world, each round a star of its own, and holds only Earth, which is home', () => {
    expect(WORLDS_ORBIT).toBe(true);
    // (Earth goes round the Sun once a real year, no motion at all in a visit, and it is the middle everything at home is
    // measured from: it has its sun and its ring, and is held, with its why)
    expect(Object.keys(HELD)).toEqual(['travel']);
    expect(HELD.travel).toMatch(/home.*year/);
    // (the owner's word of 2026-12-06: "Make sure all worlds have a sun (including custom ones) and they orbit")
    for (const id of WORLD_IDS) {
      const s = systemOf(id);
      expect(s.star, id).toBeTruthy();
      expect(s.ring, id).toBeTruthy();
      expect(s.held, id).toBe(id === 'travel' ? HELD.travel : s.kind === 'station' && !STATIONS_ORBIT ? s.held : null);
      if (id !== 'travel' && (s.kind !== 'station' || STATIONS_ORBIT)) expect(MOVERS, id).toContain(id);
    }
    expect(MOVERS).toHaveLength((STATIONS_ORBIT ? WORLD_IDS.length : WORLD_IDS.length - 6) - 1); // (all but Earth)
  });

  it('keeps every ring, a keep’s width round it, in its own neighbourhood’s sectors', () => {
    for (const r of rings) {
      // (a neighbourhood's sectors: where its worlds, its landmarks or its middle lie, neighbourhoods.js; the Core and
      // the pocket are no neighbourhood's)
      for (const cell of cellsOf(r)) expect(neighbourhoodInSector(cell)?.id, `${r.id} in ${cell}`).toBe(NEIGHBOURHOOD_OF[r.id]);
      const home = sectorAt(...laid(r.id));
      for (let i = 0; i < 64; i++) {
        const p = ringAt(r.id, (i / 64) * r.year);
        expect(neighbourhoodInSector(sectorAt(...p))?.id, r.id).toBe(NEIGHBOURHOOD_OF[r.id]);
        // (a world of the Core or the pocket stays in its own sector of the grid)
        if (!NEIGHBOURHOOD_OF[r.id]) expect(sectorAt(...p), r.id).toEqual(home);
      }
    }
  });

  it('keeps the pocket’s rings inside the pocket, a keep inside its edge, and the home system’s inside the main map’s', () => {
    for (const r of rings) {
      const sector = SECTORS[SECTOR_OF[r.id] ?? 'main'] ?? SECTORS.main;
      const o = sector.origin;
      const far = Math.hypot(r.ring.centre[0] - o[0], r.ring.centre[2] - o[2]) + r.ring.r + keep(r.id);
      if (SECTOR_OF[r.id] === 'rickmorty') expect(Math.hypot(far, r.ring.centre[1] - o[1]), r.id).toBeLessThan(sector.edge);
      else if (!NEIGHBOURHOOD_OF[r.id]) expect(far, r.id).toBeLessThan(sector.edge);
    }
  });

  it('sweeps nothing that stands still: no wonder, no held world, no beacon, no other place’s ramp', () => {
    const goes = (id) => MOVERS.includes(id) || Boolean(RIDES_WITH[id]);
    for (const { id, ring, star } of rings) {
      for (const w of WONDERS) {
        // (a wonder that goes round, or rides with a world, is met in the test of worlds that go round together)
        if (goes(w.id)) continue;
        // (its own star is in the middle: the ring is well out past its reach, and its planets')
        const gap = offRing(ring, w.at) - Math.max(reachOf(w), w.cloud ?? 0);
        expect(gap, `${id} by ${w.id}`).toBeGreaterThan(w.id === star ? ownGap(id) : keep(id));
      }
      for (const b of BODIES) {
        if (MOVERS.includes(b)) continue;
        expect(offRing(ring, LAID[b]) - REACH[b], `${id} by ${b}`).toBeGreaterThan(keep(id));
      }
      for (const r of REGIONS) expect(offRing(ring, r.hub), `${id} by ${r.name}’s beacon`).toBeGreaterThan(keep(id));
      for (const n of NODES) {
        if (n.kind !== 'ramp' || goes(n.place)) continue;
        expect(offRing(ring, n.at), `${id} by ${n.id}`).toBeGreaterThan(keep(id));
      }
    }
  });

  it('keeps a portal that rides with its world off every other world’s ring', () => {
    for (const [place, world] of Object.entries(RIDES_WITH)) {
      const p = PLACES.find((x) => x.id === place);
      const off = Math.hypot(...p.at.map((v, k) => v - LAID[world][k]));
      // (it keeps its side of its world, inside the world's own keep, so it is inside nothing else's)
      expect(off, place).toBeLessThan(keep(world));
      for (const r of rings) if (r.id !== world) expect(offRing(r.ring, p.at) - p.reach, `${place} by ${r.id}`).toBeGreaterThan(keep(r.id) + off);
    }
  });

  it('lets worlds share a ring only when they turn as one: the stations, a rigid hexagon, each as far from the next at any hour', () => {
    const one = rings.filter((a) => rings.some((b) => b.id !== a.id && !apartForGood(a, b)));
    expect(one.map((r) => r.id).sort()).toEqual(STATIONS_ORBIT ? ['contact', 'experience', 'home', 'projects', 'resume', 'terminal'] : []);
    for (const a of one) {
      for (const b of one) {
        if (a.id >= b.id) continue;
        expect(asOne(a, b), `${a.id} and ${b.id}`).toBe(true);
        const apart = Math.hypot(...LAID[a.id].map((v, k) => v - LAID[b.id][k]));
        expect(apart, `${a.id} and ${b.id}`).toBeGreaterThan(REACH[a.id] + REACH[b.id] + 60);
        for (const t of [0, 300, 1_800_000_123, 1_800_000_123 + a.year / 3]) {
          const p = ringAt(a.id, t);
          const q = ringAt(b.id, t);
          expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${a.id} and ${b.id} at ${t}`).toBeCloseTo(apart, 6);
        }
      }
    }
  });

  it('keeps the stations’ ring between the home sun’s heat and the belt, a parked ship and all', () => {
    for (const id of ['home', 'experience', 'projects', 'resume', 'contact', 'terminal']) {
      const { ring } = systemOf(id);
      // (a ship parked on the sun's side of a station is its park nearer the sun than the station)
      // (the ring is round Earth now: clear of all Earth reaches, and the Sun's heat is an orbit off)
      expect(ring.r - REACH[id] - PARK_GAP.near - SHIP.radius, id).toBeGreaterThan(REACH.travel);
      expect(Math.hypot(...SUN.at) - ring.r - REACH[id], id).toBeGreaterThan(hotEdge(SUN.r));
      expect(ring.r + REACH[id] + PARK_GAP.near, id).toBeLessThan(HOME_BAND.inner);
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
      expect(Math.hypot(...n.at.map((v, k) => v - laid(n.place)[k])), n.id).toBeLessThan(keep(n.place));
    }
  });

  it('lays each world that was held so its ring fits, the thing in its way clear by a keep', () => {
    const ringOf = (id) => systemOf(id).ring;
    const gas = (id) => WONDERS.find((w) => w.id === id);
    // Cybertron's ring round Ember keeps a keep inside its sector's face (Hero Reach moved 2,500 from it)
    const tf = ringOf('transformers');
    expect(tf.centre[0] - tf.r - keep('transformers')).toBeGreaterThan(Math.floor((tf.centre[0] + SECTOR / 2) / SECTOR) * SECTOR - SECTOR / 2);
    // the Old Roads' rings are clear of the Veil's gas, and Music's of the Cradle's
    expect(offRing(ringOf('middleearth'), gas('veil').at) - gas('veil').cloud).toBeGreaterThan(keep('middleearth'));
    expect(offRing(ringOf('potter'), gas('veil').at) - gas('veil').cloud).toBeGreaterThan(keep('potter'));
    expect(offRing(ringOf('music'), gas('cradle').at) - gas('cradle').cloud).toBeGreaterThan(keep('music'));
    // Games goes round the Twins across a face, into the sector the Twins themselves are in, the Arcade's own
    expect(cellsOf({ id: 'gaming', ring: ringOf('gaming') }).length).toBeGreaterThan(1);
    // the portal goes round with Rick and Morty's world
    expect(RIDES_WITH.rmportal).toBe('rickmorty');
    // the Curve's worlds go round the Curve's Sun over the Citadel: each its own ring round the pocket's middle
    for (const id of BODIES.filter((b) => SECTOR_OF[b] === 'rickmorty')) {
      expect(ringOf(id).centre[0], id).toBe(SECTORS.rickmorty.origin[0]);
      expect(ringOf(id).centre[2], id).toBe(SECTORS.rickmorty.origin[2]);
    }
    // Aurelia and Glacia, both the home sun's, are wide of each other's rings
    expect(Math.abs(ringOf('glacia').r - ringOf('aurelia').r)).toBeGreaterThan(4000);
  });
});
