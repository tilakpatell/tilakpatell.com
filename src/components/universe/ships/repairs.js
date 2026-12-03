// Repairs, a sink for the credits a better ship earns: a fight leaves the
// hull worn (each hit on the shields a little, being shot down a lot), and a
// worn hull's shields come back slower till it's repaired at a dock, for
// credits that grow with the ship's tiers (a Mk V's parts cost more to set
// right). Kept per crew beside the hold (market/store.js's wearOf, setWear).
// Pure (no React, DOM or three.js).
//
// WEAR (the numbers); wearAfter(wear, { damage, down }) → wear 0…1;
// regenOf(wear) → the shields' recharge multiplier; repairCost(wear, tiers)
//   → whole credits (0 for a sound hull)

import { SYSTEMS } from './profiles';

export const WEAR = Object.freeze({
  perDamage: 1 / 500, // (a full shield's worth of hits, a fifth of the way)
  perDown: 0.35, // shot down
  slows: 0.6, // a fully worn hull's shields recharge at 40 %
  // a full repair, by the ship's mean tier (Mk I to Mk V): a fight's wear costs from about a seventh of
  // what it pays at Mk I to a fourteenth at Mk V (ships/pacing.js's PLAY.repairs)
  price: Object.freeze([0, 100, 160, 240, 340, 460]),
});

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export const wearAfter = (wear, { damage = 0, down = false } = {}) => clamp01(clamp01(wear) + Math.max(0, Number(damage) || 0) * WEAR.perDamage + (down ? WEAR.perDown : 0));

export const regenOf = (wear) => 1 - WEAR.slows * clamp01(wear);

export function repairCost(wear, tiers = {}) {
  const w = clamp01(wear);
  if (!(w > 0)) return 0;
  const mean = SYSTEMS.reduce((n, s) => n + (Number.isFinite(tiers?.[s]) ? Math.min(5, Math.max(1, tiers[s])) : 1), 0) / SYSTEMS.length;
  const lo = Math.floor(mean);
  const price = WEAR.price[lo] + (WEAR.price[Math.min(5, lo + 1)] - WEAR.price[lo]) * (mean - lo);
  return Math.max(1, Math.round(price * w));
}
