// The universe map's film: the curve its last pass maps light through, and
// the exposure it is metered at (docs/decisions/2026-12-14-the-map-is-shot-on-film.md).
//
// The curve is the fit to the ACES filmic transform that Astra's viewer
// draws through (Narkowicz's: x(ax + b) / (x(cx + d) + e)), with one number
// changed. Astra writes its picture with a power of 0.46, which lifts the
// dark; the map's canvas is sRGB, whose dark end is a straight line, so the
// same fit there drops the faint sky to a fifth of its light. The toe's
// slope (b / e) is raised from 0.21 to 0.5 and the two pictures agree at a
// light of 0.01: the Milky Way stays, the shoulder is the film's.
//
// Proved in proofs/Proofs/Film.lean with the constants as variables:
// nothing maps to nothing, the curve never falls and stays under a / c
// while a·d ≥ b·c, the dark is never under its toe line as far as
// toeReach, the inverse undoes it, and the exposure stays in its stops and
// never steps past where it is going.
//
// film(x) → 0 … 1, the light kept on the picture (before the sRGB encoding)
// filmInverse(y) → the light that lands on y
// toeSlope(), toeReach() → the dark end's slope, and how far film(x) ≥ slope·x holds
// FILM_GLSL → `vec3 film(vec3 x)`, the same numbers
// The picture's reference levels are Astra's (ASTRA), in Astra's unit: 1 is a
// white face square on to its star. Every world that draws through this
// film writes its light in one scene-linear unit and balances its sun, its
// stars, its sky and its lit ground against each other by these, never each
// by eye:
// unitOf(full) → that unit in a scene lit by a three.js key of intensity
//   `full` (a white Lambert face sends back full / π): an Astra level times
//   it is the scene's light
// exposureOf(full) → the one exposure such a scene is held at: Astra's 0.84
//   on that unit, so a white face lands where Astra puts it
// cardExposure(full) → the exposure at which a grey card (18 %) lit by a key
//   of intensity `full` lands on middle grey (a third of a stop under
//   exposureOf: a meter's answer, kept for a scene that wants one)
// meteredExposure({ key, full, sunShare, last, dt, reduced }) → the next
//   exposure: exposureOf(full), moved by a share of the stops the key has
//   fallen from `full` (METER.followDown of them for a key over full, which
//   stops the camera down as one metered on what is sunlit would, so a hull
//   near a sun is drawn as a hull at home is; METER.followUp for a key under
//   it, nought today, so a shadow or an eclipse never opens the camera and
//   the picture never pumps, as Astra's does not), within METER.down and
//   METER.up stops, less METER.sun stops for a sun that fills the frame
//   (nought today); eased in stops
//   (METER.rise a second up, METER.fall down), at once under reduced motion.
//   A world with a meter of its own passes `meter` (a row shaped as METER)
//   and `base`, the exposure its light is held at when `key` is `full`
//   (a world's frame meter: the planet flight's, its own row)
// glareLine(exposure) → the scene light over which the lens's glare starts:
//   where the film is METER.white at that exposure, so what glares is what
//   the picture cannot hold, not a number painted on a material

export const FILM = Object.freeze({ a: 2.51, b: 0.07, c: 2.43, d: 0.59, e: 0.14 });
export const GREY = 0.18;
// Astra's own levels (public/astra/explorer/explorer.mjs, pinned in scripts/astra-explorer.mjs), a white face
// square on to its star 1: the exposure every view is shown at; its sun's core; the most a star's point is
// drawn at; and its sky's plate, gain · image ^ power + floor · image
export const ASTRA = Object.freeze({ exposure: 0.84, white: 1, sunCore: 8, starCap: 2.1, sky: Object.freeze({ gain: 0.48, power: 2.2, floor: 0.009 }) });
export const unitOf = (full) => full / Math.PI;
export const exposureOf = (full) => ASTRA.exposure / unitOf(full);
// (followUp and sun are nought on the owner's word, "like Astra": Astra holds one exposure, so the map's
// picture never opens up in shade. followDown is whole on the owner's later word, "make sure everything
// follows space physics": a sun's light falls with the square of the distance, and down to ten stops of it,
// a ship four of the Sun's radii out under about 9.6 stops of home's light, is taken off by the camera, not
// by capping the light; what is still over the film's white is the shoulder's and the glare's)
export const METER = Object.freeze({ followDown: 1, followUp: 0, down: 10, up: 2, sun: 0, rise: 1.5, fall: 4, white: 0.92, least: 0.05 });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function film(x, F = FILM) {
  const v = Math.max(0, x);
  return Math.min(1, (v * (F.a * v + F.b)) / (v * (F.c * v + F.d) + F.e));
}

