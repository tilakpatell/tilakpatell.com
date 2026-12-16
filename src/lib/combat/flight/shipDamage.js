// What being shot does to a ship besides its shields, as plain rules (the space combat design, §4.5): pure, no
// three.js. The owner, 2026-12-15: “Make it so our ship if we shoot at it and stuff it affects the speed”. Until now
// a hit took shields and nothing else: a ship at one point of shield flew, turned and fired exactly as a fresh one.
//
// A ship has four systems a shot can reach, each a health from 1 (whole) to 0 (out). Which one a shot reaches is
// where it came from, in the ship's own frame (partFacing): from astern it finds the engines, from abeam a wing,
// from ahead the guns, from above or below the shield generator. While the shields hold (at or over THROUGH) they
// take the shot and the systems take nothing; under that the system facing the shot loses the damage over its
// own toughness (TOUGH). What the ship can still do is effectsOf: engines are its top speed and its push (and no
// boost at all once they are nearly gone), wings its turn and its roll, guns the time between its shots, the
// generator how fast its shields mend. Nothing is ever taken wholly away (FLOOR): a ship shot to pieces limps and
// can still be flown home, as the boost always gets you out. Left alone (MEND.after seconds without a hit) the
// crew, or the droid, bring every system back at MEND.rate a second, the worst first.
//
// The same curve slows an enemy as it is hurt (limpOf: its share of hull left → of its speed), so a fighter you
// have hit is a fighter you can catch.
//
//   createDamage() → { engines, wings, guns, shields, since }     (since: seconds since the last hit that got through)
//   partFacing(x, y, z) → 'engines' | 'wings' | 'guns' | 'shields'  (the way the shot came from, the ship's frame:
//     nose −z, right +x, up +y, as lib/flight/orient.js has it)
//   hitPart(d, part, damage, shield) → the share that system lost (0 while the shields hold)
//   mend(d, dt, k = 1) → d, stepped
//   effectsOf(d, out) → { speed, accel, turn, roll, boost (false: none), cadence (× the seconds between shots), regen }
//   worst(d) → { part, health } of the most hurt, or null when all are whole
//   limpOf(share) → of its speed

export const PARTS = Object.freeze(['engines', 'wings', 'guns', 'shields']);
// shields at or over this take the whole shot (the line struck.js draws a ripple above and a scorch below)
export const THROUGH = 35;
// how much damage puts each system out, from whole
export const TOUGH = Object.freeze({ engines: 70, wings: 80, guns: 60, shields: 70 });
// what is left of each effect with its system out
export const FLOOR = Object.freeze({ speed: 0.55, accel: 0.5, turn: 0.6, roll: 0.5, cadence: 1.6, regen: 0.35 });
// under this much engine there is no boost
export const NO_BOOST = 0.25;
// seconds without a hit before the systems mend, and how much of one a second
export const MEND = Object.freeze({ after: 6, rate: 0.07 });
// an enemy's speed by its hull: all of it down to half its hull, then falling to this with none left
export const LIMP = Object.freeze({ from: 0.5, floor: 0.7 });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export const createDamage = () => ({ engines: 1, wings: 1, guns: 1, shields: 1, since: Infinity });

export function partFacing(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z);
  if (!(l > 1e-9)) return 'shields';
  const nx = x / l;
  const nz = z / l;
  if (nz > 0.5) return 'engines'; // (from within 60° of dead astern)
  if (Math.abs(nx) > 0.6) return 'wings';
  if (nz < -0.5) return 'guns';
  return 'shields';
}

export function hitPart(d, part, damage, shield) {
  if (!Object.hasOwn(TOUGH, part) || !(damage > 0) || shield >= THROUGH) return 0;
  const lost = Math.min(d[part], damage / TOUGH[part]);
  d[part] -= lost;
  d.since = 0;
  return lost;
}

export function mend(d, dt, k = 1) {
  if (!(dt > 0)) return d;
  d.since += dt;
  if (d.since < MEND.after) return d;
  // the worst first: one system at a time comes back
  let part = null;
  for (const p of PARTS) if (d[p] < 1 && (part === null || d[p] < d[part])) part = p;
  if (part) d[part] = Math.min(1, d[part] + MEND.rate * Math.max(0, k) * dt);
  return d;
}

export function effectsOf(d, out = {}) {
  const e = clamp(d.engines, 0, 1);
  const w = clamp(d.wings, 0, 1);
  out.speed = lerp(FLOOR.speed, 1, e);
  out.accel = lerp(FLOOR.accel, 1, e);
  out.turn = lerp(FLOOR.turn, 1, w);
  out.roll = lerp(FLOOR.roll, 1, w);
  out.boost = e >= NO_BOOST;
  out.cadence = lerp(FLOOR.cadence, 1, clamp(d.guns, 0, 1));
  out.regen = lerp(FLOOR.regen, 1, clamp(d.shields, 0, 1));
  return out;
}

export function worst(d) {
  let part = null;
  for (const p of PARTS) if (d[p] < 1 && (part === null || d[p] < d[part])) part = p;
  return part ? { part, health: d[part] } : null;
}

export const whole = (d) => PARTS.every((p) => d[p] >= 1);

export function limpOf(share) {
  const s = clamp(Number.isFinite(share) ? share : 1, 0, 1);
  return s >= LIMP.from ? 1 : lerp(LIMP.floor, 1, s / LIMP.from);
}
