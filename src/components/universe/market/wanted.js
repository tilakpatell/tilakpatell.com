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
// nearestWants(from, { reach, areaAt }) → { [good]: { id, name, sector, d } }: for every good an
//   area wants, the nearest sector, from { sector, pocket }, whose area wants it (d: sectors apart,
//   Chebyshev), in one look out; none from inside a pocket universe (its space isn't the
//   Expanse's), none past the reach. areaAt(sector) → { id, name }: areas.js's areaOf by default
// nearestWant(good, from, opts) → one good's, or null
// wantsNear(from) → nearestWants(from), worked out once a sector and kept (the last KEEP);
//   keptWants(from) → the kept one or null, never working it out; wantsKey(from) → its key or null
// paysMore(good, station) → how much more a known station pays for it at base, its kind's need times
//   its area's want (prices.js's typeK × areaK, no drift), or 1: a station that makes it or whose area
//   it comes from pays less, so never more
// bestKnown(good, stations, from) → { station, mul, d } | null: of the stations you know (market.known(),
//   and the hand-made markets), the nearest that pays more for it, sectors apart from `from` (Chebyshev;
//   Infinity in another pocket or with no `from`, so those come last); a tie by the better price, then
//   by id, so the pick is the same every time. The wanted line's way there: Fly there to it, or, with
//   none, “not charted yet”. { liveOf }: liveOf(station) → { mul, until } | null, a station's live
//   shortage on the good (trade.js's shortAt), which it pays on top: a station short now counts, and
//   its pick carries it (`short`); one that's run out counts as it did

import { AREAS, areaOf, distanceOf } from './areas';
import { GOODS } from './goods';
import { PRICE } from './prices';
import { STATION_TYPES } from './stations';

export const WANTED = Object.freeze({ reach: 12 });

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

// (each good some area wants, and the areas that want it)
const WANTERS = (() => {
  const by = {};
  for (const [id, a] of Object.entries(AREAS)) for (const g of a.wants) if (Object.hasOwn(GOODS, g)) (by[g] ??= new Set()).add(id);
  return by;
})();

export function nearestWants(from, { reach = WANTED.reach, areaAt = areaOf } = {}) {
  const out = {};
  const at = from?.sector;
  if (from?.pocket || !Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite)) return out;
  const [x0, y0, z0] = at.map((v) => Math.round(v));
  let left = Object.keys(WANTERS).length;
  const look = (sx, sz, d) => {
    const sector = [sx, y0, sz];
    const a = areaAt(sector);
    if (!a || !AREAS[a.id]) return;
    for (const g of AREAS[a.id].wants) {
      if (out[g] || !WANTERS[g]) continue;
      out[g] = { id: a.id, name: a.name ?? AREAS[a.id].name, sector, d };
      left--;
    }
  };
  // (ring by ring, Chebyshev, so the first found is the nearest; on a ring, a fixed order)
  look(x0, z0, 0);
  for (let d = 1; d <= reach && left > 0; d++)
    for (let i = -d; i <= d && left > 0; i++) {
      look(x0 + i, z0 - d, d);
      look(x0 + i, z0 + d, d);
      if (i > -d && i < d) look(x0 - d, z0 + i, d), look(x0 + d, z0 + i, d);
    }
  return out;
}

export const nearestWant = (good, from, opts) => nearestWants(from, opts)[good] ?? null;

// (worked out once a sector, the last few kept: never in a frame, the menu's hook asks for it at idle)
const KEEP = 16;
const kept = new Map();
export const wantsKey = (from) => (from && !from.pocket && Array.isArray(from.sector) && from.sector.length >= 3 && from.sector.every(Number.isFinite) ? from.sector.map((v) => Math.round(v)).join(',') : null);
export const keptWants = (from) => kept.get(wantsKey(from)) ?? null;
export function wantsNear(from) {
  const key = wantsKey(from);
  if (!key) return null;
  if (!kept.has(key)) {
    kept.set(key, nearestWants(from));
    if (kept.size > KEEP) kept.delete(kept.keys().next().value);
  }
  return kept.get(key);
}

export function paysMore(good, station) {
  const st = STATION_TYPES[station?.type];
  const a = AREAS[station?.area?.id];
  if (!Object.hasOwn(GOODS, good) || !st || !a) return 1;
  const typeK = st.needs.includes(good) ? PRICE.need : st.makes.includes(good) ? PRICE.make : 1;
  const areaK = a.specialties.includes(good) ? PRICE.home : a.wants.includes(good) ? PRICE.want : 1;
  return typeK * areaK;
}

const apart = (station, from) => {
  if (!Array.isArray(from?.sector) || !Array.isArray(station?.sector) || (station.pocket ?? null) !== (from.pocket ?? null)) return Infinity;
  return distanceOf([0, 1, 2].map((i) => (station.sector[i] ?? 0) - (from.sector[i] ?? 0)));
};

export function bestKnown(good, stations = [], from = null, { liveOf = null } = {}) {
  let best = null;
  const seen = new Set();
  for (const station of stations) {
    if (!station?.stationId || seen.has(station.stationId)) continue;
    seen.add(station.stationId);
    const short = liveOf?.(station) ?? null;
    const mul = paysMore(good, station) * (short?.mul > 1 ? short.mul : 1);
    if (!(mul > 1)) continue;
    const d = apart(station, from);
    if (!best || d < best.d || (d === best.d && (mul > best.mul || (mul === best.mul && station.stationId < best.station.stationId)))) best = { station, mul, d, ...(short?.mul > 1 ? { short } : {}) };
  }
  return best;
}
