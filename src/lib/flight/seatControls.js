// What the controls in the cockpit are doing, from how the ship is flying:
// in the pilot's seat (V) the yoke, the stick or the wheel moves with your
// flying, and your hands with it, instead of standing still while the stars
// swing (the cockpits' own update takes it as `fly`: cockpit/vehicles/*.js;
// the intro gives none, and its controls stand as they always have). Read
// off the ship's own rates (ship.js's step), which are already eased toward
// what the stick asks, so the controls come over as the ship does. Pure.
//
//   seatControls(ship, SHIP, out?) → { turn, climb, roll, throttle, boost }
//     turn      −1…1, to the right (the nose swinging right: the wheel over
//               clockwise)
//     climb     −1…1, the nose coming up (the stick back)
//     roll      −1…1, rolling to the right
//     throttle  −0.5…1: the speed as a share of the cruise (under 0 backing)
//     boost     0…1: how far past the cruise toward the boost's speed
//
// REST_PITCH: the share of a cockpit's own resting look down (its `rest`,
// where the intro has you looking: at the controls as much as the stars)
// that the seat keeps while flying, so the yoke and your hands are in the
// frame under the view ahead, and the nose's mark sits a little above the
// middle; a cockpit whose controls sit lower says its own (`restShare`: the
// cruiser keeps all of it, its wheel clear of the HUD's middle; the RV, whose
// rest looks only a little down, more than all of it, so its wheel is above the
// HUD's panel, and looking about it keeps that). SIT: how far off its rest the head is as you sit down, metres up
// and back (seatSwap.js's `settle` scales it away).

// seatToe(eye, sight) → [yaw, pitch]: the turn that points a camera at the
// cabin's `eye` (looking down −z, the cockpits' own frame) at its `sight`,
// the place in the glass the pilot flies through (three's YXZ: a positive
// yaw is to the left, a positive pitch up). The seat's cabin is drawn turned
// by it, so the nose's mark, which is where the ship is going whatever the
// cabin, sits in that glass and not on the frame beside it: a pilot sat to
// one side of a canopy's axis (the Falcon's) looks straight down the nose at
// a ring of its frame otherwise. No sight, no turn.

export const REST_PITCH = 0.35;
export const SIT = { up: 0.03, back: 0.06 };

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function seatToe(eye, sight) {
  if (!eye || !sight) return [0, 0];
  const dx = sight[0] - eye[0];
  const dy = sight[1] - eye[1];
  const dz = sight[2] - eye[2];
  return [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
}

export function seatControls(ship, SHIP, out = {}) {
  const speed = ship?.speed || 0;
  out.turn = clamp(-(ship?.rate || 0) / SHIP.turn, -1, 1);
  out.climb = clamp((ship?.tipRate || 0) / SHIP.pitch, -1, 1);
  out.roll = clamp((ship?.rollRate || 0) / SHIP.roll, -1, 1);
  out.throttle = clamp(speed / SHIP.cruise, -0.5, 1);
  out.boost = clamp((speed - SHIP.cruise) / (SHIP.boost - SHIP.cruise), 0, 1);
  return out;
}
