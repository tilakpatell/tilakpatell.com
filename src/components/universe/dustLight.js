// The key star's light in the dust round you, for the scene: how much dust
// there is where the eye is, and how strong and what colour the light
// shafts through it are this frame (lib/three/light/shafts.js draws them;
// post.js adds them). Light is seen only in what scatters it, so the shafts
// go by the place: whole in the home belt's dust and in a nebula's gas, a
// trace of them (`clear`) in open space, where there is only the thin dust
// between the worlds. Pure (no three.js), tested in Node; its rules proved in
// proofs/Proofs/Shafts.lean.
//
// DUST: clear, the dust of open space as a share of a belt's; strength, the
//   dust's light beside the star's limb in a belt, of the star's colour (lit
//   paint tops out near 1, so the dust is a glare, never a second sun); rate,
//   how fast the gain moves a second, so flying into a belt it comes up
//   and never cuts
// beltDust(eye, belt, sun) → 0 … 1: how far into a belt's dust the eye is
//   (belt { inner, outer, height } round `sun` [x, y, z], in the map's plane)
// cloudDust(eye, cloud) → 0 … 1: how far into a nebula's gas (cloud { at, r })
// mediumAt(eye, { belt, sun, clouds }) → clear … 1: the dust round the eye
// gainOf({ medium, fade, share, flying }) → 0 … 1: the shafts' strength wanted:
//   the dust, how much of the star is on the frame (shafts.js's frameFade),
//   how much of its whole light the star gives here, and whether you fly
//   (none over the chart or on foot)
// createDustLight() → { update({ want, dt, reduced }) → gain, now }: the gain
//   eased toward what is wanted, at once under reduced motion or the first time

export const DUST = Object.freeze({ clear: 0.3, strength: 0.4, rate: 1.5 });

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function beltDust(eye, belt, sun = [0, 0, 0]) {
  const x = eye[0] - sun[0];
  const y = eye[1] - sun[1];
  const z = eye[2] - sun[2];
  const out = Math.hypot(x, z);
  const edge = (belt.outer - belt.inner) / 2;
  const across = smooth(belt.inner - edge, belt.inner, out) * (1 - smooth(belt.outer, belt.outer + edge, out));
  const up = 1 - smooth(belt.height, belt.height * 2, Math.abs(y));
  return across * up;
}

export function cloudDust(eye, cloud) {
  const d = Math.hypot(eye[0] - cloud.at[0], eye[1] - cloud.at[1], eye[2] - cloud.at[2]);
  return 1 - smooth(cloud.r * 0.6, cloud.r, d);
}

export function mediumAt(eye, { belt = null, sun = [0, 0, 0], clouds = [] } = {}) {
  let dust = belt ? beltDust(eye, belt, sun) : 0;
  for (const c of clouds) dust = Math.max(dust, cloudDust(eye, c));
  return DUST.clear + (1 - DUST.clear) * clamp01(dust);
}

export const gainOf = ({ medium = DUST.clear, fade = 1, share = 1, flying = true } = {}) => (flying ? clamp01(medium) * clamp01(fade) * clamp01(share) : 0);

export function createDustLight() {
  const me = {
    now: 0,
    first: true,
    update({ want = 0, dt = 1 / 60, reduced = false } = {}) {
      const step = me.first || reduced ? Infinity : DUST.rate * Math.max(0, dt);
      me.first = false;
      me.now += Math.max(-step, Math.min(step, want - me.now));
      return me.now;
    },
  };
  return me;
}
