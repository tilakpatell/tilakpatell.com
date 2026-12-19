// A duel fighter's feet: the owner's Seven Forms walks (./sevenFormsAnim.js) blended by how the fighter
// moves against the way it faces, all on one phase, and that phase run at the
// speed the ground goes by. Each walk clip is played in place; at its own
// rate it covers STRIDE metres a second, so a fighter moving at v plays it at
// v / STRIDE and a planted foot stays where it was put. The stride speeds and
// the blend's shape are the game's own (its locomotion: weights eased at 9 a
// second, the phase shared, the rate held to 0.4…2.3).
//
//   GAIT_CLIPS: { idle, fwd, back, left, right, run } the clip each weight plays
//   STRIDE: { fwd, back, left, right, run } m/s a clip covers at its own rate
//   RUN_AT: m/s forward over which the run takes over from the walk
//   gaitWeights(along, across) → { idle, fwd, back, left, right, run } (sum 1)
//     along: m/s toward where it faces; across: m/s to its right
//   createGait() → { w, phase, idleT }
//   stepGait(g, along, across, dt, durOf) → g   eases the weights, runs the phase
//     durOf(clipName) → its length in seconds
//   rateOf(w, speed) → the phase's turns a second for one clip of length 1 (the blend's own pace)

export const GAIT_CLIPS = Object.freeze({
  idle: 'Sword_Parry',
  fwd: 'Walk_Fight_Forward',
  back: 'Walk_Fight_Back',
  left: 'Cautious_Crouch_Walk_Left',
  right: 'Cautious_Crouch_Walk_Right',
  run: 'Spear_Walk',
});

export const STRIDE = Object.freeze({ fwd: 0.9, back: 0.84, left: 1.49, right: 1.26, run: 1.39 });
export const RUN_AT = 2.3;
const FULL = 0.9; // m/s at which the walk has taken over from standing
const EASE = 9; // the weights' rate, a second
const RATE = Object.freeze([0.4, 2.3]);
const MOVES = Object.freeze(['fwd', 'back', 'left', 'right', 'run']);

export function gaitWeights(along = 0, across = 0) {
  const speed = Math.hypot(along, across);
  const moving = Math.min(Math.max(speed / FULL, 0), 1);
  const l = Math.abs(along) + Math.abs(across) + 1e-5;
  const run = speed > RUN_AT && along > 1.8 ? 1 : 0;
  return {
    idle: 1 - moving,
    fwd: (moving * Math.max(along, 0) * (1 - run)) / l,
    run: (moving * Math.max(along, 0) * run) / l,
    back: (moving * Math.max(-along, 0)) / l,
    left: (moving * Math.max(-across, 0)) / l,
    right: (moving * Math.max(across, 0)) / l,
  };
}

export const createGait = () => ({ w: { idle: 1, fwd: 0, back: 0, left: 0, right: 0, run: 0 }, phase: 0, idleT: 0 });

export function stepGait(g, along, across, dt, durOf) {
  const want = gaitWeights(along, across);
  const k = 1 - Math.exp(-EASE * dt);
  const speed = Math.hypot(along, across);
  let turns = 0;
  for (const name of Object.keys(g.w)) {
    g.w[name] += (want[name] - g.w[name]) * k;
    if (name === 'idle') continue;
    turns += (g.w[name] * Math.min(Math.max(speed / STRIDE[name], RATE[0]), RATE[1])) / durOf(GAIT_CLIPS[name]);
  }
  g.phase = (((g.phase + turns * dt) % 1) + 1) % 1;
  g.idleT += dt;
  return g;
}

// the walk's pace for weights w at speed: the turns a second each clip of length 1 would run
export function rateOf(w, speed) {
  let s = 0;
  for (const name of MOVES) s += (w[name] ?? 0) * Math.min(Math.max(speed / STRIDE[name], RATE[0]), RATE[1]);
  return s;
}
