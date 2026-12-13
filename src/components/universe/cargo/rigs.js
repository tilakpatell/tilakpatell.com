// Where a mined-out moon's workings are struck: the rig or hulk nearest the
// ship, where the moon's own spin has it at that moment (expanse/gen/
// workings.js says where each stands on the moon, in its radii; expanse/scene/
// workings.js draws them in the moon's group, which near.js turns by lib/
// space/spin.js's spinQuat), the face of it toward the ship, and how fast
// the spin carries that face. What breaks loose there carries the same, so a
// piece leaves the rig it came off as the rig goes round, not a point ten
// units off the ship. Pure (no three.js): the drawing is left as it is.
//
// struckAt(moon, centre, ship, t) → { at, out, r, carry, part: 'rig' | 'hulk' } | null (a moon not mined)
//   moon: the moon's row ({ id, radius, mined }); centre: where it is at t ([x, y, z]); ship: { x, y, z } or [x, y, z];
//   t: the shared clock's seconds; at: the face's point, out: the way out of it (a unit vector), r: the
//   part's size, carry: the spin's speed at the face ([x, y, z], map units a second)
// SPIN_UP: the axis a moon's spin leans from (near.js's UP for a moon)

import { SPIN_CYCLE, spinAngle, spinAxis, spinOf, spinQuat } from '../../../lib/space/spin';
import { workingsOf } from '../../expanse/gen/workings';
import { faceOf } from './rocks';

export const SPIN_UP = Object.freeze([0, 1, 0]);
const TAU = 2 * Math.PI;

// a quaternion [x, y, z, w] turning v
function turn(q, v) {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

export function struckAt(moon, centre, ship, t = 0) {
  const w = moon?.mined ? workingsOf(moon) : null;
  const s = Array.isArray(ship) ? ship : Number.isFinite(ship?.x) ? [ship.x, ship.y ?? 0, ship.z] : null;
  if (!w || !Array.isArray(centre) || !s) return null;
  const R = moon.radius;
  const spin = spinOf(moon.id, { kind: 'moon' });
  const q = spinQuat(spin, spinAngle(spin, t), SPIN_UP);
  // (each part in the moon's own frame, in its radii: a rig by its middle, half its height up off its foot)
  const parts = [...w.rigs.map((g) => ({ part: 'rig', local: g.up.map((u) => u * (1 + g.tall / 2)), r: (g.tall / 2) * R })), ...w.hulks.map((h) => ({ part: 'hulk', local: h.at, r: 0.75 * h.size * R }))];
  let best = null;
  for (const p of parts) {
    const off = turn(q, p.local).map((u) => u * R);
    const at = [centre[0] + off[0], centre[1] + off[1], centre[2] + off[2]];
    const d = Math.hypot(at[0] - s[0], at[1] - s[1], at[2] - s[2]) - p.r;
    if (!best || d < best.d) best = { ...p, at, off, d };
  }
  if (!best) return null;
  const face = faceOf({ at: best.at, r: best.r }, s);
  // (the spin's speed at the face: ω × its offset from the moon's middle, ω about the spin's axis)
  const axis = spinAxis(spin, SPIN_UP);
  const rate = (TAU * spin.turns) / SPIN_CYCLE;
  const o = [face.at[0] - centre[0], face.at[1] - centre[1], face.at[2] - centre[2]];
  const carry = [rate * (axis[1] * o[2] - axis[2] * o[1]), rate * (axis[2] * o[0] - axis[0] * o[2]), rate * (axis[0] * o[1] - axis[1] * o[0])];
  return { at: face.at, out: face.out, r: best.r, carry, part: best.part };
}
