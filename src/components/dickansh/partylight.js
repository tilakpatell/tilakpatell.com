// The party's light in the air and its near field, as numbers: the curves
// the beams' shader (./herobeams.js) and the points' shader (./herofx.js)
// draw with, stated once here so the shaders take their constants from them,
// the tests below check them, and proofs/Proofs/PartyLight.lean proves what
// is claimed of them over the reals.
//
// smoothstep(a, b, x)  GLSL's, for a < b
// haze(depth)          the share of a beam's light the night's air leaves it
//                      `depth` metres from the eye: exp(−HAZE · depth)
// beamFall(along, len) how much of a beam's light is left `along` metres down
//                      a cone `len` long: (1 − smoothstep(0, len, along))²
// beamLamp(along)      its hot spot by the lamp: 1 + LAMP · exp(−0.35 · along)
// beamNear(depth)      a beam fading out as the eye comes into it
// keepShare(depth)     the share of a system's points drawn `depth` metres
//                      from the eye: smoothstep(KEEP_FROM, THIN, depth)²
// nearFade(depth)      how faint the points that are drawn there are
// pointSize(s, px, depth) a point's size in pixels, never over the cap
// pointCap(px)         the cap: min(SIZE_MOST, px · NEAR_MAX)

export const HAZE = 0.009; // the share of a beam's light lost a metre between it and the eye
export const LAMP = 0.8; // the lamp's hot spot over the rest of the beam
export const BEAM_NEAR = [4, 24]; // metres: a beam fades out over these as the eye comes in
export const THIN = 7; // metres: inside this the air is thinned
export const KEEP_FROM = 0.8; // metres: none drawn nearer than this
export const NEAR_MAX = 0.03; // the most of the screen's height a point is drawn across, as a part of `px`
export const SIZE_MOST = 64; // pixels: and never more than this

export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export const haze = (depth) => Math.exp(-HAZE * depth);

export function beamFall(along, len) {
  const left = 1 - smoothstep(0, len, along);
  return left * left;
}

export const beamLamp = (along) => 1 + LAMP * Math.exp(-0.35 * along);

export const beamNear = (depth) => smoothstep(BEAM_NEAR[0], BEAM_NEAR[1], depth);

export function keepShare(depth) {
  const k = smoothstep(KEEP_FROM, THIN, depth);
  return k * k;
}

export const nearFade = (depth) => smoothstep(0.5, 1.5, depth) * (0.55 + 0.45 * smoothstep(1.5, THIN, depth));

export const pointCap = (px) => Math.min(SIZE_MOST, px * NEAR_MAX);

export const pointSize = (s, px, depth) => Math.min(pointCap(px), Math.max(0, (s * px) / Math.max(0.1, depth)));
