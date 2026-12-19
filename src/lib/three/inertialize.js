// Inertialization: a figure's change of clip with no pop and no crossfade.
// At the change, the difference between the pose the figure was in and the
// new clip's first pose is kept as an offset on each bone (an axis and an
// angle, with how fast it was turning), and that offset is let go along a
// critically damped spring: fast at first, settling without overshoot. The
// new clip plays at once underneath, so a strike starts on its own first
// frame and the body carries its momentum into it. This is the owner's
// Seven Forms game's blend between moves, written for the site.
//
// A pose is { q: Float32Array(bones × 4) of local rotations (x, y, z, w), hip: [x, y, z] }.
//
//   createPose(nb) → pose;  copyPose(from, to) → to
//   createInertializer(nb) → { live, transition(from, fromPrev, to, toPrev, dt, halfLife), apply(target, out, dt), offset() }
//     transition: at a change, `from` the pose last shown and `fromPrev` the one before it (dt apart),
//       `to` the new clip's pose now and `toPrev` a dt before (null: taken as still)
//     apply: the target pose with what is left of the offset laid on it, into `out`; the spring stepped by dt
//     offset(): the largest angle still being let go (radians), for a check
//   dampingOf(halfLife) → the spring's rate y (1/s), 2 ln 2 / halfLife: from rest, (1 + yt) e^(−yt) of the
//     offset is left, 60% at one halfLife, 9% at three, under 1% at five
//   HALF_LIFE (s), SPIN_MAX (rad/s)

export const HALF_LIFE = 0.1;
// (a frame's turn faster than this is a glitch in the source, not momentum to carry)
export const SPIN_MAX = 14;

export const createPose = (nb) => ({ q: new Float32Array(nb * 4), hip: new Float32Array(3) });

export function copyPose(from, to) {
  to.q.set(from.q);
  to.hip.set(from.hip);
  return to;
}

export const dampingOf = (halfLife) => (2 * Math.LN2) / Math.max(halfLife, 1e-3);

// the turn that takes b to a, a·b⁻¹, as an axis scaled by its angle (the shorter way round)
const _v = new Float64Array(3);
export function turnBetween(a, ai, b, bi, out = _v) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3];
  // b⁻¹ for a unit quaternion is its conjugate
  const bx = -b[bi], by = -b[bi + 1], bz = -b[bi + 2], bw = b[bi + 3];
  let x = aw * bx + ax * bw + ay * bz - az * by;
  let y = aw * by - ax * bz + ay * bw + az * bx;
  let z = aw * bz + ax * by - ay * bx + az * bw;
  let w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z);
  const angle = 2 * Math.atan2(s, w);
  const k = s > 1e-9 ? angle / s : 2;
  out[0] = x * k; out[1] = y * k; out[2] = z * k;
  return out;
}

