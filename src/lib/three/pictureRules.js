// The one picture's numbers (docs/decisions/2026-12-14-one-picture-every-world.md):
// what every world that joins the picture (./picture.js, ./pictureNodes.js)
// is lit and exposed by, so no world sets a brightness of its own. Pure: no
// three (the device's table is its one import beside the film), so the
// numbers are pinned in tests and proved in
// proofs/Proofs/Picture.lean.
//
// One exposure. SUN is the key's full strength, the universe map's own
// (src/components/universe/lighting.js's KEY: the test reads it), and
// EXPOSURE is the film's exposure at it (./filmTone.js's exposureOf: Astra's,
// on the unit where a white face square to the full sun is 1), the same
// number the map holds. So white paper in the full sun lands where Astra
// puts it, in every world, at every hour: a world is darker because less
// light reaches it, never because its exposure was moved.
//
// One sun. A world gives where its sun is and its colour; how much of SUN
// reaches the ground is the air's: the direct beam through `airMass` times
// as much air as overhead keeps e^(−TAU·(m − 1)) of what the zenith sun has
// (Kasten and Young's air mass), less the share its cloud cover holds back.
//
// One sky. A dome is drawn as a picture (display colour, the way most
// worlds author theirs); the light that photographs as that picture is
// filmInverse(c) / EXPOSURE, so the sky a visitor sees is exactly the sky
// that lights the shade (`skyLight`). The ground under the horizon sends
// back what it takes: its albedo times the sun on a level face and the sky
// over it (`groundLight`, Lambert's).
//
// One air. Distance takes a share of what is seen and puts the horizon's
// light in its place: e^(−σd) kept (Beer and Lambert), σ from how far the
// air lets a dark thing be told from the sky (Koschmieder: 2% contrast at
// the visibility, σ = 3.912 / V).
//
//   SUN, EXPOSURE, TAU, KOSCHMIEDER
//   airMass(sinEl) → how many zenith airs the sun's ray crosses (1 overhead, ~38 at the horizon)
//   sunThrough(sinEl) → 0 … 1, the direct beam kept (1 overhead, 0 under the horizon)
//   keyLevel({ sinEl, cover, space }) → the key light's intensity (`space`: no air to cross, so no
//     elevation; `cover` is then whatever share of the star is hidden or too far to count)
//   skyLight(c) → the radiance a dome drawn as display colour `c` (0 … 1, linear) is
//   groundLight({ albedo, key, sinEl, skyUp }) → the radiance the ground sends back
//   airSigma(visibility) → σ, a metre; airThrough(d, σ) → the share kept over d metres
//   shadowPlan(tier, span?) → { size, span, texel }: the key's shadow map
//   envSize(tier) → texels a face of the sky's environment
//   texelOf(span, size), snapTo(v, texel) → the shadow square, held still on whole texels
//   KEY_OFFSET, keyOffsets(plan, near, far, offset?) → { normalBias, bias }: the key's offsets, in texels of its square
//   MEASURE, measureDir(u, v) → [x, y, z]: where a cell of the sky's measure looks
//   skyMeasure(px, { width, height }, sunDir?) → { up, horizon, sunSide }: the sky's light on a
//     level face (its irradiance over π), its mean round the horizon, and the horizon toward the
//     sun (a lobe of cos^LOBE of the bearing off it)

import { BUDGETS } from '../device';
import { exposureOf, filmInverse } from './filmTone';

export const SUN = 2.35;
export const EXPOSURE = exposureOf(SUN);
// the clear air's optical depth overhead, all colours together: the zenith sun keeps about four fifths
export const TAU = 0.2;
export const KOSCHMIEDER = 3.912;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function airMass(sinEl) {
  const s = clamp01(sinEl);
  const el = (Math.asin(s) * 180) / Math.PI;
  return 1 / (s + 0.50572 * (el + 6.07995) ** -1.6364);
}

export function sunThrough(sinEl) {
  if (!(sinEl > 0)) return 0;
  return Math.exp(-TAU * Math.max(0, airMass(sinEl) - 1));
}

export const keyLevel = ({ sinEl = 1, cover = 0, space = false } = {}) => SUN * (space ? 1 : sunThrough(sinEl)) * (1 - clamp01(cover));

export const skyLight = (c) => filmInverse(clamp01(c)) / EXPOSURE;

export function groundLight({ albedo = 0.2, key = 0, sinEl = 0, skyUp = 0 } = {}) {
  return clamp01(albedo) * ((Math.max(0, key) * clamp01(sinEl)) / Math.PI + Math.max(0, skyUp));
}