// y (c x² + d x + e) = a x² + b x, its root at or over nought
export function filmInverse(y, F = FILM) {
  const p = F.a - y * F.c;
  const q = F.b - y * F.d;
  return (-q + Math.sqrt(q * q + 4 * p * y * F.e)) / (2 * p);
}

export const toeSlope = (F = FILM) => F.b / F.e;
export const toeReach = (F = FILM) => (F.a * F.e - F.b * F.d) / (F.b * F.c);

export const FILM_GLSL = /* glsl */ `
vec3 film(vec3 x) {
  x = max(x, vec3(0.0));
  return min((x * (${FILM.a} * x + ${FILM.b})) / (x * (${FILM.c} * x + ${FILM.d}) + ${FILM.e}), vec3(1.0));
}`;

export const cardExposure = (full) => (filmInverse(GREY) * Math.PI) / (GREY * full);

export function meteredExposure({ key, full, sunShare = 0, last = 1, dt = 1 / 60, reduced = false, base = exposureOf(full), meter = METER }) {
  const fallen = Math.log2(full / Math.max(key, full * 1e-9));
  const follow = fallen < 0 ? meter.followDown : meter.followUp; // (proofs/Proofs/FilmTone.lean's `stops` holds for any share)
  const stops = clamp(follow * fallen, -meter.down, meter.up) - meter.sun * clamp(sunShare, 0, 1);
  const target = base * 2 ** stops;
  if (reduced || !(last > 0)) return target;
  const gap = Math.log2(target / last);
  const step = (gap > 0 ? meter.rise : meter.fall) * Math.max(0, dt);
  return last * 2 ** clamp(gap, -step, step);
}

export const glareLine = (exposure) => filmInverse(METER.white) / Math.max(exposure, METER.least);

// ── AgX Filmic Tonemapping (Troy Sobotka / Blender / Three.js AgX Inset + Outset) ──
// Preserves hue integrity under extreme HDR highlights (lightsabers, binary suns,
// ion engines, bright stars) by smoothly desaturating toward incandescent white
// without ACESFilmic's cyan/magenta hue twist.
export const AGX_MIN_EV = -12.47393;
export const AGX_MAX_EV = 4.026069;

// Linear sRGB (Rec.709) <-> Linear Rec.2020 (exact Three.js r186 AgXToneMapping, row-major 3x3)
export const LINEAR_SRGB_TO_REC2020 = Object.freeze([
  0.6274, 0.3293, 0.0433,
  0.0691, 0.9195, 0.0113,
  0.0164, 0.0880, 0.8956,
]);

export const LINEAR_REC2020_TO_SRGB = Object.freeze([
  1.6605, -0.5876, -0.0728,
  -0.1246, 1.1329, -0.0083,
  -0.0182, -0.1006, 1.1187,
]);

// Linear Rec.2020 -> AgX log working space (exact Three.js r186 transpose to row-major 3x3)
export const AGX_INSET_MATRIX = Object.freeze([
  0.856627153315983, 0.0951212405381588, 0.0482516061458583,
  0.137318972929847, 0.761241990602591, 0.101439036467562,
  0.11189821299995, 0.0767994186031903, 0.811302368396859,
]);

