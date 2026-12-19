// The Force in a saber fight, on a meter of its own: earned by fighting well
// (a hit, a parry, a perfect dodge, a guard broken), back a little a second
// whatever you do, spent on four moves. Pure: it changes the fighters it is
// handed and returns what happened; sevenFormsFight.js moves them and draws
// nothing either. The numbers and their reasons are the design's section 2
// (docs/superpowers/specs/2026-12-16-saber-combat-system-design.md); the
// meter's bounds are proved in proofs/Proofs/SaberMeters.lean.
//
//   FORCE                         the meter (max, start, regen, gain) and each move's cost, reach, cone and effect
//   forceCost(move, form)         'push' | 'pull' | 'slow' | 'hold' → its cost (the push cheaper in a form that pushes harder)
//   gainForce(f, why)             why: a key of FORCE.gain
//   spendForce(f, n) → bool       takes n only if f has it
//   regenForce(f, dt)
//   pull(att, def, dist, facing) → { kind: 'miss'|'drawn'|'guard'|'braced', to (m from att after), posture, stagger }
//   slow(att, def, dist, facing) → { kind: 'miss'|'slowed', k, secs }
//   hold(att, def, dist, facing) → { kind: 'miss'|'held', secs }
//   tickForce(f, dt)              runs a slow and a hold down; a hold that ends leaves f idle
//   timeScale(f)                  1, or less while slowed (its clips, steps and reactions)
//
// facing: the dot of att's forward with the direction to def (1 dead ahead), as sevenForms.js's push.

export const FORCE = Object.freeze({
  max: 100,
  start: 50,
  regen: 2,
  gain: Object.freeze({ hit: 5, parry: 10, perfectDodge: 8, guardBreak: 6 }),
  // push: sevenForms.js's push() decides what it does; here only its price
  push: Object.freeze({ cost: 30 }),
  pull: Object.freeze({ cost: 25, range: 8, cone: 0.6, to: 1.6, stagger: 0.6, wear: 20, draw: 1, toughWear: 12 }),
  slow: Object.freeze({ cost: 40, range: 10, cone: 0.5, k: 0.5, secs: 4, toughK: 0.7, toughSecs: 2.5 }),
  hold: Object.freeze({ cost: 55, range: 7, cone: 0.6, secs: 1.6, toughSecs: 0.6 }),
});

const MISS = Object.freeze({ kind: 'miss' });

export const forceCost = (move, fm) => (move === 'push' ? FORCE.push.cost / (fm?.push ?? 1) : FORCE[move].cost);

const clamp = (x) => Math.min(FORCE.max, Math.max(0, x));

export function gainForce(f, why) {
  f.force = clamp((f.force ?? FORCE.start) + (FORCE.gain[why] ?? 0));
}

export function spendForce(f, n) {
  const have = f.force ?? FORCE.start;
  if (have < n || f.hp <= 0) return false;
  f.force = clamp(have - n);
  return true;
}

export function regenForce(f, dt) {
  f.force = clamp((f.force ?? FORCE.start) + FORCE.regen * Math.max(0, dt));
}

const reaches = (row, def, dist, facing) => def.hp > 0 && dist <= row.range && facing >= row.cone;

export function pull(att, def, dist, facing) {
  const P = FORCE.pull;
  if (!reaches(P, def, dist, facing)) return { ...MISS, to: dist, posture: 0, stagger: 0 };
  if (def.tough) {
    def.posture = Math.max(0, def.posture - P.toughWear);
    return { kind: 'braced', to: dist, posture: P.toughWear, stagger: 0 };
  }
  if (def.state === 'block') {
    def.posture = Math.max(0, def.posture - P.wear);
    return { kind: 'guard', to: Math.max(P.to, dist - P.draw), posture: P.wear, stagger: 0 };
  }
  return { kind: 'drawn', to: Math.min(dist, P.to), posture: 0, stagger: P.stagger };
}

export function slow(att, def, dist, facing) {
  const S = FORCE.slow;
  if (!reaches(S, def, dist, facing)) return { ...MISS, k: 1, secs: 0 };
  const k = def.tough ? S.toughK : S.k;
  const secs = def.tough ? S.toughSecs : S.secs;
  def.slowK = Math.min(def.slowK ?? 1, k);
  def.slowT = Math.max(def.slowT ?? 0, secs);
  return { kind: 'slowed', k, secs };
}

export function hold(att, def, dist, facing) {
  const H = FORCE.hold;
  if (!reaches(H, def, dist, facing)) return { ...MISS, secs: 0 };
  const secs = def.tough ? H.toughSecs : H.secs;
  def.state = 'held';
  def.heldT = secs;
  def.act = null;
  def.chain = null;
  return { kind: 'held', secs };
}

export function tickForce(f, dt) {
  if (f.slowT > 0) {
    f.slowT = Math.max(0, f.slowT - dt);
    if (f.slowT === 0) f.slowK = 1;
  }
  if (f.heldT > 0) {
    f.heldT = Math.max(0, f.heldT - dt);
    if (f.heldT === 0 && f.state === 'held') f.state = 'idle';
  }
}

export const timeScale = (f) => (f.slowT > 0 ? f.slowK ?? 1 : 1);
