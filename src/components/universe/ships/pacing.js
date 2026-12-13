// A model of a pilot's play, for the pacing test: how many credits a minute
// each kind of play makes at a tier, from the game's own numbers (the tier
// prices, the finds' worth, the kills' pay, the market's haul and spread) and
// a few rates a player is assumed to manage, named here. The spec's targets:
// the first Mk II in about 10 minutes, every system at Mk III in about 2
// hours, the first Mk V in about 5. A change to a price or a pay that moves
// one of them by more than a fifth fails the test (pacing.test.js). Pure.
//
// PLAY: the assumed rates; perMinute(tier, ship) → { combat, explore, trade,
//   mean, mine, mineRich, mineLone, mineLoneRich } (trade the best of a specialty's haul, a made good along the chain
//   and the works' parts; mine and mineRich mining's at fields, mineLone and mineLoneRich at the lattice's lone
//   rocks, kept out of mean: mining(tier, ship, { rich, jump, lone })); worksRun(hold, tier) → credits a minute the works'
//   parts trade makes; combatWithAids(tier, ship) → combat a minute with a
//   fight's aids spent (held under the best of trade and exploring); minutesTo(credits, fromTier, toTier, ship) → minutes;
//   targets(ship) → { mk2, allMk3, firstMk5 } in minutes; ordersGain() → credits a minute a station's
//   orders add over selling the same goods there (their premium, an order every PLAY.ordersEvery minutes,
//   the dearest good a station orders and the most units: an upper bound); shortageGain(tier, ship) →
//   credits a minute a far fight's shortage adds (market/shortage.js): the trade's own takings, every
//   sale of them a war good at a short station, raised by the shortage's multiplier for the share of the
//   time a station whose system fights is short (SHORT_DUTY, the most of any day a station is short, as
//   market/shortage.test.js holds it, over the measured 19.9 % mean and 22.5 % worst day: an upper
//   bound, a pilot camped where a system fights, every sale a war good)

import { EARN } from '../economy';
import { DROP_WORTH } from '../cargo/work';
import { PRICE } from '../market/prices';
import { worthOf } from '../explore/values';
import { coreStats, SYSTEMS } from './profiles';
import { TIER_PRICE } from './tiers';
import { GOODS } from '../market/goods';
import { feeOf, makerOf } from '../market/works';
import { yieldTier } from '../market/yields';
import { LONE_CAP } from '../things/rules';
import { ORDER, ORDERED } from '../market/contracts';
import { STATION_TYPES } from '../market/stations';
import { SHORTAGE } from '../market/shortage';

