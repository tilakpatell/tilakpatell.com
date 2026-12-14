// Trading at a docked station: its board (what it sells, what you hold, the
// prices), buying, selling and dumping, against the wallet (economy.js:
// spend to buy, credit to sell) and the crew's hold (store.js). Pure: the
// clock and the station come in.
//
// stationFor(dest) → { stationId, sector, pocket, area, type }: a generated
//   station's trade from its place row (its id seeds its type); HOME the Core's
//   exchange, on the Home station
// boardOf({ market, economy, station, crew, room, t, deals? }) → [{ id, name, have,
//   sell, buy, quote, canSell, canBuy, short, dear }]: short and dear, the badges (shortAt's, dearAt's: a Buy's
//   alone), at the same t as the prices, so a row never says a shock its price has left or misses one it has; what it sells, and whatever's in the hold; quote, the
//   board's own prices for a stall's vendor to work from ({ buy: { buy, sell, base } | null, sell:
//   { sell, buy } }, haggle.js); given deals (good → { kind, level, k } | null), a stall's: sell and
//   buy are its vendor's after the counters so far
// buyGood({ market, economy, station, crew, room, good, n, t, deal? }) → { ok, why, n, paid }
// sellGood({ market, economy, station, crew, room, good, n, t, deal? }) → { ok, why, n, got }
//   deal: a stall's, { kind, level, k }: each unit at its vendor's price after k counters, from the
//   board's for that unit (haggle.js's stallBuy and stallSell), so a deal holds as the prices move
// jettison({ market, crew, room, good, n }) → the units dumped
// KIND_SALE: the families sold all at once (the bulk ones: a rare, a made good and a hauled
//   specialty are sold a good at a time, on purpose)
// kindSale({ market, crew, room, family }) → [{ good, n, kept }]: what selling all of a family
//   would sell, a good at a time in the hold's order, less what a delivery taken on needs (kept)
// sellKind({ market, economy, station, crew, room, family, t }) → { ok, why, n, got, sold: [{ good,
//   n, got }], kept }: kindSale's goods sold by sellGood, one after another, so it pays just what
//   pressing Sell on each unit would (each sale taking a little off the next one there)
// quoteKind({ market, station, crew, room, family, t }) → { n, got, kept }: what sellKind would pay at
//   t, worked out by the same loop over a dry ledger (nothing sold, noted or credited); a press later
//   sells at its own t, the prices' drift and your trade's fading between (a chip says it with ~)
// priceAt(market, station, good, from, t) → { sell, buy }: a station's prices
//   for a good, from where it was got (prices.js's priceOf, with the station's
//   shock or its far fight's shortage, the larger, an event's shock near on what
//   it asks, and your trade there): the
//   same anywhere, so a known station's are worked out live (tips.js); a station only charted (`seen`,
//   store.js's see) at its plain price, no shock, shortage or dearer on it
// shortAt(market, station, good, t) → { mul, until } | null: the far fight's shortage on a good there now
// dearAt(market, station, good, t) → { mul, until } | null: an event's shock near on a good there now, on
//   what the station asks alone (the Market row's “Dearer here”; never a reason to haul there)
// GALAXY_PORT_TYPES, galaxyPort(system) → the trade of a Star Wars galaxy
//   system's port (the galaxy's panel, while you're at one of its places): in
//   the Star Wars pocket, its kind the planet's (Tatooine a frontier post,
//   Coruscant industry, Bespin and Kessel mining…), else seeded; its goods
//   carried out of the pocket worth the haul's most, as the Curve's are
// PLACE_MARKETS, placeMarket(id) → the trade of a hand-made place that keeps a
//   market (the Core's exchange on the Home station, the smugglers' posts at the
//   Maelstrom's gate and the Curve Rift's portal, the Citadel's market in the
//   Curve), or null; its sector is where the place is (ship.js's goalAt)

import { areaOf } from './areas';
import { shortMul, shortOf } from './shortage';
import { GOODS } from './goods';
import { stallBuy, stallSell } from './haggle';
import { priceOf, yoursAt } from './prices';
import { stationTypeOf, tradesOf } from './stations';
import { goalAt } from '../ship';
import { sectorAt } from '../../../lib/space/address.js';