export const airSigma = (visibility) => (visibility > 0 && Number.isFinite(visibility) ? KOSCHMIEDER / visibility : 0);
export const airThrough = (d, sigma) => Math.exp(-Math.max(0, sigma) * Math.max(0, d));

// The key's shadow: one map round what the camera follows. Its size is the
// device row's (lib/device.js's BUDGETS.shadowMap: what the visitor's video
// setting and every other reader go by, 4,096 down to 512); the square it
// covers is the picture's, and shrinks with it so a texel stays near High's
// 12 cm: the same shadow, less of it. Low's 512 over 40 m is 16 cm.
const SPAN = { ultra: 160, high: 120, mid: 80, low: 40 };
export const texelOf = (span, size) => (2 * span) / size;
export const snapTo = (v, texel) => Math.round(v / texel) * texel;
export function shadowPlan(tier, span = null) {
  const level = SPAN[tier] ? tier : 'high';
  const size = BUDGETS[level].shadowMap;
  const s = span > 0 ? Math.min(span, SPAN[level] * 4) : SPAN[level];
  return { size, span: s, texel: texelOf(s, size) };
}

// Its offsets, in texels of its square, so a shadow of a ship 0.26 long and
// one of a world are held off their surfaces alike: along the normal half a
// texel (2 × span ÷ size), and down the key's ray three texels' worth of
// world turned into the depth the map stores by its far − near (the filter
// reaches three texels round). Fixed numbers had a world's bias grow as its
// sun went down (0.0004 of a depth that lengthens toward the horizon).
export const KEY_OFFSET = Object.freeze({ normal: 0.5, depth: 3 });
// (`offset`: a scene's own, in the same texels, where its models ask more: a hull with dense detail and
// normals smoothed across its creases takes the filter's three texels as acne at half a texel)
export const keyOffsets = (plan, near, far, offset = KEY_OFFSET) => ({
  normalBias: (offset.normal ?? KEY_OFFSET.normal) * plan.texel,
  bias: -((offset.depth ?? KEY_OFFSET.depth) * plan.texel) / Math.max(1e-6, far - near),
});

const ENV = { ultra: 256, high: 128, mid: 64, low: 32 };
export const envSize = (tier) => ENV[tier] ?? ENV.high;

// The sky measured: its light read back off a small grid of the upper
// half, `width` round (u: the bearing, 2π·u from +x toward +z) by `height` up
// (v: the elevation, from the horizon to the zenith), rows from the horizon.
// A cell's share of the sky is its cosine (cells of equal bearing and
// elevation narrow toward the zenith); a level face takes each by its sine.
export const MEASURE = { width: 32, height: 8 };
export function measureDir(u, v) {
  const az = 2 * Math.PI * u;
  const el = (Math.PI / 2) * v;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
}

// (how near the horizon counts as it, and how tight the lobe toward the sun is)
const BAND = 0.2;
export const LOBE = 4;
export function skyMeasure(px, { width = MEASURE.width, height = MEASURE.height } = MEASURE, sunDir = null) {
  const up = [0, 0, 0];
  const horizon = [0, 0, 0];
  const sunSide = [0, 0, 0];
  let wUp = 0;
  let wH = 0;
  let wS = 0;
  const flat = sunDir ? Math.hypot(sunDir[0], sunDir[2]) : 0;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const d = measureDir((i + 0.5) / width, (j + 0.5) / height);
      const w = Math.hypot(d[0], d[2]);
      const k = (j * width + i) * 4;
      const c = [px[k], px[k + 1], px[k + 2]];
      const level = w * d[1];
      wUp += level;
      for (let n = 0; n < 3; n++) up[n] += c[n] * level;
      if (d[1] >= BAND) continue;
      wH += w;
      for (let n = 0; n < 3; n++) horizon[n] += c[n] * w;
      const toward = flat > 1e-6 ? Math.max(0, (d[0] * sunDir[0] + d[2] * sunDir[2]) / (flat * w)) ** LOBE * w : 0;
      wS += toward;
      for (let n = 0; n < 3; n++) sunSide[n] += c[n] * toward;
    }
  const over = (c, w) => (w > 0 ? c.map((x) => x / w) : [0, 0, 0]);
  const h = over(horizon, wH);
  return { up: over(up, wUp), horizon: h, sunSide: wS > 0 ? over(sunSide, wS) : h };
}
