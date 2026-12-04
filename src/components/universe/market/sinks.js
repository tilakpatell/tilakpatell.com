// Two more of the money sinks the spec had left out: insuring the hold at a
// dock, so being shot down pays something back as well as the pod to fly for;
// and a docking fee at the busy hand-made markets (the Core's exchange, the
// smugglers' posts, the Citadel's market), never at a generated station, so
// flying out is the cheaper way to trade. Pure.
//
// INSURE = { fee, cover, min }; holdWorth(lots) → credits (the goods at their
//   base); insureFee(worth) → credits (0 for an empty hold); payout(insured,
//   lost) → credits (cover × the less of the two);
// DOCK = { base, perTier }; dockFee(placeId, tiers) → credits (0 but at a busy market)

import { SYSTEMS } from '../ships/profiles';
import { GOODS } from './goods';
import { PLACE_MARKETS } from './trade';

export const INSURE = Object.freeze({ fee: 0.08, cover: 0.5, min: 5 });
export const DOCK = Object.freeze({ base: 5, perTier: 3 });

export const holdWorth = (lots = []) => (lots ?? []).reduce((n, l) => n + (GOODS[l?.good]?.base ?? 0) * (Number.isFinite(l?.n) ? Math.max(0, l.n) : 0), 0);
export const insureFee = (worth) => (worth > 0 ? Math.max(INSURE.min, Math.round(worth * INSURE.fee)) : 0);
export const payout = (insured, lost) => (insured > 0 && lost > 0 ? Math.round(INSURE.cover * Math.min(insured, lost)) : 0);

export function dockFee(placeId, tiers = {}) {
  if (typeof placeId !== 'string' || !Object.hasOwn(PLACE_MARKETS, placeId)) return 0;
  const mean = SYSTEMS.reduce((n, s) => n + (Number.isFinite(tiers?.[s]) ? Math.min(5, Math.max(1, tiers[s])) : 1), 0) / SYSTEMS.length;
  return Math.round(DOCK.base + DOCK.perTier * mean);
}