export function createInertializer(nb) {
  const x = new Float64Array(nb * 3); // each bone's offset still to let go (axis × angle)
  const v = new Float64Array(nb * 3); // and how fast it turns
  const hx = new Float64Array(3);
  const hv = new Float64Array(3);
  let y = dampingOf(HALF_LIFE);
  const self = {
    live: false,
    transition(from, fromPrev, to, toPrev, dt, halfLife = HALF_LIFE) {
      y = dampingOf(halfLife);
      self.live = true;
      const k = dt > 1e-4 ? 1 / dt : 0;
      for (let b = 0; b < nb; b++) {
        const i = b * 4, j = b * 3;
        const off = turnBetween(from.q, i, to.q, i);
        x[j] = off[0]; x[j + 1] = off[1]; x[j + 2] = off[2];
        // the source's spin less the target's: the momentum the offset carries
        let sx = 0, sy = 0, sz = 0;
        if (fromPrev && k) {
          const s = turnBetween(from.q, i, fromPrev.q, i);
          sx = s[0] * k; sy = s[1] * k; sz = s[2] * k;
        }
        if (toPrev && k) {
          const s = turnBetween(to.q, i, toPrev.q, i);
          sx -= s[0] * k; sy -= s[1] * k; sz -= s[2] * k;
        }
        // Only the spin along the offset that closes it is carried, and no faster than the spring's own
        // rate: v = −c·x with 0 ≤ c ≤ y. Then x(t) = x0 e^(−yt) (1 + (y − c) t) only ever shrinks toward
        // the new clip and never swings past it (proofs/Proofs/Inertialize.lean).
        const xx = x[j] * x[j] + x[j + 1] * x[j + 1] + x[j + 2] * x[j + 2];
        const along = xx > 1e-12 ? -(sx * x[j] + sy * x[j + 1] + sz * x[j + 2]) / xx : 0;
        const c = Math.min(Math.max(along, 0), y, SPIN_MAX / Math.max(Math.sqrt(xx), 1e-6));
        v[j] = -c * x[j]; v[j + 1] = -c * x[j + 1]; v[j + 2] = -c * x[j + 2];
      }
      for (let d = 0; d < 3; d++) {
        hx[d] = from.hip[d] - to.hip[d];
        let s = fromPrev && k ? (from.hip[d] - fromPrev.hip[d]) * k : 0;
        if (toPrev && k) s -= (to.hip[d] - toPrev.hip[d]) * k;
        // (the same rule as a bone's: only a closing speed, up to the spring's rate)
        const c = Math.abs(hx[d]) > 1e-9 ? Math.min(Math.max(-s / hx[d], 0), y) : 0;
        hv[d] = -c * hx[d];
      }
    },
    apply(target, out, dt) {
      if (!self.live) return copyPose(target, out);
      const e = Math.exp(-y * dt);
      let left = 0;
      for (let b = 0; b < nb; b++) {
        const i = b * 4, j = b * 3;
        // the critically damped spring's exact step: x(t) = e^(−yt) (x0 + (v0 + y x0) t)
        for (let d = 0; d < 3; d++) {
          const j1 = v[j + d] + x[j + d] * y;
          x[j + d] = e * (x[j + d] + j1 * dt);
          v[j + d] = e * (v[j + d] - j1 * y * dt);
        }
        const a = Math.hypot(x[j], x[j + 1], x[j + 2]);
        left = Math.max(left, a);
        const tx = target.q[i], ty = target.q[i + 1], tz = target.q[i + 2], tw = target.q[i + 3];
        if (a < 1e-6) {
          out.q[i] = tx; out.q[i + 1] = ty; out.q[i + 2] = tz; out.q[i + 3] = tw;
          continue;
        }
        // the offset as a quaternion, laid on the target from the parent's side: offset · target
        const s = Math.sin(a / 2) / a;
        const ox = x[j] * s, oy = x[j + 1] * s, oz = x[j + 2] * s, ow = Math.cos(a / 2);
        out.q[i] = ow * tx + ox * tw + oy * tz - oz * ty;
        out.q[i + 1] = ow * ty - ox * tz + oy * tw + oz * tx;
        out.q[i + 2] = ow * tz + ox * ty - oy * tx + oz * tw;
        out.q[i + 3] = ow * tw - ox * tx - oy * ty - oz * tz;
      }
      for (let d = 0; d < 3; d++) {
        const j1 = hv[d] + hx[d] * y;
        hx[d] = e * (hx[d] + j1 * dt);
        hv[d] = e * (hv[d] - j1 * y * dt);
        out.hip[d] = target.hip[d] + hx[d];
        left = Math.max(left, Math.abs(hx[d]));
      }
      if (left < 1e-5) self.live = false;
      return out;
    },
    offset() {
      let m = 0;
      for (let b = 0; b < nb; b++) m = Math.max(m, Math.hypot(x[b * 3], x[b * 3 + 1], x[b * 3 + 2]));
      return self.live ? m : 0;
    },
  };
  return self;
}
