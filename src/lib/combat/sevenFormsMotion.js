// How bodies move in a saber fight, between the numbers: a dodge, a push or a
// pull spread over its own time on an ease (never a jump from one place to
// another), a turning rate (quick when free, slower in a wind-up, none from
// the commit before the live edge to the end of the recovery, so a late
// sidestep can make a strike miss), a strike's arc, and the step a strike
// takes over its wind-up so that one begun inside its reach arrives where the
// blade touches. Pure; sevenFormsFight.js moves the fighters by it. The design,
// sections 2 and 8 (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md),
// from the manager's review of it (points 1 to 3 and 9).
//
//   MOTION                        touch (m), turn rates (rad/s) and the commit (s), the times of a dodge, a push, a pull,
//                                 the top speeds (m/s), the longest step, the arcs (half-angles, rad)
//   ease(p)                       smoothstep: from rest to rest, its steepest 1.5× the mean
//   glide(dx, dz, dur, kind) → g  a move spread over dur s; glideStep(g, dt) → [dx, dz] this step's share
//   turnToward(yaw, want, rate, dt) → yaw
//   turnRate({ state, untilEdge? }) → rad/s
//   arcOf(moveId) → half-angle;   inArc(att, def, half) → bool
//   stepFor(dist, touch, windup) → m to step in over a wind-up of windup s
//   inBounds([x, z], bounds) → [x, z]   bounds: { circle: [cx, cz, r] } | { box: [x0, z0, x1, z1] }
//   aheadOf(yaw) → [x, z]; rightOf(yaw) → [x, z]   the only place the fight's sense of a side is written

export const MOTION = Object.freeze({
  // the distance between the two centres at which a blade touches: a straight
  // arm and a blade. A named stand-in (the review's 1.5 m) until the fight's
  // drawing measures each strike's travel and touch on the clips (rootAt)
  touch: 1.5,
  // a strike steps in to this share of the touch, so the blade meets a body, not its edge
  touchIn: 0.95,
  turn: Object.freeze({ free: 9, windup: 2.5, commit: 0.2 }),
  dodge: 0.45,
  push: 0.36,
  pull: 0.4,
  // a body's fastest under its own legs (a dodge, a strike's step, a shove)
  // and under the Force (a pull across 6.4 m in 0.4 s)
  top: Object.freeze({ step: 8.5, force: 24 }),
  stepMax: 1.2,
  arc: Object.freeze({ slash: (50 * Math.PI) / 180, thrust: (15 * Math.PI) / 180, slam: (70 * Math.PI) / 180, spin: Math.PI }),
});

// smoothstep's steepest slope, which sets a glide's peak speed
const PEAK = 1.5;

// The fight's ground is three.js's x and z, y up. A fighter's yaw turns it from +z toward +x: ahead is
// (sin yaw, cos yaw). Its right is ahead × up, (−cos yaw, sin yaw): a figure facing +z has its right at
// −x, one facing +x its right at +z. Every rule that names a side (a dodge's, a strike's, a bearing's, a
// read of where a player breaks) reads it from here, and the duel's controls use the same.
export const aheadOf = (yaw) => [Math.sin(yaw), Math.cos(yaw)];
export const rightOf = (yaw) => [-Math.cos(yaw), Math.sin(yaw)];

export const ease = (p) => {
  const x = Math.min(1, Math.max(0, p));
  return x * x * (3 - 2 * x);
};

export const glide = (dx, dz, dur, kind) => ({ dx, dz, dur: Math.max(1e-6, dur), t: 0, kind });

export function glideStep(g, dt) {
  if (!g || g.t >= g.dur) return [0, 0];
  const a = ease(g.t / g.dur);
  // a sliver left by rounding is the last step's, not a step of its own
  g.t = g.t + dt >= g.dur - 1e-9 ? g.dur : g.t + dt;
  const k = ease(g.t / g.dur) - a;
  return [g.dx * k, g.dz * k];
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function turnToward(yaw, want, rate, dt) {
  const d = wrap(want - yaw);
  const most = Math.max(0, rate) * dt;
  return Math.abs(d) <= most ? want : wrap(yaw + Math.sign(d) * most);
}

const STILL = new Set(['held', 'taken', 'finisher']);

export function turnRate({ state, untilEdge = Infinity }) {
  if (STILL.has(state)) return 0;
  if (state === 'attack') return untilEdge > MOTION.turn.commit ? MOTION.turn.windup : 0;
  return MOTION.turn.free;
}

const THRUSTS = new Set(['TH', 'TH2']);
const SPINS = new Set(['AX', 'SP', 'DB']);
const SLAMS = new Set(['GS', 'JA', 'HH']);

export const arcOf = (id) => (THRUSTS.has(id) ? MOTION.arc.thrust : SPINS.has(id) ? MOTION.arc.spin : SLAMS.has(id) ? MOTION.arc.slam : MOTION.arc.slash);

export function inArc(att, def, half) {
  if (half >= Math.PI) return true;
  const want = Math.atan2(def.pos[0] - att.pos[0], def.pos[1] - att.pos[1]);
  return Math.abs(wrap(want - (att.yaw ?? 0))) <= half;
}

export function stepFor(dist, touch, windup) {
  const want = Math.max(0, dist - touch * MOTION.touchIn);
  const most = Math.min(MOTION.stepMax, (MOTION.top.step * Math.max(0, windup)) / PEAK);
  return Math.min(want, most);
}

export function inBounds([x, z], bounds = { circle: [0, 0, 7.2] }) {
  if (bounds.box) {
    const [x0, z0, x1, z1] = bounds.box;
    return [Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z))];
  }
  const [cx, cz, r] = bounds.circle ?? [0, 0, 7.2];
  const d = Math.hypot(x - cx, z - cz);
  return d <= r ? [x, z] : [cx + ((x - cx) * r) / d, cz + ((z - cz) * r) / d];
}