export function stationFor(dest) {
  const sector = Array.isArray(dest?.cube) ? dest.cube : [0, 0, 0];
  const area = areaOf(sector);
  return { stationId: String(dest?.id ?? 'station'), sector, pocket: dest?.pocket ?? null, area, type: stationTypeOf(String(dest?.id ?? ''), area) };
}
export const HOME = Object.freeze({ stationId: 'home', sector: [0, 0, 0], pocket: null, area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 0 }, type: 'industry' });

const where = (station) => ({ sector: station.sector, pocket: station.pocket ?? null });
// (a hail's shock or a far fight's shortage, shortage.js, the larger of the two: never their product; a station
// only charted, `seen`, at its plain price: no shock, shortage or dearer said of one you've not been to)
export const priceAt = (market, station, good, from, t) =>
  priceOf({ stationId: station.stationId, type: station.type, area: station.area, good, from, at: where(station), t, shock: station.seen ? 1 : Math.max(market.shockOf(station.stationId, good, t), shortMul(market.systemOf?.(station.stationId) ?? null, good, t)), dear: station.seen ? 1 : (market.dearOf?.(station.stationId, good, t) ?? 1), yours: market.yours(station.stationId, good, t) });
// a station's shortage on a good now, for the Market tab's row and the Cargo tab's way there: { mul, until } or null
export function shortAt(market, station, good, t) {
  const s = station && !station.seen ? shortOf(market?.systemOf?.(station.stationId) ?? null, t) : null;
  return s && s.goods.includes(good) ? { mul: s.mul, until: s.until } : null;
}
export function dearAt(market, station, good, t) {
  const d = station && !station.seen ? (market?.dearAt?.(station.stationId, good, t) ?? null) : null;
  return d && d.mul > 1 ? d : null;
}

export function boardOf({ market, economy, station, crew, room, t, deals = null }) {
  if (!market || !station) return [];
  const hold = market.hold(crew, room);
  const { sells } = tradesOf(station.type, station.area);
  const held = hold.goods().map((g) => g.id);
  const ids = [...new Set([...sells, ...held])];
  return ids.map((id) => {
    const have = hold.count(id);
    const next = hold.lots.find((l) => l.good === id);
    const p = priceAt(market, station, id, next?.from ?? where(station), t);
    const sold = sells.includes(id);
    // (the board's prices: buying, the station's own here, as buyGood charges, a stall's vendor's or not; selling, the
    // held lot's, as a sale's. A good hauled in from afar sells for more, but is bought at the price it has here)
    const here = next ? priceAt(market, station, id, where(station), t) : p;
    const quote = { buy: sold ? { buy: here.buy, sell: here.sell, base: GOODS[id].base } : null, sell: { sell: p.sell, buy: p.buy } };
    const deal = deals?.(id) ?? null;
    const buy = sold ? (deal ? stallBuy(quote.buy, deal) : here.buy) : null;
    const sell = deal ? stallSell(quote.sell, deal) : p.sell;
    return { id, name: GOODS[id].name, have, sell, buy, quote, canSell: Boolean(economy) && have > 0, canBuy: Boolean(economy) && sold && hold.free > 0 && economy.credits >= buy, short: shortAt(market, station, id, t), dear: sold ? dearAt(market, station, id, t) : null };
  });
}

export function buyGood({ market, economy, station, crew, room, good, n = 1, t, deal = null }) {
  if (!market || !economy || !station) return { ok: false, why: 'shop', n: 0, paid: 0 };
  if (!tradesOf(station.type, station.area).sells.includes(good)) return { ok: false, why: 'unsold', n: 0, paid: 0 };
  const hold = market.hold(crew, room);
  const want = Math.min(Math.floor(n), hold.free);
  if (!(want > 0)) return { ok: false, why: 'room', n: 0, paid: 0 };
  // (unit by unit: each one bought puts the next up)
  let paid = 0;
  let got = 0;
  for (; got < want; got++) {
    const p = priceAt(market, station, good, where(station), t);
    const at = deal ? stallBuy({ buy: p.buy, sell: p.sell, base: GOODS[good].base }, deal) : p.buy;
    if (economy.credits - paid < at) break;
    paid += at;
    market.note(station.stationId, good, -1, t);
  }
  if (!got) return { ok: false, why: 'credits', n: 0, paid: 0 };
  economy.spend(paid);
  hold.add(good, got, where(station));
  return { ok: true, why: null, n: got, paid };
}

