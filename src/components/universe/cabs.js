// The cockpit view, moved out of scene.js as it was: the intro's cockpits,
// built on demand; the eye sits a little ahead of the ship's middle and
// above it (map units); the lens is the intro's, framed for a wide
// horizontal view, kept within sane vertical limits.
//
// CABS: { [ship]: () => import(its cockpit) }; SEAT_KEY, remembered; EYE; CAB_HFOV; CAB_VFOV
//
// cabCrew(kind, { playing, gunnerKind }) → { driver, mate } or null: who is
//   in the cockpit you fly (the cruiser’s, for now: cockpit/vehicles/
//   cruiserMate.js seats them). At the wheel, whoever you played on foot when
//   you boarded (footScene.js’s swap: Rick, or Morty); beside you the other
//   of the two, or a second Rick when the gunner aboard flies a cruiser of
//   their own (`gunnerKind`, their ship’s kind). null for a cockpit that
//   seats the same crew whoever you are.
// crewKey(kind, crew) → the cockpit’s key: a new one, a new cockpit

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

export function cabCrew(kind, { playing = null, gunnerKind = null } = {}) {
  if (kind !== 'cruiser') return null;
  const driver = playing === 'morty' ? 'morty' : 'rick';
  const mate = gunnerKind === 'cruiser' ? 'rick' : driver === 'rick' ? 'morty' : 'rick';
  return { driver, mate };
}

export const crewKey = (kind, crew) => (crew ? `${kind}:${crew.driver}:${crew.mate ?? 'none'}` : String(kind));
