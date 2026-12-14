// The trade log's tips: for each good on a station's board, the best price
// one of the stations you've docked at would pay for it now (store.js's
// known(), their prices worked out live by trade.js's priceAt: the same
// anywhere, the clock's drift and your own trade there in them), and how far
// off it is. A tip is only given where it beats what this station pays, so a
// row with none says this is the best you know. Pure.
//
// TIP_GAIN: how much more a tip must pay than here (a credit or two isn't worth the trip)
// tipsFor({ market, station, goods: [{ id, from }], t }) → { [good]: { stationId,
//   label, sell, d, pocket } | null } (d: sectors apart, Chebyshev; pocket: the
//   station's pocket universe when it's in one other than here's)

import { distanceOf } from './areas';
import { priceAt } from './trade';

export const TIP_GAIN = 1.1;

const apart = (a, b) => distanceOf([0, 1, 2].map((i) => (a?.[i] ?? 0) - (b?.[i] ?? 0)));

export function tipsFor({ market, station, goods = [], t }) {
  const out = {};
  if (!market || !station) return out;
  const others = market.known().filter((s) => s.stationId !== station.stationId);
  const here = { sector: station.sector, pocket: station.pocket ?? null };
  for (const { id, from } of goods) {
    const got = from ?? here;
    const at = priceAt(market, station, id, got, t).sell;
    let best = null;
    for (const s of others) {
      const sell = priceAt(market, s, id, got, t).sell;
      // (another pocket's station named as there; seen from a pocket, the universe's is 'main')
      if (sell >= at * TIP_GAIN && (!best || sell > best.sell)) best = { stationId: s.stationId, label: s.label, seen: Boolean(s.seen), sell, d: apart(s.sector, station.sector), pocket: (s.pocket ?? null) !== (station.pocket ?? null) ? (s.pocket ?? 'main') : null };
    }
    out[id] = best;
  }
  return out;
}
