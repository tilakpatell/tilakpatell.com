// A tier is an item the one wallet owns (economy.js), kept per crew, so
// buying one and paying for it are one change. Mk I is every ship's; Mk II
// to Mk V are bought in order, each needing the one before it, and Mk IV
// and Mk V the system's rare too (the market's goods: the wallet asks its
// cargo for them). Mk III to Mk V take some of their price in the system's
// parts, made at a station's works (market/works.js) from alloys, fuel cells
// and components: each part counts at its base against the tier's credits,
// so a tier's whole price, credits and parts, is still TIER_PRICE (the
// pacing test's, ships/pacing.js). A tier is never sold back. Pure (no
// React, DOM or three.js).
//
// TIER_PRICE (by tier: credits and parts together), RARE_OF (system → rare
// good id), PART_OF (system → its part's good id), PARTS (tier → parts it
// takes), MK (labels)
// tierKey(crew, system, n) → 'tier:<crew>:<system>:<n>'
// tierItem(crew, system, n) → the wallet's item for that tier, or null
// tierOf(owns, crew, system) → 1…5: the unbroken run from Mk II (owns is
//   economy.owns)
// tiersOf(owns, crew) → { [system]: tier }
// coreOf(economy, crew, build) → coreStats at the tiers the wallet owns for the
//   crew (Mk I everywhere with no wallet yet), for the shipyard's fit checks

import { MAX_TIER, SYSTEMS, SYSTEM_LABEL, coreStats } from './profiles';
import { GOODS } from '../market/goods';

// (the spec's 2,000, 6,000 and 15,000 for Mk III to V, moved by its pacing test,
// ships/pacing.test.js: every system to Mk III took 2.4 hours, the first Mk V under 4)
export const TIER_PRICE = Object.freeze([0, 0, 600, 1600, 8000, 25000]);
export const MK = Object.freeze(['', 'Mk I', 'Mk II', 'Mk III', 'Mk IV', 'Mk V']);
// (Mk IV takes two of the rare, found 10 or more sectors out; Mk V four of its pure grade, 25 or more)
export const RARE_OF = Object.freeze({
  engines: 'exotic',
  pulse: 'exotic',
  hyperdrive: 'voidcrystal',
  shields: 'relics',
  reactor: 'relics',
  scanner: 'silk',
  hold: 'silk',
});
const RARES = { 4: [2, ''], 5: [4, '-pure'] };
// (each system's part: the hull and shields plated, the drives coiled, the guns and the scanner wired)
export const PART_OF = Object.freeze({
  engines: 'coils',
  pulse: 'boards',
  hyperdrive: 'coils',
  shields: 'plating',
  scanner: 'boards',
  hold: 'plating',
  reactor: 'coils',
});
export const PARTS = Object.freeze([0, 0, 0, 2, 3, 4]);

export const tierKey = (crew, system, n) => `tier:${crew}:${system}:${n}`;

export function tierItem(crew, system, n) {
  if (!SYSTEMS.includes(system) || !Number.isInteger(n) || n < 2 || n > MAX_TIER) return null;
  const key = tierKey(crew, system, n);
  const needs = {};
  if (n > 2) needs.owns = tierKey(crew, system, n - 1);
  if (RARES[n]) needs.goods = { [RARE_OF[system] + RARES[n][1]]: RARES[n][0] };
  const part = PART_OF[system];
  if (PARTS[n]) needs.goods = { ...needs.goods, [part]: PARTS[n] };
  const price = TIER_PRICE[n] - PARTS[n] * GOODS[part].base;
  return { key, id: key, kind: 'tier', slot: system, name: `${SYSTEM_LABEL[system]} ${MK[n]}`, price, needs, from: null, stock: false };
}

export function tierOf(owns, crew, system) {
  if (typeof owns !== 'function') return 1;
  let n = 1;
  while (n < MAX_TIER && owns(tierKey(crew, system, n + 1))) n++;
  return n;
}

export const tiersOf = (owns, crew) => Object.fromEntries(SYSTEMS.map((s) => [s, tierOf(owns, crew, s)]));

export const coreOf = (economy, crew, build = null) => coreStats(crew, tiersOf(economy ? (key) => economy.owns(key) : null, crew), { build });