// AgX sigmoid output -> Rec.2020 display space (exact Three.js r186 transpose to row-major 3x3)
export const AGX_OUTSET_MATRIX = Object.freeze([
  1.1271005818144368, -0.11060664309660323, -0.016493938717834573,
  -0.1413297634984383, 1.157823702216272, -0.016493938717834257,
  -0.14132976349843826, -0.11060664309660294, 1.2519364065950405,
]);

const mulMat3 = (m, r, g, b) => [
  m[0] * r + m[1] * g + m[2] * b,
  m[3] * r + m[4] * g + m[5] * b,
  m[6] * r + m[7] * g + m[8] * b,
];

/** 6th-order minimax polynomial approximation to Troy Sobotka's AgX default contrast sigmoid. */
export function agxDefaultContrastApprox(x) {
  const v = clamp(x, 0, 1);
  const v2 = v * v;
  const v4 = v2 * v2;
  return (
    15.5 * v4 * v2 -
    40.14 * v4 * v +
    31.96 * v4 -
    6.868 * v2 * v +
    0.4298 * v2 +
    0.1191 * v -
    0.00232
  );
}

/**
 * Pure-JS AgX Filmic Tonemapping (linear Rec.709 RGB -> display linear Rec.709 [0..1]).
 * Matches Three.js r186 AgXToneMapping (Rec.2020 gamut sandwich + AgX inset/outset).
 * Optional `punchy` applies Blender's AgX Punchy look (power 1.35, saturation 1.4).
 */
export function agxToneMap([r, g, b], { exposure = 1, punchy = false } = {}) {
  const sr = Math.max(0, r * exposure);
  const sg = Math.max(0, g * exposure);
  const sb = Math.max(0, b * exposure);
  if (sr === 0 && sg === 0 && sb === 0) return [0, 0, 0];

  const rec2020 = mulMat3(LINEAR_SRGB_TO_REC2020, sr, sg, sb);
  const inset = mulMat3(AGX_INSET_MATRIX, rec2020[0], rec2020[1], rec2020[2]);
  const range = AGX_MAX_EV - AGX_MIN_EV;
  const sig = inset.map((v) => {
    const lv = clamp((Math.log2(Math.max(v, 1e-10)) - AGX_MIN_EV) / range, 0, 1);
    return agxDefaultContrastApprox(lv);
  });

  let [lr, lg, lb] = sig;
  if (punchy) {
    const luma = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
    lr = Math.max(0, lr) ** 1.35;
    lg = Math.max(0, lg) ** 1.35;
    lb = Math.max(0, lb) ** 1.35;
    lr = luma + 1.4 * (lr - luma);
    lg = luma + 1.4 * (lg - luma);
    lb = luma + 1.4 * (lb - luma);
  }

  const outset = mulMat3(AGX_OUTSET_MATRIX, lr, lg, lb).map((v) => Math.max(0, v) ** 2.2);
  const srgb = mulMat3(LINEAR_REC2020_TO_SRGB, outset[0], outset[1], outset[2]);
  return srgb.map((v) => clamp(v, 0, 1));
}

/**
 * Pure-TSL AgX Filmic Tonemapping node (+0 GLSL sites) for WebGPU / RenderPipeline.
 */