// (assumed: what a steady player manages in a minute of each kind of play at
// each tier, Mk I to Mk V, and how far out they work)
export const PLAY = Object.freeze({
  kills: [0.8, 1.1, 1.3, 1.5, 1.7], // hunters a minute, a fight in three: a better ship kills quicker
  killPay: (EARN.killHunter.credits + EARN.killPirate.credits) / 2,
  // what a kill sheds and is gathered (cargo/work.js's DROP, at its base: sold where it's dropped, so
  // no haul, and a gather share of it, the rest drifting off in the fight)
  killDrop: DROP_WORTH * 0.7,
  // the share of a fight's pay the hull's repairs take after it (ships/repairs.js): less on a better
  // ship, whose shields (Mk V's twice Mk I's) let less of the fight through to wear the hull
  repairs: [0.15, 0.13, 0.11, 0.09, 0.07],
  danger: [1.25, 1.52, 1.55, 1.9, 2.37], // a fight's pay where a tier's pilot works (economy.js's ×(1 + DANGER_PAY × danger), as the game measures it round each ring; the test holds it to the game's)
  systemsAt: [1.2, 2.4, 3, 3, 3], // systems scanned a minute: the scanner's reach, and the flying between
  planets: 3, // planets a system
  workAt: [2, 4, 8, 14, 24], // sectors from the Core a tier's pilot works
  specialty: 70, // a mid specialty's base
  runMinutes: [6, 6, 8, 10, 12], // a buy, a haul and a sale: longer hauls further out
  chain: 55, // a made good's base (machinery's), bought where it's made and sold where it's needed
  chainMinutes: [4, 4, 5, 5, 6], // the two stations near each other: the same sector, or the next
  // the works' trade (market/works.js): a tier's part, the dearest (drive coils), its inputs bought where
  // they're made, made at a works for the fee and sold where it's needed (stations.js's needs); three
  // stops, and three units of the hold in for every part out
  works: 'coils',
  worksMinutes: [6, 6, 7, 8, 9],
  // a fight's aids (market/aids.js): spent a fighting minute, and the kills they buy (a pilot fights on, not off)
  aidsUsed: 0.15, // (a cell or a pack every six or seven fighting minutes)
  aidsGain: 0.2,
  ordersEvery: 10, // (a station's order, contracts.js's orderAt, taken and delivered every ten minutes: seen from afar)
  // mining (cargo/, market/yields.js): a field's presses, each yieldTier(tier) × 1.5 units on the mean, and
  // the seconds it takes: from the field's edge park to a rock at boost, the presses and the gathering, the
  // jump to the next field (the scan's course; J's is jumpJ, built and off), and a sale's trip there and back
  // a hold's worth (the sale at the goods' base, an upper bound); the ore iron and titanium, titanium three in
  // ten on the mean of every field's grade (mine), six in ten on a rich field (mineRich)
  mining: Object.freeze({ presses: 5, unitsAt1: 1.5, approach: 11, work: 16, jump: 7, jumpJ: 3.5, sale: 24, fine: 0.3, fineRich: 0.6 }),
  // a lone rock of the lattice (the scan lists the nearest, a rich one with its course): LONE_CAP presses
  // (things/rules.js), parked inside E's reach so it's a second to the first press (approach), its pressing
  // the field's a press, and the same jump: a jump's seconds don't fall with how far it goes, measured
  // (the cargo evidence, "The scan finds the lone rocks")
  lone: Object.freeze({ presses: LONE_CAP, approach: 1 }),
});

// a tier's play, or between two (a pilot part way through buying the next)
const at = (row, tier) => {
  const t = Math.min(5, Math.max(1, tier)) - 1;
  const lo = Math.floor(t);
  const hi = Math.min(4, lo + 1);
  return row[lo] + (row[hi] - row[lo]) * (t - lo);
};
const coreAt = (ship, tier) => {
  const lo = coreStats(ship, Object.fromEntries(SYSTEMS.map((s) => [s, Math.floor(tier)])));
  const hi = coreStats(ship, Object.fromEntries(SYSTEMS.map((s) => [s, Math.min(5, Math.floor(tier) + 1)])));
  return { hold: lo.hold + (hi.hold - lo.hold) * (tier - Math.floor(tier)) };
};

export function perMinute(tier, ship = 'neutral') {
  const d = at(PLAY.workAt, tier);
  const combat = at(PLAY.kills, tier) * (PLAY.killPay * at(PLAY.danger, tier) + PLAY.killDrop) * (1 - at(PLAY.repairs, tier));
  const explore = at(PLAY.systemsAt, tier) * (worthOf('system', d) + PLAY.planets * worthOf('planet', d));
  const hold = coreAt(ship, tier).hold;
  const haul = Math.min(PRICE.haulMost, 1 + PRICE.haulPer * Math.min(d, 10));
  // (a hold sold at one station: each unit takes a step off the next, PRICE.step)
  const sold = Math.max(PRICE.floor, 1 - (PRICE.step * hold) / 2);
  const margin = PLAY.specialty * (haul * sold - PRICE.home * PRICE.spread);
  // (or along the chain, a maker to its buyer close by, no haul: the playtest's find; the better of the two)
  const chain = PLAY.chain * (PRICE.need * sold - PRICE.make * PRICE.spread);
  const trade = Math.max(hold * margin / at(PLAY.runMinutes, tier), hold * chain / at(PLAY.chainMinutes, tier), worksRun(hold, tier));
  // (mining kept out of the mean: the spec's targets are the three kinds of play's, as they were)
  return { combat, explore, trade, mean: (combat + explore + trade) / 3, mine: mining(tier, ship), mineRich: mining(tier, ship, { rich: true }), mineLone: mining(tier, ship, { lone: true }), mineLoneRich: mining(tier, ship, { rich: true, lone: true }) };
}

