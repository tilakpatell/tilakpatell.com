// A station short of war goods while its own system's fight is on: the far
// fights (events/fightsOut.js) burn on the shared clock, the same for every
// pilot, so a shortage is worked out, never stored, as the drift is. Not every
// fight starves its station: three cycles in four do, hashed by the system and
// the cycle, so a station of a system that fights is short about a fifth of the
// time (measured over a day of the clock across the stations within 12 rings of
// the Core: 19.9 % on the mean, 21.7 % at the most; held in shortage.test.js),
// and one whose system never fights, never. Its war goods, the things a fight
// eats, sell and buy at SHORTAGE.mul there; where a hail's shock (events.js's
// dealAt) is on the same good, the larger of the two holds, not the product
// (trade.js's priceAt). Pure.
//
// SHORTAGE: { mul, share, goods }
// shortOf(system, t) → { mul, until, goods } | null: the system's shortage at t, the market's clock (ms,
//   as Date.now(); the far fights' shared clock is its seconds, gen/orbits.js's spaceTime), until in ms
//   too (system: its sector's system, a row with an id, a seed or not, and a hazard)
// systemIdOf(stationId) → { key, i } | null: a generated station's sector key and its system's index
//   (expanse/gen/stations.js's ids, w<STATION_BASE + i>), so the scene can say which system it is
// shortMul(system, good, t) → the shortage's multiplier on a good there now, or 1
// minutesLeft(until, t) → whole minutes a shortage has left, at least one while it's on
// stationSystems(expanse) → (stationId) → a generated station's system while its sector's loaded, else
//   null (expanse: the scene's, its loaded() ids and sectors(); the map of them made again only when the
//   loaded sectors change): what the scene hands market.setSystems
// SHORT_NEAR (how near the system must be for its shortage to be news, or an event to shock its station)
// nearStation(near) → { id, label } | null: the nearest system's station, within SHORT_NEAR (near: as below)
// shortNews(near, t) → { key, label, mul, until } | null: the nearest system's station short now, said
//   once a fight (key: the station and the fight's end); near: expanse.nearestSystem's { system, sector,
//   dist }; its stations worked out once a sector

import { STATION_BASE, hash64, spaceTime, stationsOf } from '../../expanse/shared/gen';
import { parseSpaceId } from '../../../lib/space/address';
import { fightCycle } from '../events/fightsOut';

export const SHORTAGE = Object.freeze({
  mul: 1.2, // (the most the pacing test's three-times rule takes at the duty this file's test holds, SHORT_DUTY: the RV's Mk III trade is already 2.84 times its fighting, ships/pacing.js's shortageGain)
  share: 0.75,
  goods: Object.freeze(['munitions', 'medicine', 'fuelcells', 'patches', 'cells', 'ammo']),
});

const unit = (...parts) => Number(hash64('short', ...parts.map(String)) % 10000n) / 10000;

export function shortOf(system, t) {
  if (!system || !Number.isFinite(t)) return null;
  const c = fightCycle(system, spaceTime(t));
  if (!c || unit(system.id, c.cycle) >= SHORTAGE.share) return null;
  // (until: the first whole ms it's over, so a moment before it is short and from it on it isn't)
  return { mul: SHORTAGE.mul, until: Math.ceil(c.until * 1000), goods: SHORTAGE.goods };
}

export function systemIdOf(stationId) {
  const p = parseSpaceId(stationId);
  if (!p || !Number.isFinite(p.wonder) || p.wonder < STATION_BASE) return null;
  return { key: p.key, i: p.wonder - STATION_BASE };
}

export function shortMul(system, good, t) {
  const s = shortOf(system, t);
  return s && s.goods.includes(good) ? s.mul : 1;
}

export const minutesLeft = (until, t) => Math.max(1, Math.ceil((until - t) / 60000));

export function stationSystems(expanse) {
  let seen = null;
  let sectors = null;
  return (stationId) => {
    const at = systemIdOf(stationId);
    if (!at || !expanse) return null;
    const ids = expanse.loaded?.() ?? [];
    const key = ids.join('|');
    if (key !== seen) {
      seen = key;
      sectors = expanse.sectors?.() ?? new Map();
    }
    return sectors.get(at.key)?.systems?.find((s) => s.i === at.i) ?? null;
  };
}

export const SHORT_NEAR = 60000;
const stationsIn = new WeakMap();
export function nearStation(near) {
  if (!near?.system || !near.sector || !(near.dist <= SHORT_NEAR)) return null;
  if (!stationsIn.has(near.sector)) stationsIn.set(near.sector, stationsOf(near.sector) ?? []);
  const st = stationsIn.get(near.sector).find((x) => x.system === near.system.id);
  return st ? { id: st.id, label: st.name } : null;
}
export function shortNews(near, t) {
  const s = near?.system ? shortOf(near.system, t) : null;
  const st = s ? nearStation(near) : null;
  return st ? { key: `${st.id}|${s.until}`, label: st.label, mul: s.mul, until: s.until } : null;
}
