// The cockpit view, moved out of scene.js as it was: the intro's cockpits,
// built on demand; the eye sits a little ahead of the ship's middle and
// above it (map units); the lens is the intro's, framed for a wide
// horizontal view, kept within sane vertical limits.
//
// CABS: { [ship]: () => import(its cockpit) }; SEAT_KEY, remembered; EYE; CAB_HFOV; CAB_VFOV
//
// cabCrew(kind, { playing, gunnerKind, gunnerWho }) → { driver, mate } or
//   null: who is in the cockpit you fly (the cruiser’s, for now: cockpit/
//   vehicles/cruiserMate.js seats them), by ride/pairs.js’s crewOf. At the
//   wheel, whoever you played on foot when you boarded (footScene.js’s swap:
//   Rick, or Morty); beside you whoever the gunner aboard played
//   (`gunnerWho`, as the crew link says it), or, where it says no one, a
//   second Rick when the gunner flies a cruiser of their own (`gunnerKind`,
//   their ship’s kind), else the other of the two. null for a cockpit that
//   seats the same crew whoever you are.
// crewKey(kind, crew) → the cockpit’s key: a new one, a new cockpit

import { crewOf } from './ride/pairs';

export const CABS = {
  falcon: () => import('../cockpit/vehicles/falcon'),
  xwing: () => import('../cockpit/vehicles/xwing'),
  cruiser: () => import('../cockpit/vehicles/cruiser'),
  rv: () => import('../cockpit/vehicles/rv'),
};
export const SEAT_KEY = 'tp:universe-seat'; // 'chase' or 'cockpit', remembered
export const EYE = { ahead: 0.035, up: 0.045 };
export const CAB_HFOV = 88;
export const CAB_VFOV = [52, 94];

export const cabCrew = (kind, { playing = null, gunnerKind = null, gunnerWho = null } = {}) => crewOf(kind, { pilot: playing, gunner: gunnerWho, gunnerKind });

export const crewKey = (kind, crew) => (crew ? `${kind}:${crew.driver}:${crew.mate ?? 'none'}` : String(kind));