// mining a minute at a tier: a field's ore at the goods' base over the seconds a field takes (PLAY.mining);
// rich: every field a rich one; jump: the seconds the trip to the next field takes (the course's, unless said);
// lone: a lone rock's in place of a field's (PLAY.lone: its presses, its approach, the work by its presses)
export function mining(tier, ship = 'neutral', { rich = false, jump = PLAY.mining.jump, lone = false } = {}) {
  const m = PLAY.mining;
  const presses = lone ? PLAY.lone.presses : m.presses;
  const units = presses * m.unitsAt1 * yieldTier(tier);
  const fine = rich ? m.fineRich : m.fine;
  const worth = units * (GOODS.iron.base * (1 - fine) + GOODS.titanium.base * fine);
  const seconds = (lone ? PLAY.lone.approach : m.approach) + (m.work * presses) / m.presses + jump + (m.sale * units) / coreAt(ship, tier).hold;
  return (worth / seconds) * 60;
}

// combat a minute with a fight's aids: more kills for the aids spent, each at what goes into it and the works' fee
// (a shield cell, the dearer of the two at base with its fee; the pacing's own combat, and so its hours, unchanged)
export function combatWithAids(tier, ship = 'neutral') {
  const r = makerOf('cells');
  const cost = GOODS.cells.base + feeOf(r);
  return perMinute(tier, ship).combat * (1 + PLAY.aidsGain) - PLAY.aidsUsed * cost;
}

// the works' trade a minute: a hold's worth of inputs made into parts and sold, each part's base what went into it
export function worksRun(hold, tier) {
  const r = makerOf(PLAY.works);
  const units = Object.values(r.ins).reduce((a, b) => a + b, 0);
  const parts = Math.floor(hold / units);
  const sold = Math.max(PRICE.floor, 1 - (PRICE.step * parts) / 2);
  const base = GOODS[PLAY.works].base;
  const each = base * (PRICE.need * sold - PRICE.make * PRICE.spread) - feeOf(r);
  return Math.max(0, (parts * each) / at(PLAY.worksMinutes, tier));
}

// minutes to earn a sum, playing at a tier (a fraction: part way to the next)
export const minutesTo = (credits, tier, ship = 'neutral') => credits / perMinute(tier, ship).mean;

// (each stage played half way between the tier it starts at and the one it buys)
export function targets(ship = 'neutral') {
  const n = SYSTEMS.length;
  const mk2 = minutesTo(TIER_PRICE[2], 1, ship);
  const allMk3 = minutesTo(n * TIER_PRICE[2], 1.5, ship) + minutesTo(n * TIER_PRICE[3], 2.5, ship);
  const firstMk5 = allMk3 + minutesTo(TIER_PRICE[4], 3.5, ship) + minutesTo(TIER_PRICE[5], 4.5, ship);
  return { mk2, allMk3, firstMk5 };
}

// the orders' premium a minute over just selling: the dearest good any station orders, at its need price, the most
// units an order asks, the premium's share, one every PLAY.ordersEvery minutes
export function ordersGain() {
  const ordered = [...new Set(Object.values(STATION_TYPES).flatMap((t) => t.needs))].filter((g) => ORDERED.has(GOODS[g]?.family));
  const dearest = Math.max(...ordered.map((g) => GOODS[g].base));
  return ((ORDER.premium - 1) * ORDER.n[1] * dearest * PRICE.need) / PLAY.ordersEvery;
}

// the most of a day a station whose system fights is short (market/shortage.test.js holds every station to it)
export const SHORT_DUTY = 0.25;
export const shortageGain = (tier, ship = 'neutral') => perMinute(tier, ship).trade * (SHORTAGE.mul - 1) * SHORT_DUTY;
