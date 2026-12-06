// Where a good is wanted: what the rules already pay more for it, said where
// the hold is, not only once docked. An area that wants a good pays
// PRICE.want for it at every station there (areas.js's wants: the Dyson
// forge iron and titanium, the Nebula reef components…), and a kind of
// station that needs it PRICE.need (stations.js's needs). A station's kind is
// seeded from its own place, so it can't be known from afar; an area is
// known for every sector (areaOf), so the nearest that wants a good is found
// by looking out from the ship ring by ring, on its level (the Expanse's
// regions are the same at every height: lib/space/regions.js). Nothing is
// stored, and no price moves: it only says what prices.js pays. Pure.
//
// WANTED: { reach } (sectors out the nearest is looked for)
// wantedOf(good) → { areas: [{ id, name, mul }], types: [{ type, name, mul }] }
// nearestWant(good, from, { reach, areaAt }) → { id, name, sector, d } | null: the nearest
//   sector, from { sector, pocket }, whose area wants the good (d: sectors apart, Chebyshev);
//   none from inside a pocket universe (its space isn't the Expanse's), none past the reach.
//   areaAt(sector) → { id, name }: areas.js's areaOf by default (the regions in it)

import { AREAS, areaOf } from './areas';
import { GOODS } from './goods';
import { PRICE } from './prices';
import { STATION_TYPES } from './stations';

export const WANTED = Object.freeze({ reach: 30 });

export function wantedOf(good) {
  if (!Object.hasOwn(GOODS, good)) return { areas: [], types: [] };
  const areas = Object.entries(AREAS)
    .filter(([, a]) => a.wants.includes(good))
    .map(([id, a]) => ({ id, name: a.name, mul: PRICE.want }));
  const types = Object.entries(STATION_TYPES)
    .filter(([, t]) => t.needs.includes(good))
    .map(([type, t]) => ({ type, name: t.name, mul: PRICE.need }));
  return { areas, types };
}

export function nearestWant(good, from, { reach = WANTED.reach, areaAt = areaOf } = {}) {
  const ids = new Set(wantedOf(good).areas.map((a) => a.id));
  const at = from?.sector;
  if (!ids.size || from?.pocket || !Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite)) return null;
  const [x0, y0, z0] = at.map((v) => Math.round(v));
  const look = (sx, sz, d) => {
    const sector = [sx, y0, sz];
    const a = areaAt(sector);
    return a && ids.has(a.id) ? { id: a.id, name: a.name ?? AREAS[a.id].name, sector, d } : null;
  };
  // (ring by ring, Chebyshev, so the first found is the nearest; on a ring, the first met in a fixed order)
  for (let d = 0; d <= reach; d++) {
    if (d === 0) {
      const here = look(x0, z0, 0);
      if (here) return here;
      continue;
    }
    for (let i = -d; i <= d; i++) {
      const hit = look(x0 + i, z0 - d, d) ?? look(x0 + i, z0 + d, d) ?? (i > -d && i < d ? (look(x0 - d, z0 + i, d) ?? look(x0 + d, z0 + i, d)) : null);
      if (hit) return hit;
    }
  }
  return null;
}
