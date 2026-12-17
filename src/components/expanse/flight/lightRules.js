// The flight's light, as numbers (no three.js; ./flightLight.js draws by
// them, proofs/Proofs/FlightLight.lean proves the meter's sums).
//
// The meter: snow and salt flats clipped to a flat white under the house
// exposure, every drift's sunward face and its shade alike past the tone
// map's shoulder. A camera meters bright ground down; so does this. The
// light on a face turned TILT toward the sun (most of what is seen of a
// drift, a dune, a slope), times the ground's own albedo, times the
// exposure, is held at or under `key`, where the Neutral tone map is still
// a straight line, so the sunward faces brighter than it still have room
// before white. The exposure is only ever lowered: a dark world (lava, a
// rock plain) keeps the exposure it had, and stays dark.
//
//   METER: { key, tilt }
//   linearOf('#rrggbb') → [r, g, b] in linear light; lumaOf([r, g, b]) → its luminance
//   albedoOf(palette) → the ground's mean albedo (its low and high colours', linear luminance)
//   faceLight({ sun, sunEl, sky }) → the light on a face turned `tilt` toward the sun,
//     three's units (a light's luminance × its intensity, over π)
//   exposureFor({ base, albedo, light, key }) → min(base, key / (albedo × light))
//   adaptOf, easeTo: the exposure as the day turns (below)
//   FRAME_METER, frameExposure({ light, base, last, dt, reduced }) → the exposure the
//     developed frame's own meter asks for (below)
//   develops({ chain, why }) → whether the frame is drawn in scene light and developed by the
//     runtime's chain (below)
//
// The sun's shadow (every level, and by touch; its squares are ./sunShadowRules.js's):
//   shadowPlan(row, { why }) → { size, taps, search, penumbra, split, far, slow, room } | null
//   SKY[level] → { size, minMs }: the sky's cube on every level, touch screens too (./flightLight.js's skyLight)
//   skyOf(tier, why?) → that level's row, or SKY.software on a software renderer at Low
//
// The sky as a light (./flightLight.js's measure of the dome):
//   zenithWeights(size, tanHalf) → each pixel's share of a face's light, looking straight up
//   zenithMean(pixels, size, tanHalf) → the sky's light on a face turned up (RGBA bytes, linear)
//   envShare({ hemiUp, skyUp }) → { gain, rest }: the environment's intensity that gives an
//     up face the light the sky light gave it, never past GAIN.max, and the share of the sky
//     light kept for what it can't give (a dark dome, Mustafar's: its sky light was made
//     paler than its sky, and the dome alone would flood everything in its red)

import { METER as FILM_METER, meteredExposure } from '../../../lib/three/filmTone';
import { CASCADE, PENUMBRA, TAPS, SEARCH } from './sunShadowRules';

export const METER = { key: 0.62, tilt: 0.35 };

// The frame's own meter, where the frame is developed (lib/three/light/develop.js's frameLight,
// its log mean, read back every `every` seconds): an eye's adaptation on top of the prediction
// above (the sky's light on the planet's ground, which sets each world's and each hour's mood).
// A frame darker than a day's (`key`: the log mean a daylit frame measures, −1.3 over Vaemalo,
// Selimo, Tatooine and Hoth at noon, level with the horizon) opens the exposure by `followUp` of
// the stops between, a brighter one closes it by `followDown`, within `down` and `up`, eased in stops as
// lib/three/filmTone's meter is (its `meteredExposure`, proved in proofs/Proofs/FilmTone.lean
// with these as variables). It opens at most half a stop: a dark world's rock is dark (basalt
// sends back a tenth of the light or less), and opened a stop Mustafar's read as sandstone
// (docs/superpowers/evidence/flight-light/2026-12-15-the-frame-meter.md), so a dark world and a
// dark hour stay darker than day and only lift a little, as an engine's exposure compensation
// lifts a dark scene less than a bright one is lowered. It closes up to a stop: from 2,600 m over
// the haze a little over half of one, as a camera would. Noon moves under a sixth of a stop.
// (followDown, for a frame brighter than a day's, and followUp, for a darker one: the same share;
// what keeps a dark world dark is `up`, the half stop)
export const FRAME_METER = Object.freeze({ ...FILM_METER, followDown: 0.3, followUp: 0.3, down: 1, up: 0.5, sun: 0, every: 0.2, key: 2 ** -1.3 });
export const frameExposure = ({ light, base, last, dt, reduced = false, meter = FRAME_METER }) =>
  meteredExposure({ key: 2 ** light, full: meter.key, base, last, dt, reduced, meter });

