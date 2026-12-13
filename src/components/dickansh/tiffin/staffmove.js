// How the Tiffin House's people turn (./staff.js): toward where they're
// going a share of the way each frame, the short way round, so a walker
// rounds a corner of its route rather than snapping to the next leg's
// heading. Pure (proofs/Proofs/StaffTurn.lean).
//
// wrap(a) → a in (−π, π]: the same heading, the short way
// turnToward(face, goal, dt, rate) → the face a frame on: `rate` the share
//   of what's left turned a second (as 1 − e^(−rate·dt)), never past the goal

export const TURN = 9; // (a second's ease: most of a right angle in a quarter of a second)

export function wrap(a) {
  const t = Math.PI * 2;
  const r = a - t * Math.floor((a + Math.PI) / t);
  return r === -Math.PI ? Math.PI : r;
}

export function turnToward(face, goal, dt, rate = TURN) {
  if (!(dt > 0)) return face;
  const k = 1 - Math.exp(-rate * dt);
  return face + wrap(goal - face) * k;
}
