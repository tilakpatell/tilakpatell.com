// A capital ship's turns on the map (./ship.js), from the capital helm's
// rules (src/lib/capital/helm.js): a turn of a few degrees a second, built up
// over seconds and wound down the same way, for a hull of its true length and
// mass. Only the yaw and the pitch: the map's speed stays ship.js's (the
// drive, the pulse, the approaches; a speed in metres a second has no map
// unit to go into), and the roll keeps ship.js's levelling. One inertia: a
// capital's yaw and pitch are stepped here, not eased in ship.js as well.
//
//   CAPITAL_HELM.scale: 'true' (the hull's true turn, helmFor at its length) or 'map' (the map's
//     own rate for it, built up over the true time): the owner's choice, in one place
//   capitalHelm(kind, { scale, mapTurn, flown = false }) → the helm (helmFor's, its turnMax the true one or
//     `mapTurn`, and `agility` the crew's tier 1 for the hull), or null for a hull that isn't a
//     capital (data/hulls.js's massOf); `flown`: the hull the player flies, helm.js's flown helm
//   stepTurns(state, input, helm, dt, { engines, agility }) → { yawRate, pitchRate }: each toward
//     input.yaw or input.pitch (−1 … 1) × turnMax × agility, at turnAccel × agility at most
//     (`agility`, the crew's tiers as a share of tier 1's; `engines`, what is left of them); given
//     `motion` (the one ship's, ./flownHelm.js, for a hull that holds it), its rates as they are:
//     that ship has already been stepped on its own helm, and a second inertia here would be two

import { helmFor, stepHelm } from '../../../lib/capital/helm';
import { HULLS, massOf } from '../../../data/hulls';
import { coreStats } from './profiles';

export const CAPITAL_HELM = Object.freeze({ scale: 'true' });

export function capitalHelm(kind, { scale = CAPITAL_HELM.scale, mapTurn = null, flown = false } = {}) {
  const h = HULLS[kind];
  if (!h || massOf(kind) !== 'capital') return null;
  // (`agility`: the crew's tier-1 agility for this hull, what a tier's share is reckoned against)
  const helm = { ...helmFor({ length: h.metres, flown }), agility: coreStats(kind).agility };
  if (scale !== 'map' || !(mapTurn > 0)) return Object.freeze({ ...helm, scale: 'true' });
  return Object.freeze({ ...helm, turnMax: mapTurn, turnAccel: mapTurn / helm.timeToTurn, scale: 'map' });
}

export function stepTurns(state, input, helm, dt, { engines = 1, agility = 1, motion = null } = {}) {
  if (motion) return { yawRate: motion.yawRate ?? 0, pitchRate: motion.pitchRate ?? 0 };
  const k = Math.max(0, Number(agility) || 0);
  const at = { ...helm, turnMax: helm.turnMax * k, turnAccel: helm.turnAccel * k };
  const next = stepHelm({ yawRate: state?.yawRate ?? 0, pitchRate: state?.pitchRate ?? 0, speed: 0 }, { yaw: input?.yaw ?? 0, pitch: input?.pitch ?? 0, throttle: 0 }, at, dt, { engines });
  return { yawRate: next.yawRate, pitchRate: next.pitchRate };
}