// (a sale's pay, unit by unit: each one noted, which puts the next one down; the market given is the store, or
// for a quote a dry ledger over it, dryOf, so a quote is worked out by the very loop a sale is)
function payOf(market, station, good, lots, t, deal = null) {
  let got = 0;
  let count = 0;
  for (const lot of lots)
    for (let i = 0; i < lot.n; i++) {
      const p = priceAt(market, station, good, lot.from, t);
      got += deal ? stallSell(p, deal) : p.sell;
      market.note(station.stationId, good, 1, t);
      count++;
    }
  return { got, count };
}

// (the store's trade, read through, with what a quote sells noted in a ledger of its own, by the store's arithmetic:
// store.js's note; priceAt reads only shockOf and yours)
function dryOf(market) {
  const own = new Map();
  const yours = (stationId, good, t) => {
    const k = `${stationId}|${good}`;
    return own.has(k) ? yoursAt(own.get(k), t) : market.yours(stationId, good, t);
  };
  return {
    shockOf: (stationId, good, t) => market.shockOf(stationId, good, t),
    systemOf: (stationId) => market.systemOf?.(stationId) ?? null,
    yours,
    note(stationId, good, n, t) {
      if (!Number.isFinite(n) || !n) return;
      own.set(`${stationId}|${good}`, { n: yours(stationId, good, t) + n, t });
    },
  };
}

// (what hold.js's remove would take, oldest first, without taking it)
const lotsOf = (lots, good, n) => {
  let want = Math.floor(n);
  const out = [];
  for (const l of lots) {
    if (want <= 0) break;
    if (l.good !== good) continue;
    const k = Math.min(l.n, want);
    out.push({ good, n: k, from: l.from });
    want -= k;
  }
  return out;
};

export function sellGood({ market, economy, station, crew, room, good, n = 1, t, deal = null }) {
  if (!market || !economy || !station) return { ok: false, why: 'shop', n: 0, got: 0 };
  const hold = market.hold(crew, room);
  const lots = hold.remove(good, Math.floor(n));
  if (!lots.length) return { ok: false, why: 'none', n: 0, got: 0 };
  const { got, count } = payOf(market, station, good, lots, t, deal);
  economy.credit(got, good);
  return { ok: true, why: null, n: count, got };
}

export const KIND_SALE = Object.freeze(['raw', 'salvage', 'refined', 'trade']);

export function kindSale({ market, crew, room, family }) {
  if (!market || !KIND_SALE.includes(family)) return [];
  const hold = market.hold(crew, room);
  // (a delivery's goods kept aboard: as many as the jobs taken on want)
  const owed = {};
  for (const j of market.jobs?.() ?? []) if (j?.good) owed[j.good] = (owed[j.good] ?? 0) + (j.n > 0 ? j.n : 0);
  return hold
    .goods()
    .filter((g) => GOODS[g.id]?.family === family)
    .map((g) => {
      const kept = Math.min(g.n, owed[g.id] ?? 0);
      return { good: g.id, n: g.n - kept, kept };
    })
    .filter((g) => g.n > 0 || g.kept > 0);
}

export function sellKind({ market, economy, station, crew, room, family, t }) {
  if (!market || !economy || !station) return { ok: false, why: 'shop', n: 0, got: 0, sold: [], kept: 0 };
  const plan = kindSale({ market, crew, room, family });
  const kept = plan.reduce((k, g) => k + g.kept, 0);
  const sold = [];
  for (const g of plan) {
    if (!(g.n > 0)) continue;
    const r = sellGood({ market, economy, station, crew, room, good: g.good, n: g.n, t });
    if (r.ok) sold.push({ good: g.good, n: r.n, got: r.got });
  }
  const n = sold.reduce((k, g) => k + g.n, 0);
  if (!n) return { ok: false, why: kept ? 'kept' : 'none', n: 0, got: 0, sold, kept };
  return { ok: true, why: null, n, got: sold.reduce((k, g) => k + g.got, 0), sold, kept };
}

