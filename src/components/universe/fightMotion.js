// What the hunters' target is doing, frame by frame, as the hit budget
// reads it (lib/npc/pressure.js's `you`: straightFor, jinking, boosting).
// The living cast's lane B. Pure (no three.js), tested in Node.
//
// Flying straight: the way you're going swings under `straightAt` radians a
// second, and `straightFor` counts how long. A jink is a turn broken or
// reversed, which a lead can't allow for: the turn itself (the swing's axis
// and rate) changing by more than `jinkAt` against the steady turn of the
// last `steady` seconds; a steady turn, chasing someone, is neither straight
// nor a jink. A jink, or the boost, counts for `jinkFor` seconds after, as
// the next shot is aimed where you were going.
//
//   createMotion(opts) → { observe(dt, vel, fast) → state, state }
//     state: { straightFor, jinking, boosting }

export const MOTION = {
  straightAt: 0.15, // radians a second: under this, straight
  jinkAt: 1.6, // radians a second the turn itself swings by: past this, a jink
  steady: 0.35, // seconds over which a turn counts as steady
  jinkFor: 1, // seconds a jink or the boost counts after
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createMotion(opts = {}) {
  const o = { ...MOTION, ...opts };
  let now = 0;
  let jinked = -Infinity;
  let boosted = -Infinity;
  const dir = [0, 0, 0];
  const turn = [0, 0, 0];
  let seen = false;
  const state = { straightFor: 0, jinking: false, boosting: false };
  return {
    state,
    observe(dt, vel, fast = false) {
      if (!(dt > 0) || !Number.isFinite(dt)) return state;
      now += dt;
      const l = Math.hypot(vel[0], vel[1], vel[2]);
      let rate = 0;
      let swing = 0;
      if (l > 1e-6) {
        const x = vel[0] / l;
        const y = vel[1] / l;
        const z = vel[2] / l;
        if (seen) {
          const wx = (dir[1] * z - dir[2] * y) / dt;
          const wy = (dir[2] * x - dir[0] * z) / dt;
          const wz = (dir[0] * y - dir[1] * x) / dt;
          rate = Math.hypot(wx, wy, wz);
          swing = Math.hypot(wx - turn[0], wy - turn[1], wz - turn[2]);
          // (a jink is the change: from it on, the new turn is the steady one)
          const k = swing > o.jinkAt ? 1 : clamp(dt / o.steady, 0, 1);
          turn[0] += (wx - turn[0]) * k;
          turn[1] += (wy - turn[1]) * k;
          turn[2] += (wz - turn[2]) * k;
        }
        dir[0] = x;
        dir[1] = y;
        dir[2] = z;
        seen = true;
      }
      if (swing > o.jinkAt) jinked = now;
      if (fast) boosted = now;
      state.jinking = now - jinked <= o.jinkFor;
      state.boosting = now - boosted <= o.jinkFor;
      state.straightFor = state.jinking || state.boosting || rate > o.straightAt ? 0 : state.straightFor + dt;
      return state;
    },
  };
}
