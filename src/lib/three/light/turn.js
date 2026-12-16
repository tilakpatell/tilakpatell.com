// A light's direction turned toward where it should come from, on the sphere.
//
// The map eased its key's direction a part at a time and then made it a unit again. That has a place it
// cannot leave: with the new direction near straight behind the old one, each part's step is undone by the
// rescale, so the key stayed a mirror image of its star for good (164° from the Sun after a pose, a jump or
// a fast turn, the ship lit from the side its star is not on). A turn on the sphere has no such place: the
// angle left falls by the step each time and is nought in angle / step of them
// (proofs/Proofs/LightTurn.lean).
//
//   angleBetween(a, b) → the angle between two unit directions, 0 … π
//   turnToward(v, to, k) → v, turned in place toward `to` by k radians at most; on `to` when k covers
//     the angle left (and at once for k Infinity). Straight behind, every way round is as short: it
//     goes round the level, about the up axis, as a star crossing the sky does.
//   v, to: unit, { x, y, z } (a THREE.Vector3 is one)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BEHIND = 1e-6; // (the part of `to` square to v, under this: straight behind, or there already)

export const angleBetween = (a, b) => Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1));

export function turnToward(v, to, k) {
  const d = clamp(v.x * to.x + v.y * to.y + v.z * to.z, -1, 1);
  if (!(Math.acos(d) > k)) {
    v.x = to.x;
    v.y = to.y;
    v.z = to.z;
    return v;
  }
  // the way round: the part of `to` that is square to v
  let px = to.x - d * v.x;
  let py = to.y - d * v.y;
  let pz = to.z - d * v.z;
  let len = Math.hypot(px, py, pz);
  if (len < BEHIND) {
    // (straight behind: round the level, up × v; a light straight up or down goes over by x instead)
    if (Math.abs(v.y) < 0.999) {
      px = v.z;
      py = 0;
      pz = -v.x;
    } else {
      px = 0;
      py = -v.z;
      pz = v.y;
    }
    len = Math.hypot(px, py, pz);
  }
  const c = Math.cos(k);
  const s = Math.sin(k) / len;
  const x = v.x * c + px * s;
  const y = v.y * c + py * s;
  const z = v.z * c + pz * s;
  // (a unit still, less the float's drift over many turns)
  const n = Math.hypot(x, y, z) || 1;
  v.x = x / n;
  v.y = y / n;
  v.z = z / n;
  return v;
}
