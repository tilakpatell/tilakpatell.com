// The hold as the Cargo tab shows it, a row a good: its look (looks.js), the
// story of the oldest of it aboard, what it's worth at base and the best a
// station you've docked at would pay for it now (store.js's known(), priced
// live by trade.js's priceAt), what it can be made into at a station's works
// (works.js) and, for a hull patch, that it's used. Ordered by family, then
// by worth. Pure: the market, the crew and the clock come in.
//
// manifestOf({ market, crew, room, t }) → { used, room, rows: [{ id, name, n,
//   look, story, worth, best: { stationId, label, sell } | null, makes: [name],
//   wanted: wanted.js's wantedOf (the areas and kinds of station that pay more for it),
//   use: 'patch' | 'aid' | null }], families: [{ family, colour, n }] }

import { FAMILIES, GOODS } from './goods';
import { FAMILY_LOOK, lookOf, storyOf } from './looks';
import { priceAt } from './trade';
import { usesOf } from './works';
import { aidOf } from './aids';
import { wantedOf } from './wanted';

const EMPTY = { used: 0, room: 0, rows: [], families: [] };

export function manifestOf({ market, crew, room, t = Date.now(), areaName } = {}) {
  if (!market || !crew) return EMPTY;
  const hold = market.hold(crew, room);
  const known = market.known();
  const rows = hold.goods().map(({ id, name, n }) => {
    const first = hold.lots.find((l) => l.good === id);
    let best = null;
    for (const s of known) {
      const sell = priceAt(market, s, id, first.from, t).sell;
      if (!best || sell > best.sell) best = { stationId: s.stationId, label: s.label, sell, seen: Boolean(s.seen) };
    }
    const makes = [...new Set(usesOf(id).map((r) => GOODS[r.out].name))];
    return { id, name, n, look: lookOf(id), story: storyOf(first, areaName ? { areaName } : undefined), worth: GOODS[id].base * n, best, makes, wanted: wantedOf(id), use: id === 'patches' ? 'patch' : aidOf(id) ? 'aid' : null };
  });
  const order = (r) => FAMILIES.indexOf(GOODS[r.id].family);
  rows.sort((a, b) => order(a) - order(b) || b.worth - a.worth);
  const families = FAMILIES.map((family) => ({ family, colour: FAMILY_LOOK[family].colour, n: rows.reduce((k, r) => k + (GOODS[r.id].family === family ? r.n : 0), 0) })).filter((f) => f.n > 0);
  return { used: hold.used, room: hold.room, rows, families };
}