// The developed frame (lib/three/light/develop.js) on every level a graphics chip is drawn at.
// Not on a software renderer (lib/device's why says 'software'): there the frame's half-float
// target and its last pass are the processor's, and from the flight's high view at Low they cost
// 400 ms a frame against 175 straight to the canvas (SwiftShader, four cores), so the shared
// world's check by two such pages (scripts/online-check.mjs --fly) took twice as long. That is
// the floor under Low for a renderer with no chip, as its samples are
// (docs/decisions/2026-12-14-low-on-a-software-renderer-is-not-multisampled.md). A backend with
// no chain (a test's) draws straight to the canvas too.
export const develops = ({ chain, why = [] }) => Boolean(chain) && !why.includes('software');

// The exposure as the day turns (a generated planet's, ./skyLook.js). A camera opens as the light
// falls, and so does this, part of the way and within a bound: against the planet's own noon the
// exposure rises by (noon / now)^gamma, never under 1 (noon itself is the meter's: bright ground
// held under the key) and never past `most`, so dusk is dimmer than day and night darker still,
// but neither is lost; and it comes round over `seconds`, as an eye does, never at once.
//   adaptOf({ noon, now }) → 1…ADAPT.most: what the meter's exposure is multiplied by
//   easeTo(from, to, dt, seconds) → from, moved toward `to` by the share 1 − e^(−dt / seconds)
export const ADAPT = { gamma: 0.5, most: 1.35, seconds: 1.5 };
export function adaptOf({ noon, now, gamma = ADAPT.gamma, most = ADAPT.most }) {
  if (!(noon > 0) || !(now > 0)) return 1;
  return Math.min(most, Math.max(1, (noon / now) ** gamma));
}
export const easeTo = (from, to, dt, seconds = ADAPT.seconds) => (dt > 0 ? from + (to - from) * -Math.expm1(-dt / seconds) : from);