// whether a press bought or sold at another price than its button quoted (the Market tab trades at the press's moment, so a
// price that drifted since the render, or your own selling elsewhere, shows here): never for a figure not quoted
export const priceMoved = (quoted, got) => Number.isFinite(quoted) && Number.isFinite(got) && got !== quoted;

export function quoteKind({ market, station, crew, room, family, t }) {
  if (!market || !station) return { n: 0, got: 0, kept: 0 };
  const plan = kindSale({ market, crew, room, family });
  const lots = market.hold(crew, room).lots;
  const dry = dryOf(market);
  let n = 0;
  let got = 0;
  for (const g of plan) {
    if (!(g.n > 0)) continue;
    const r = payOf(dry, station, g.good, lotsOf(lots, g.good, g.n), t);
    n += r.count;
    got += r.got;
  }
  return { n, got, kept: plan.reduce((k, g) => k + g.kept, 0) };
}

export const jettison = ({ market, crew, room, good, n = 1 }) => market?.hold(crew, room).remove(good, Math.floor(n)).reduce((k, l) => k + l.n, 0) ?? 0;

// (the galaxy's systems, systems.js's ids: what kind of port each famous one keeps)
export const GALAXY_PORT_TYPES = Object.freeze({
  tatooine: 'frontier', nevarro: 'frontier', kafrene: 'frontier', ordmantell: 'frontier',
  hoth: 'military', endor: 'military', yavin: 'military', scarif: 'military',
  coruscant: 'industry', geonosis: 'industry', corellia: 'industry', fondor: 'industry', sullust: 'industry', mandalore: 'industry',
  bespin: 'mining', kessel: 'mining', mustafar: 'mining', utapau: 'mining', mygeeto: 'mining',
  naboo: 'farming', kashyyyk: 'farming', dagobah: 'farming', lothal: 'farming', sorgan: 'farming', felucia: 'farming',
  kamino: 'research', jedha: 'research', alderaan: 'research', polismassa: 'research',
});
const GALAXY = Object.freeze({ id: 'starwars', kind: 'pocket', danger: 0.3, richness: 0.3, d: 0 });
export function galaxyPort(system) {
  const id = typeof system === 'string' ? system : system?.id;
  if (typeof id !== 'string' || !id) return null;
  const name = typeof system?.name === 'string' && system.name ? system.name : id;
  const area = { ...GALAXY };
  const typeKey = Object.hasOwn(GALAXY_PORT_TYPES, id) ? id : name.toLowerCase();
  const type = Object.hasOwn(GALAXY_PORT_TYPES, typeKey) ? GALAXY_PORT_TYPES[typeKey] : stationTypeOf(`sw:${id}`, area);
  return { stationId: `sw:${id}`, label: `${name}’s port`, sector: [0, 0, 0], pocket: 'starwars', area, type };
}

// (the layout session's place ids; each market's area one of AREAS')
export const PLACE_MARKETS = Object.freeze({
  home: { area: 'core', type: 'industry', pocket: null, label: 'The Core’s exchange' },
  starwars: { area: 'maelstrom', type: 'frontier', pocket: null, label: 'Smugglers’ post' },
  rmportal: { area: 'rift', type: 'frontier', pocket: null, label: 'Smugglers’ post' },
  citadel: { area: 'curve', type: 'research', pocket: 'curve', label: 'The Citadel’s market' },
});
export function placeMarket(id) {
  const m = typeof id === 'string' && Object.hasOwn(PLACE_MARKETS, id) ? PLACE_MARKETS[id] : null;
  if (!m) return null;
  const at = goalAt(id)?.at;
  const sector = id === 'home' || !at ? [0, 0, 0] : sectorAt(at[0], at[1] ?? 0, at[2]);
  return { stationId: id, label: m.label, sector, pocket: m.pocket, area: { ...areaOf(sector), id: m.area, kind: m.area === 'core' ? 'core' : m.pocket ? 'pocket' : 'portal' }, type: m.type };
}
// every hand-made market as a station you know (the Cargo tab's orders and its wanted line's way there)
export const placeMarkets = () => Object.keys(PLACE_MARKETS).map(placeMarket).filter(Boolean);
