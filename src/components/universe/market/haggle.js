// Haggling at a stall (docks lane 4c): a vendor face to face asks over the
// board's price for a good and bids under it, and each counter of yours takes
// them a step toward you, both ways at once. Buying, toward a floor never under
// the good's base price (or the board's, where that's lower) nor two thirds of
// the way across the board's spread; selling, toward a top a third of the way
// across: so whatever a stall pays for a unit is never more than any stall or
// the board would sell it for, and a unit bought and sold back at the one
// station never pays (the gap, a third of the spread, is wider than the move
// one unit's own trade puts on the price, prices.js's step). How far they'll go
// is their kind's (VENDORS: a stall-keeper haggles; a clerk of the law asks the
// board's price and moves for no one; a Toydarian junk dealer, money first,
// asks the most; Pawn Shop Planet's clerk, the research's scene, comes down a
// counter at a time) and your standing with the ordinary ships (standing.js's
// civil: a hero gets more off, the feared nothing). Three counters at most; the
// third may see them walk away, back to their ask (the research's walk-away),
// seeded by the station, the good and the hour, so asking again gives the same
// answer. The arithmetic is proved in proofs/Proofs/Haggle.lean, in whole
// credits as ℕ is. Pure.
//
//   STEP = [0, 5, 8, 10]                   tenths of the cut the kth counter has come to (k 0: the ask)
//   MAX_COUNTERS = 3
//   VENDORS: { [kind]: { mark, give, temper } }  mark: thousandths over the board's ask and under its
//     bid; give: thousandths of the price at most off at a standing of 9 (a hero's 6); temper: the
//     hundredths of a chance the third counter sees them walk away
//   levelOf(civil) → 0…9                   clamp(trunc(civil) + 3, 0, 9): the feared (−3) 0, a hero (3) 6
//   vendorOf({ family, type }) → a kind of VENDORS
//   vendorAt(station, civil) → { kind, family, level, feared }: a stall's vendor as you walk up
//   askOf(p, m), floorOf(s, p, base), bidOf(s, m), topOf(s, p): a stall's prices from the board's bid
//     s and ask p
//   takenOf(cut, k) → the kth counter's share of a cut: ⌊cut · STEP[k] / 10⌋, at least k while it lasts
//   cutOf(a, f, give, level), buyAt(a, f, give, level, k), upOf(b, t, give, level),
//     sellAt(b, t, give, level, k): the deal after k counters
//   stallBuy({ buy, sell, base }, deal), stallSell({ sell, buy }, deal) → a unit's price at a stall,
//     deal { kind, level, k }: the board's prices in
//   walksAway({ station, good, hour, kind }) → whether the third counter ends it
//   counter({ quote, deal, station, good, hour }) → the deal after one more counter, { ...deal, k,
//     gone, moved, last }, quote a board row's (trade.js's boardOf: { buy: { buy, sell, base } | null,
//     sell: { sell, buy } }):
//     gone, they walked (k back to 0, haggling over for the hour); moved,
//     either price came your way; last, nothing more to be had

import { hash64 } from '../../expanse/shared/gen';

export const STEP = Object.freeze([0, 5, 8, 10]);
export const MAX_COUNTERS = 3;

export const VENDORS = Object.freeze({
  stall: Object.freeze({ mark: 50, give: 150, temper: 30 }), // (a stall-keeper: haggles)
  clerk: Object.freeze({ mark: 0, give: 0, temper: 0 }), // (a Federation or Imperial clerk: the board's price, for everyone)
  junk: Object.freeze({ mark: 80, give: 110, temper: 55 }), // (a Toydarian junk dealer: money first, asks the most, gives the least)
  pawn: Object.freeze({ mark: 70, give: 160, temper: 45 }), // (Pawn Shop Planet's clerk: 70 came to 60 there, a counter at a time)
});

const whole = (n) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
const less = (a, b) => Math.max(0, whole(a) - whole(b)); // (ℕ's truncated subtraction)

export const levelOf = (civil) => Math.max(0, Math.min(9, Math.trunc(Number.isFinite(civil) ? civil : 0) + 3));

