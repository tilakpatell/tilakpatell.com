// How a frame of scene light is developed into the picture, as numbers
// (no three.js; ./developPass.js draws by them on the classic renderer,
// proofs/Proofs/Develop.lean proves the curves). A world that draws into
// the runtime's half-float chain hands its last pass these, so the lens,
// the eye and the print are written once for every world the site draws
// itself, and a ground drawn by another renderer joins by handing over
// its colour in scene light.
//
// Four things, in the order the pass does them:
//
//   - the veil: a lens scatters a share of all the light it takes, so the
//     frame is mixed with its own blur (VEIL of it, energy kept), with no
//     threshold: a lamp glows by how bright it is, a white wall by almost
//     nothing. The blur is a chain of mips (lib/three/bloomChain's taps).
//   - local exposure: an eye, and a print dodged and burned, opens for the
//     shade and closes for the sunlit ground beside it. The frame's own
//     coarse mean (one level of the veil's chain) says how far a
//     neighbourhood is from middle grey, in stops; LOCAL.strength of that
//     is given back, within LOCAL.up and LOCAL.down stops. So a figure
//     under a hull and the ground in the sun both read, and neither ever
//     crosses the other: a darker neighbourhood stays the darker.
//   - the tone map: the renderer's own, at its own exposure (not here).
//   - the grade: on the mapped picture, a contrast that keeps black, white
//     and middle grey where they are and steepens between (an S of two
//     powers, meeting at the pivot with one slope), and a saturation about
//     the luminance. Slightly punchy and sunlit, never grey (the owner's
//     Photoreal list, docs/health/RULES.md).
//
// And the way back, for what a world wrote as the picture and not as
// light (a painted sky's colours, a fog's): the light that the tone map
// turns into that colour, so a dome drawn into the chain still shows the
// colours it was painted in, and what is white in it is bright enough to
// glow.
//
//   VEIL, LOCAL, GRADE: the numbers
//   ROWS, rowOf(level) → { first, mips, local, tent }: what a level draws (below)
//   tapsOf(level) → texture reads a drawn pixel the developed frame costs
//   localStops(mean, exposure) → the stops a neighbourhood of that mean light is moved by
//   localGain(mean, exposure) → 2^localStops
//   contrast(x), saturate([r, g, b]), grade([r, g, b]) → the graded display colour
//   acesFilm([r, g, b], exposure), acesLight([r, g, b], exposure): three's ACES filmic map, and its inverse
//   srgbToLinear(c)
//   DEVELOP_GLSL: `vec3 developLocal(vec3 c, float mean, float exposure)`, `vec3 developGrade(vec3 c)`
//   LIGHT_GLSL: `vec3 displayLight(vec3 linear, float exposure)`, `vec3 shownLight(vec3 srgb, float exposure)`
//   the frame meter (./developPass's createVeil draws its cells from the veil's coarsest level,
//   about 40 × 22 on every level; a world reads them back now and then):
//   METER_CODE: { lo, hi, spot, edge }: the stops a cell can hold, and its weight in and out of the spot
//   meterCode(log2) → [r, g] bytes; meterDecode(r, g) → log2; METER_GLSL: `vec4 meterCode(float l)`
//   meterWeight(u, v) → a cell's weight at (u, v) on the frame
//   frameLight(bytes, w, h) → the frame's weighted mean light, log2, or null
//   shownShader({ fragmentShader }) → { fragmentShader, swapped }: a three program's tone map turned
//     into displayLight at the uniform uLookExposure (lib/three/house's way for an unlit
//     material kept from the tone map), or as it was where it has none

// the share of the frame's light the lens scatters
export const VEIL = 0.04;
// local exposure: the share of a neighbourhood's distance from grey given back, and the most, in stops
export const LOCAL = Object.freeze({ grey: 0.18, strength: 0.35, up: 1, down: 0.5 });
// the grade, on the mapped picture (linear, before the encode)
export const GRADE = Object.freeze({ contrast: 1.08, pivot: 0.18, saturation: 1.12 });

// What each level draws. Every level has the veil, the local exposure and
// the grade; what a weaker chip spares is where the eye sees it least:
// `first`, the chain's first level as a share of the drawn size a side;
// `mips`, how many levels the veil is brought back up through (its reach);
// `tent`, whether the veil is read back through a nine-tap tent or one
// filtered tap. `local` is the level whose mean the local exposure reads:
// a thirty-second of the drawn height on every level, so the neighbourhood
// is the same share of the screen.
export const ROWS = Object.freeze({
  ultra: Object.freeze({ first: 0.5, mips: 6, local: 4, tent: true }),
  high: Object.freeze({ first: 0.5, mips: 5, local: 4, tent: true }),
  mid: Object.freeze({ first: 0.5, mips: 4, local: 4, tent: false }),
  low: Object.freeze({ first: 0.25, mips: 3, local: 3, tent: false }),
});
export const rowOf = (level) => ROWS[level] ?? ROWS.high;

