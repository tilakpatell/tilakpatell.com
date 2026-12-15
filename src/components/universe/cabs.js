// The cockpit view, moved out of scene.js as it was: the intro's cockpits,
// built on demand; the eye sits a little ahead of the ship's middle and
// above it (map units); the lens is the intro's, framed for a wide
// horizontal view, kept within sane vertical limits.
//
// CABS: { [ship]: () => import(its cockpit) }; SEAT_KEY, remembered; EYE; CAB_HFOV; CAB_VFOV
//
// hasCab(kind) → whether the ship has a cockpit to sit in. The Star Destroyer
//   has none, on purpose: its seat is a bridge, a room and not a cockpit, and
//   nobody has built one (cockpit/vehicles/ has no destroyer.js). So it is
//   left out of CABS and V declines: seatFor keeps it behind the ship.
// seatFor(kind, seat) → 'chase' or 'cockpit': the seat asked for where the
//   ship has a cockpit, the chase view where it hasn't. The scenes ask this
//   before they go in (their setSeat and the frame's swap), so a ship with no
//   cockpit is never flown from an empty seat, nor is another ship's
//   remembered seat changed by a V it could not answer.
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
export const hasCab = (kind) => typeof kind === 'string' && Object.hasOwn(CABS, kind);
export const seatFor = (kind, seat) => (seat === 'cockpit' && hasCab(kind) ? 'cockpit' : 'chase');
export const SEAT_KEY = 'tp:universe-seat'; // 'chase' or 'cockpit', remembered
export const EYE = { ahead: 0.035, up: 0.045 };
export const CAB_HFOV = 88;
export const CAB_VFOV = [52, 94];

export const cabCrew = (kind, { playing = null, gunnerKind = null, gunnerWho = null } = {}) => crewOf(kind, { pilot: playing, gunner: gunnerWho, gunnerKind });

export const crewKey = (kind, crew) => (crew ? `${kind}:${crew.driver}:${crew.mate ?? 'none'}` : String(kind));