export const linearOf = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(String(hex).slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
export const lumaOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function albedoOf(palette = {}) {
  const cs = [palette.low, palette.high ?? palette.low].filter((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
  if (!cs.length) return 0.5;
  return cs.reduce((s, c) => s + lumaOf(linearOf(c)), 0) / cs.length;
}

export function faceLight({ sun = 0, sunEl = 0, sky = 0, tilt = METER.tilt }) {
  const toward = sunEl <= 0 ? 0 : Math.sin(Math.min(Math.PI / 2, sunEl + tilt));
  return (sun * toward + sky) / Math.PI;
}

export function exposureFor({ base, albedo, light, key = METER.key }) {
  const lit = albedo * light;
  if (!(lit > 0) || !(key > 0)) return base;
  return Math.min(base, key / lit);
}

// The sun's shadow on every level and by touch (the owner: every level the same picture, made to
// run): two squares in one map (./flightSun.js, ./sunShadowRules.js), each the device row's size
// (lib/device's BUDGETS.shadowMap, 4,096 down to 512). Every level reaches as far (CASCADE.far)
// and has the same soft edge on the ground (PENUMBRA metres); a weaker chip pays in coarser texels
// and fewer samples a pixel (TAPS), never in a shadow left out.
// the ms a frame over which the ladder sheds the map, and under which it draws it again: the
// level's own beat (High's 60 a second, Mid's 45, Low's 30), not High's for all
const SHADOW_BEAT = { high: { slow: 20, room: 15 }, mid: { slow: 27, room: 20 }, low: { slow: 40, room: 30 } };

// Not on a software renderer (lib/device's why says 'software'): there the map's draws and the
// ground's baked shade are the processor's, and the shared world's check by two such pages
// (scripts/online-check.mjs --fly) shot the turret down in 35.5 s against 29.1 without them, the
// floor under Low its developed frame and its samples keep too (./lightRules.js's develops).
export function shadowPlan(row, { why = [] } = {}) {
  if (!row?.shadows || !(row.shadowMap >= 512) || why.includes('software')) return null;
  const size = [4096, 2048, 1024, 512].find((s) => row.shadowMap >= s);
  return { size, taps: TAPS[size], search: SEARCH[size] ?? 0, penumbra: PENUMBRA, split: CASCADE.split, far: CASCADE.far, ...(SHADOW_BEAT[row.tier] ?? SHADOW_BEAT.high) };
}

// The sky's cube, baked on every level and by touch (the owner: every level the same picture, made
// to run): its size a face and the least time between two bakes, smaller and rarer lower down, and
// never tied to whether the sun's shadows are drawn.
export const SKY = {
  low: { size: 64, minMs: 8000 },
  mid: { size: 128, minMs: 5000 },
  high: { size: 128, minMs: 3000 },
  ultra: { size: 256, minMs: 3000 },
  // (Low on a software renderer, lib/device's why 'software': the cube still baked, at 32 texels
  // and once a minute, since there its measure and bake are the processor's. Measured with two
  // pages on four cores, scripts/online-check.mjs --fly: 33.3 s against main's 29.2 at Low's 64
  // every 8 s; the floor beside develops' and Low's samples.)
  software: { size: 32, minMs: 60000 },
};
export const skyOf = (tier, why = []) => (tier === 'low' && why.includes('software') ? SKY.software : SKY[tier] ?? SKY.low);

export function zenithWeights(size, tanHalf) {
  const w = new Float32Array(size * size);
  let sum = 0;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 - 1, y = ((j + 0.5) / size) * 2 - 1;
      const r2 = 1 + (x * x + y * y) * tanHalf * tanHalf;
      // (a pixel's solid angle ∝ 1/r³, times the cosine to the zenith, 1/r)
      const k = 1 / (r2 * r2);
      w[j * size + i] = k;
      sum += k;
    }
  for (let i = 0; i < w.length; i++) w[i] /= sum;
  return w;
}

export function zenithMean(pixels, size, tanHalf) {
  const w = zenithWeights(size, tanHalf);
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < size * size; i++) {
    r += (pixels[i * 4] / 255) * w[i];
    g += (pixels[i * 4 + 1] / 255) * w[i];
    b += (pixels[i * 4 + 2] / 255) * w[i];
  }
  return [r, g, b];
}

export const GAIN = { min: 0.1, max: 2 };

// On a hosted planet Astra draws the ground, so the site's sun shadow never reached it: what stands on
// it read as set down on a picture. With HOSTED_SHADE the site's leaves there (./hosted/depth.js's
// hostedShade) take the sun's squares and multiply Astra's pixels by the share of light they keep.
// Off until its pictures are judged (`?hostedShade` on the dev server turns it on).
export const HOSTED_SHADE = false;
export const hostedShadeOn = ({ dev = false, search = '' } = {}) => HOSTED_SHADE || (dev && /[?&]hostedShade\b/.test(search));

// The ground's contact shade (the runtime's 'ao' pass, three's GTAO at half size, on every level a
// graphics chip develops, the first thing shed when frames run late): what stands on the ground sits in
// it, as the Star Destroyer's rooms sit in theirs (radius 0.7 m there). Out of doors the things are larger
// (a rock of a metre or two, a ship's skids, a walker's feet), so the search reaches 1.5 m.
export const GROUND_AO = { radius: 1.5, thickness: 1, intensity: 0.9 };

// The ground as the sky's lower half sees it: the light it sends back up, its own colour under the
// sun's and the sky's light (Lambert: albedo × (the sun × the sine of its height + the sky) / π), each
// channel in linear light. A thing's underside and shade see this: bright off sunlit snow, dim off
// dark rock, never the rock's colour at the sky's strength whatever the ground is.
//   bounceOf({ albedo: [r, g, b], sun: [r, g, b], sunSin, sky: [r, g, b] }) → [r, g, b]
export function bounceOf({ albedo, sun, sunSin, sky }) {
  const up = Math.max(0, sunSin);
  return albedo.map((a, i) => (Math.max(0, a) * (Math.max(0, sun[i]) * up + Math.max(0, sky[i]))) / Math.PI);
}
export function envShare({ hemiUp, skyUp }) {
  if (!(hemiUp > 0)) return { gain: 1, rest: 0 };
  if (!(skyUp > 1e-4)) return { gain: 0, rest: 1 };
  const need = hemiUp / Math.PI / skyUp;
  const gain = Math.min(GAIN.max, Math.max(GAIN.min, need));
  return { gain, rest: Math.max(0, 1 - gain / need) };
}
