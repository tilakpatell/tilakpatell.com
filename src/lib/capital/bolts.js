// A capital battery's bolt in flight: slow enough that its travel time matters, so a gunner leads a
// moving target. Pure, no three.js; positions in metres, velocities in metres a second.
//
//   travelTime(distance, speed) → seconds
//   lead(from, target, speed, { shooterVelocity = [0, 0, 0] }) → { aim: [x, y, z], at: [x, y, z], t } | null
//     the point to fire at so a bolt leaving `from` at `speed` (plus the shooter's own velocity, which
//     the bolt carries) meets a target at `target.at` moving at `target.velocity` (constant): the
//     earliest positive time t the two meet, `at` where, `aim` the unit direction to fire along.
//     null when no bolt at that speed can catch it (it outruns the bolt going away).
//   boltAt(from, aim, speed, t, shooterVelocity) → [x, y, z]   where a bolt fired along `aim` is after t
//   missBy(from, aim, speed, target, shooterVelocity) → metres   the closest a bolt comes to the target

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export const travelTime = (distance, speed) => (speed > 0 ? Math.max(0, distance) / speed : Infinity);

export function lead(from, target, speed, { shooterVelocity = [0, 0, 0] } = {}) {
  // in the shooter's frame the target moves at its velocity less the shooter's, and the bolt at `speed`
  const d = sub(target.at, from);
  const v = sub(target.velocity ?? [0, 0, 0], shooterVelocity);
  // |d + v t| = speed · t  →  (v·v − s²) t² + 2 (d·v) t + d·d = 0
  const a = dot(v, v) - speed * speed;
  const b = 2 * dot(d, v);
  const c = dot(d, d);
  let t;
  if (Math.abs(a) < 1e-9) t = b < 0 ? -c / b : null;
  else {
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const r = Math.sqrt(disc);
    const ts = [(-b - r) / (2 * a), (-b + r) / (2 * a)].filter((x) => x > 0);
    t = ts.length ? Math.min(...ts) : null;
  }
  if (t == null || !Number.isFinite(t)) return null;
  const rel = add(d, mul(v, t));
  const n = len(rel);
  if (n < 1e-9) return null;
  return { aim: mul(rel, 1 / n), at: add(target.at, mul(target.velocity ?? [0, 0, 0], t)), t };
}

export const boltAt = (from, aim, speed, t, shooterVelocity = [0, 0, 0]) => add(from, mul(add(mul(aim, speed), shooterVelocity), t));

export function missBy(from, aim, speed, target, shooterVelocity = [0, 0, 0]) {
  // the closest approach of two straight lines in time: the bolt's and the target's
  const w = sub(target.at, from);
  const dv = sub(target.velocity ?? [0, 0, 0], add(mul(aim, speed), shooterVelocity));
  const vv = dot(dv, dv);
  const t = vv > 1e-12 ? Math.max(0, -dot(w, dv) / vv) : 0;
  return len(add(w, mul(dv, t)));
}
