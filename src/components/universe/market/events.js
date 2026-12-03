// What the universe's events give the market (events/playSignals.js plays
// them): a treasure signal's cache, opened, puts goods in the hold, now and
// then the area's rare (raresAt: from RARE_FROM sectors out, its pure grade
// from PURE_FROM), so a cache is one of the ways to Mk IV and Mk V; and a
// trader's hail makes the station it points you to pay well for one good
// for a while (store.js's shock, the visit's): one you're carrying, the most
// of, else one the station needs (or its area wants, or fuel cells, which every
// frontier post takes). Pure: the clock, the hold and the station
// come in.
//
// CACHE = { rare } (the chance a cache holds a unit of the area's rare);
// cacheYield({ id, area, d }) → [{ good, n }];
// DEAL = { mul, minutes }; dealAt({ market, crew, room, station, t }) →
//   { good, mul, until } | null (and the shock put on the station)

import { hash64 } from '../../expanse/shared/gen'; // (the Expanse's hash, by its face)
import { AREAS, raresAt } from './areas';
import { GOODS } from './goods';
import { STATION_TYPES } from './stations';

export const CACHE = Object.freeze({ rare: 0.5 });
export const DEAL = Object.freeze({ mul: 1.4, minutes: 10 });

const roll = (...k) => Number(hash64('event', ...k) % 1000003n) / 1000003;

export function cacheYield({ id, area = null, d = 0 }) {
  const key = String(id ?? 'cache');
  const out = [{ good: 'components', n: 1 + Math.floor(roll(key, 'c') * 2) }];
  if (roll(key, 'd') < 0.6) out.push({ good: 'datacores', n: 1 });
  const rares = raresAt(area, d);
  if (rares.length && roll(key, 'r') < CACHE.rare) out.push({ good: rares[Math.floor(roll(key, 'which') * rares.length)], n: 1 });
  return out.filter((g) => Object.hasOwn(GOODS, g.good));
}

export function dealAt({ market, crew, room, station, t }) {
  if (!market || !station?.stationId) return null;
  const held = crew ? market.hold(crew, room).goods().filter((g) => !GOODS[g.id]?.rare) : [];
  const wanted = [...(STATION_TYPES[station.type]?.needs ?? []), ...(AREAS[station.area?.id]?.wants ?? [])];
  const needs = [...new Set(wanted.length ? wanted : ['fuelcells'])].filter((g) => Object.hasOwn(GOODS, g));
  const good = held.length ? [...held].sort((a, b) => b.n - a.n)[0].id : needs.length ? needs[Math.floor(roll(station.stationId, Math.floor(t / 3600000)) * needs.length)] : null;
  if (!good) return null;
  const until = t + DEAL.minutes * 60 * 1000;
  market.shock(station.stationId, good, DEAL.mul, until);
  return { good, mul: DEAL.mul, until };
}