// Texture reads a drawn pixel: thirteen a texel going down (every level to
// `local`), ten a texel coming up (nine of the tent and the level it lands
// on), and in the last draw the frame, the veil (nine or one), the mean and
// the dither's noise. Counted, not timed: nothing here was run on a chip.
export function tapsOf(level) {
  const { first, mips, local, tent } = rowOf(level);
  const levels = Math.max(mips, local + 1);
  let down = 0;
  let up = 0;
  for (let i = 0; i < levels; i++) down += 13 * first * first * 0.25 ** i;
  for (let i = 0; i < mips - 1; i++) up += 10 * first * first * 0.25 ** i;
  return down + up + 1 + (tent ? 9 : 1) + 1 + 1;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function localStops(mean, exposure = 1, L = LOCAL) {
  const m = Math.max(mean * exposure, 1e-5);
  return clamp(-L.strength * Math.log2(m / L.grey), -L.down, L.up);
}
export const localGain = (mean, exposure = 1, L = LOCAL) => 2 ** localStops(mean, exposure, L);

// under the pivot p·(x/p)^k, over it 1 − (1 − p)·((1 − x)/(1 − p))^k: both through the pivot at slope k
export function contrast(x, G = GRADE) {
  const v = clamp(x, 0, 1);
  const { pivot: p, contrast: k } = G;
  return v <= p ? p * (v / p) ** k : 1 - (1 - p) * ((1 - v) / (1 - p)) ** k;
}
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function saturate(c, G = GRADE) {
  const l = luma(c);
  return c.map((v) => clamp(l + (v - l) * G.saturation, 0, 1));
}
export const grade = (c, G = GRADE) => saturate(c.map((v) => contrast(v, G)), G);

// ── three's ACES filmic map (r186, tonemapping_pars_fragment), and its way back ──
// (rows; three writes them as columns, "transposed from source")
const ACES_IN = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const ACES_OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const FIT = { a: 0.0245786, b: 0.000090537, c: 0.983729, d: 0.432951, e: 0.238081 };
// the map's own gain ("a brighter viewing environment"), and the most a mapped channel is read back from
const ACES_GAIN = 1 / 0.6;
const ACES_TOP = 0.999;

const mul = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
function inverse(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
}
const IN_BACK = inverse(ACES_IN);
const OUT_BACK = inverse(ACES_OUT);
const fit = (v) => (v * (v + FIT.a) - FIT.b) / (v * (FIT.c * v + FIT.d) + FIT.e);
// y (c v² + d v + e) = v² + a v − b, its root at or over nought
function fitBack(y) {
  const p = 1 - y * FIT.c;
  const q = FIT.a - y * FIT.d;
  const r = FIT.b + y * FIT.e;
  return (-q + Math.sqrt(q * q + 4 * p * r)) / (2 * p);
}

export function acesFilm(c, exposure = 1) {
  const v = mul(ACES_IN, c.map((x) => x * exposure * ACES_GAIN)).map(fit);
  return mul(ACES_OUT, v).map((x) => clamp(x, 0, 1));
}
export function acesLight(c, exposure = 1) {
  const y = mul(OUT_BACK, c.map((x) => clamp(x, 0, 1))).map((x) => clamp(x, 0, ACES_TOP));
  return mul(IN_BACK, y.map(fitBack)).map((x) => Math.max(0, x) / (Math.max(exposure, 1e-4) * ACES_GAIN));
}

export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
// (column by column, as GLSL's mat3 takes them)
const mat3 = (m) => `mat3(${[0, 1, 2].map((col) => `vec3(${m.map((row) => f(row[col])).join(', ')})`).join(', ')})`;

// (GLSL ES 1.00 as well as 3.00: three's own passes are written in the first)
export const DEVELOP_GLSL = /* glsl */ `
vec3 developLocal(vec3 c, float mean, float exposure) {
  float stops = clamp(-${f(LOCAL.strength)} * log2(max(mean * exposure, 1e-5) / ${f(LOCAL.grey)}), -${f(LOCAL.down)}, ${f(LOCAL.up)});
  return c * exp2(stops);
}
vec3 developGrade(vec3 c) {
  vec3 v = clamp(c, 0.0, 1.0);
  vec3 low = ${f(GRADE.pivot)} * pow(v / ${f(GRADE.pivot)}, vec3(${f(GRADE.contrast)}));
  vec3 high = 1.0 - ${f(1 - GRADE.pivot)} * pow((1.0 - v) / ${f(1 - GRADE.pivot)}, vec3(${f(GRADE.contrast)}));
  v = mix(low, high, step(vec3(${f(GRADE.pivot)}), v));
  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  return clamp(vec3(l) + (v - vec3(l)) * ${f(GRADE.saturation)}, 0.0, 1.0);
}`;

export const LIGHT_GLSL = /* glsl */ `
// the light three's ACES filmic map turns into this colour (linear, 0…1) at this exposure
vec3 displayLight(vec3 c, float exposure) {
  vec3 y = clamp(${mat3(OUT_BACK)} * clamp(c, 0.0, 1.0), 0.0, ${f(ACES_TOP)});
  vec3 p = 1.0 - y * ${f(FIT.c)};
  vec3 q = ${f(FIT.a)} - y * ${f(FIT.d)};
  vec3 r = ${f(FIT.b)} + y * ${f(FIT.e)};
  vec3 v = (-q + sqrt(q * q + 4.0 * p * r)) / (2.0 * p);
  return max(${mat3(IN_BACK)} * v, 0.0) / (max(exposure, 1e-4) * ${f(ACES_GAIN)});
}
// the same for a colour in the screen's own numbers (sRGB-encoded)
vec3 shownLight(vec3 c, float exposure) {
  vec3 s = clamp(c, 0.0, 1.0);
  return displayLight(mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), s)), exposure);
}`;

// An unlit material kept from the tone map, drawn into a frame of scene light: its colour (linear,
// where three's tone map would have stood) as the light that maps to it.
export function shownShader({ fragmentShader }) {
  if (!fragmentShader.includes('#include <tonemapping_fragment>') || !fragmentShader.includes('#include <common>')) return { fragmentShader, swapped: false };
  return { fragmentShader: fragmentShader.replace('#include <common>', `#include <common>\nuniform float uLookExposure;\n${LIGHT_GLSL}`).replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = displayLight(gl_FragColor.rgb, uLookExposure);'), swapped: true };
}

// ── the frame meter ──
// A cell's light is the luminance of the veil's coarsest level there (a mean of the frame's
// light over a sixteenth of the screen's height or so, its lone hot pixels already weighed down)
// in stops, written in two bytes so any browser can read it back: 32 stops across, a stop to a
// 1/8,000th. The frame's light is the mean of the cells in stops (a log mean, as a camera's
// meter takes: a sun's disc or a lamp in a cell moves it, never runs away with it), the middle
// `spot` of the frame weighed whole and the edges at `edge` (the record's spot meter is the
// middle 0.7 of the screen).
export const METER_CODE = Object.freeze({ lo: -16, hi: 16, spot: 0.7, edge: 0.25 });
export function meterCode(l, M = METER_CODE) {
  const v = clamp((l - M.lo) / (M.hi - M.lo), 0, 1) * 255;
  const r = Math.min(255, Math.floor(v));
  return [r, Math.min(255, Math.round((v - r) * 255))];
}
export const meterDecode = (r, g, M = METER_CODE) => M.lo + ((r + g / 255) / 255) * (M.hi - M.lo);
export function meterWeight(u, v, M = METER_CODE) {
  const d = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
  return d <= M.spot / 2 ? 1 : M.edge;
}
export function frameLight(bytes, w, h, M = METER_CODE) {
  if (!(w > 0) || !(h > 0) || !bytes || bytes.length < w * h * 4) return null;
  let sum = 0;
  let weight = 0;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = meterWeight((i + 0.5) / w, (j + 0.5) / h, M);
      const at = (j * w + i) * 4;
      sum += k * meterDecode(bytes[at], bytes[at + 1], M);
      weight += k;
    }
  return sum / weight;
}
export const METER_GLSL = /* glsl */ `
vec4 meterCode(float l) {
  float v = clamp((l - (${f(METER_CODE.lo)})) / ${f(METER_CODE.hi - METER_CODE.lo)}, 0.0, 1.0) * 255.0;
  float r = min(255.0, floor(v));
  return vec4(r / 255.0, min(255.0, floor((v - r) * 255.0 + 0.5)) / 255.0, 0.0, 1.0);
}`;