// a station's vendors: the law's posts keep clerks; the edge's markets, their family's dealers
const EDGE = new Set(['frontier', 'haven', 'grave']);
export function vendorOf({ family = 'own', type = '' } = {}) {
  if (type === 'military') return 'clerk';
  if (EDGE.has(type) && family === 'sw') return 'junk';
  if (EDGE.has(type) && family === 'rm') return 'pawn';
  return 'stall';
}

// (a stall's vendor as you walk up to it: their kind by the station, your standing with its ordinary ships)
export function vendorAt({ family = 'own', type = '' } = {}, civil = 0) {
  const level = levelOf(civil);
  return { kind: vendorOf({ family, type }), family, level, feared: level === 0 };
}

export const askOf = (p, m) => whole(p) + Math.floor((whole(p) * whole(m)) / 1000);
export const floorOf = (s, p, base) => Math.min(whole(p), Math.max(whole(base), whole(s) + Math.floor((2 * less(p, s) + 2) / 3)));
export const bidOf = (s, m) => less(s, Math.floor((whole(s) * whole(m)) / 1000));
export const topOf = (s, p) => whole(s) + Math.floor(less(p, s) / 3);

// (the kth counter's share of a cut: its tenths, and at least a credit a counter while the cut lasts, so a
// counter moves the price wherever there's room; the third the whole cut)
export const takenOf = (c, k) => {
  const n = Math.max(0, Math.min(MAX_COUNTERS, whole(k)));
  return Math.min(whole(c), Math.max(Math.floor((whole(c) * STEP[n]) / 10), n));
};
export const cutOf = (a, f, give, level) => Math.min(less(a, f), Math.floor((whole(a) * whole(give) * whole(level)) / 9000));
export const buyAt = (a, f, give, level, k) => less(a, takenOf(cutOf(a, f, give, level), k));
export const upOf = (b, t, give, level) => Math.min(less(t, b), Math.floor((whole(b) * whole(give) * whole(level)) / 9000));
export const sellAt = (b, t, give, level, k) => whole(b) + takenOf(upOf(b, t, give, level), k);

const vendor = (kind) => VENDORS[kind] ?? VENDORS.stall;
export function stallBuy({ buy, sell, base = 0 }, { kind = 'stall', level = 0, k = 0 } = {}) {
  const v = vendor(kind);
  return buyAt(askOf(buy, v.mark), floorOf(sell, buy, base), v.give, level, k);
}
export function stallSell({ sell, buy }, { kind = 'stall', level = 0, k = 0 } = {}) {
  const v = vendor(kind);
  return sellAt(bidOf(sell, v.mark), topOf(sell, buy), v.give, level, k);
}

export function walksAway({ station = '', good = '', hour = 0, kind = 'stall' } = {}) {
  return Number(hash64('haggle', `${station}|${good}|${whole(hour)}`) % 100n) < vendor(kind).temper;
}

export function counter({ quote, deal, station = '', good = '', hour = 0 }) {
  const k = Math.max(0, Math.min(MAX_COUNTERS, whole(deal?.k)));
  const was = { ...deal, k, gone: Boolean(deal?.gone) };
  if (was.gone || k >= MAX_COUNTERS) return { ...was, moved: false, last: true };
  const next = k + 1;
  if (next === MAX_COUNTERS && walksAway({ station, good, hour, kind: was.kind })) return { ...was, k: 0, gone: true, moved: false, last: true };
  // (both of the row's prices at n counters: what it costs, if it's sold here, and what they'd pay)
  const at = (n) => {
    const d = { ...was, k: n };
    return [quote.buy ? stallBuy(quote.buy, d) : null, stallSell(quote.sell, d)];
  };
  const [b0, s0] = at(k);
  const [b1, s1] = at(next);
  const [b3, s3] = at(MAX_COUNTERS);
  return { ...was, k: next, moved: b1 !== b0 || s1 !== s0, last: next >= MAX_COUNTERS || (b3 === b1 && s3 === s1) };
}