export function agxToneMapNode(tsl, colorNode, { exposure = 1, punchy = false } = {}) {
  const { Fn, clamp: tClamp, dot, float, log2, max, mix, pow, vec3, vec4 } = tsl;
  const applyMat3 = (m, v) =>
    vec3(
      v.x.mul(m[0]).add(v.y.mul(m[1])).add(v.z.mul(m[2])),
      v.x.mul(m[3]).add(v.y.mul(m[4])).add(v.z.mul(m[5])),
      v.x.mul(m[6]).add(v.y.mul(m[7])).add(v.z.mul(m[8])),
    );

  return Fn(() => {
    const src = vec4(colorNode).toVar();
    const expNode = exposure?.isNode ? exposure : float(exposure);
    const val = max(src.rgb.mul(expNode), vec3(0));
    const rec2020 = applyMat3(LINEAR_SRGB_TO_REC2020, val);
    const inset = applyMat3(AGX_INSET_MATRIX, rec2020);
    const lv = tClamp(log2(max(inset, vec3(1e-10))).sub(AGX_MIN_EV).div(AGX_MAX_EV - AGX_MIN_EV), 0, 1);
    const x2 = lv.mul(lv);
    const x4 = x2.mul(x2);
    let mapped = x4.mul(x2).mul(15.5)
      .sub(x4.mul(lv).mul(40.14))
      .add(x4.mul(31.96))
      .sub(x2.mul(lv).mul(6.868))
      .add(x2.mul(0.4298))
      .add(lv.mul(0.1191))
      .sub(0.00232);
    if (punchy) {
      const luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      const p = pow(max(mapped, vec3(0)), vec3(1.35));
      mapped = mix(vec3(luma), p, 1.4);
    }
    const outset = pow(max(applyMat3(AGX_OUTSET_MATRIX, mapped), vec3(0)), vec3(2.2));
    const lin = tClamp(applyMat3(LINEAR_REC2020_TO_SRGB, outset), 0, 1);
    return vec4(lin, src.a);
  })();
}

// ── The same AgX on the classic renderer (lighting engine v2, docs/decisions/2026-12-18-agx-punchy-on-the-classic-lens.md) ──
// AGX_GLSL → `vec3 agx(vec3 x)`: agxToneMap above, line for line (the Rec.2020 sandwich, the inset, the log2
// encoding over [AGX_MIN_EV, AGX_MAX_EV], the sigmoid, the outset), with the Punchy look (power 1.35,
// saturation 1.4 about the sigmoid's own luminance) under `#ifdef AGX_PUNCHY`. Display-linear 0…1 out, for
// the sRGB encode after it. universe/post.js's last pass draws through it in place of the neutral shoulder.
// AGX_GREY: the exposure that puts an 18 % grey card where the neutral shoulder had it (0.18 out, display
// linear) under AgX Punchy (1.74, solved to four places: agxToneMap(0.18 · 1.74) = 0.1800), so a world tuned
// under the shoulder keeps its middle and only its ends move: the
// highlights roll off over four stops more and the darks under a grey card sink, as film's do.
export const AGX_GREY = 1.74;

const glslNum = (v) => {
  const s = String(v);
  return /[.e]/.test(s) ? s : `${s}.0`;
};
const glslMat = (name, m) =>
  `vec3 ${name}(vec3 v) { return vec3(dot(vec3(${m.slice(0, 3).map(glslNum).join(', ')}), v), dot(vec3(${m.slice(3, 6).map(glslNum).join(', ')}), v), dot(vec3(${m.slice(6, 9).map(glslNum).join(', ')}), v)); }`;

export const AGX_GLSL = /* glsl */ `
${glslMat('agxTo2020', LINEAR_SRGB_TO_REC2020)}
${glslMat('agxFrom2020', LINEAR_REC2020_TO_SRGB)}
${glslMat('agxInset', AGX_INSET_MATRIX)}
${glslMat('agxOutset', AGX_OUTSET_MATRIX)}
vec3 agx(vec3 x) {
  vec3 v = agxInset(agxTo2020(max(x, vec3(0.0))));
  v = clamp((log2(max(v, vec3(1e-10))) - (${AGX_MIN_EV})) / (${AGX_MAX_EV - AGX_MIN_EV}), 0.0, 1.0);
  vec3 v2 = v * v;
  vec3 v4 = v2 * v2;
  v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  #ifdef AGX_PUNCHY
  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = l + 1.4 * (pow(max(v, vec3(0.0)), vec3(1.35)) - l);
  #endif
  return clamp(agxFrom2020(pow(max(agxOutset(v), vec3(0.0)), vec3(2.2))), 0.0, 1.0);
}`;
