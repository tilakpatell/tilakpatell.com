// The camera's response of the Houdini world, in JavaScript: the twin of scripts/houdini/world/sky/camera.py
// (claude/tatooine-weather-2) so that a real-time frame and a Karma frame are developed by the same curve.
//
// A frame holds linear Rec.709 cd/m2. develop() makes display sRGB in 0..1:
//   1. white balance: the camera's Daylight preset at WHITE_K, Bradford from the daylight locus to D65;
//   2. exposure: an incident meter; a level 18% card in the setting's light lands at scene 0.18
//      (scale = 0.18 * pi / (0.18 * levelLux) = pi / levelLux), less the setting's compensation;
//   3. the film look (FILM): a power in exposure round middle grey on the largest channel, the photographic
//      shoulder (identity to KNEE, a roll to 1), the brightest toward white, then chroma raised in Oklab on
//      the earth hues and capped;
//   4. the sRGB encoding.
//
//   whiteBalanceMatrix(T) -> 9 numbers, row major, linear Rec.709 to linear Rec.709
//   meterLux({ levelLux, skyOnLevelLux, sunsOnLevelLux, meterEvComp }, lit = 1) -> lux
//   exposureScale(lux, evComp = 0) -> number
//   filmView([r, g, b]) -> [r, g, b] display sRGB, 0..1 (exposed scene-linear in)
//   develop([r, g, b], { lux, whiteK, evComp }) -> [r, g, b]
//   FILM, KNEE, WHITE_K: the constants the shader reads

export const WHITE_K = 5500;
export const KNEE = 0.75;
export const FILM = Object.freeze({ toe: 1.8, shoulder: 0.85, chroma: 1.35, chromaShadowL: 0.10, chromaHighL: 0.96, warmHueDeg: 60, warmHalfWidthDeg: 25, chromaMax: 0.10 });

export const REC709_TO_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.0721750, 0.0193339, 0.1191920, 0.9503041];
const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const D65_XY = [0.31271, 0.32902];
export const LMS_FROM_709 = [0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005];
export const OKLAB_FROM_LMS = [0.2104542553, 0.7936177850, -0.0040720468, 1.9779984951, -2.4285922050, 0.4505937099, 0.0259040371, 0.7827717662, -0.8086757660];

export const mul = (a, b) => {
  const o = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
};
export const apply = (m, v) => [0, 1, 2].map((i) => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
export function inv(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((x) => x / det);
}

export function daylightXY(T) {
  const x = T <= 7000
    ? -4.6070e9 / T ** 3 + 2.9678e6 / T ** 2 + 0.09911e3 / T + 0.244063
    : -2.0064e9 / T ** 3 + 1.9018e6 / T ** 2 + 0.24748e3 / T + 0.237040;
  return [x, -3.0 * x * x + 2.870 * x - 0.275];
}
const xyToXyz = ([x, y]) => [x / y, 1, (1 - x - y) / y];

export function whiteBalanceMatrix(T = WHITE_K) {
  const src = apply(BRADFORD, xyToXyz(daylightXY(T)));
  const dst = apply(BRADFORD, xyToXyz(D65_XY));
  const diag = [dst[0] / src[0], 0, 0, 0, dst[1] / src[1], 0, 0, 0, dst[2] / src[2]];
  const adapt = mul(mul(inv(BRADFORD), diag), BRADFORD);
  return mul(mul(inv(REC709_TO_XYZ), adapt), REC709_TO_XYZ);
}

export function meterLux(info, lit = 1) {
  const full = info.levelLux;
  const here = (info.skyOnLevelLux ?? 0) + lit * (info.sunsOnLevelLux ?? 0);
  return Math.sqrt(full * Math.max(here, 1e-6)) * 2 ** -(info.meterEvComp ?? 0);
}

export const exposureScale = (lux, evComp = 0) => (0.18 / (0.18 * lux / Math.PI)) * 2 ** evComp;

export const srgbEncode = (x) => { const l = Math.min(1, Math.max(0, x)); return l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055; };
const srgbDecode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const shoulder = (x) => (x <= KNEE ? x : KNEE + (1 - KNEE) * (1 - Math.exp(-(x - KNEE) / (1 - KNEE))));

function photoView(rgb) {
  const c = rgb.map((v) => Math.max(v, 0));
  const peak = Math.max(...c);
  if (peak <= 1e-9) return [0, 0, 0];
  const toned = shoulder(peak);
  const t = Math.min(1, Math.max(0, (toned - KNEE) / (1 - KNEE))) ** 2 * 0.6;
  return c.map((v) => srgbEncode((v * toned / peak) * (1 - t) + toned * t));
}

export function filmView(rgb) {
  const c = rgb.map((v) => Math.max(v, 0));
  const peak = Math.max(...c);
  if (peak <= 1e-9) return [0, 0, 0];
  const r = peak / 0.18;
  const lifted = 0.18 * (r < 1 ? r ** FILM.toe : r ** FILM.shoulder);
  const enc = photoView(c.map((v) => v * lifted / peak));
  const lin = enc.map(srgbDecode);
  const lms = apply(LMS_FROM_709, lin).map((v) => Math.cbrt(Math.max(v, 0)));
  const lab = apply(OKLAB_FROM_LMS, lms);
  const L = lab[0];
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const w = clamp01((L - FILM.chromaShadowL) / 0.15) * clamp01((1 - L) / (1 - FILM.chromaHighL));
  const hue = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
  const off = Math.abs((((hue - FILM.warmHueDeg + 180) % 360) + 360) % 360 - 180);
  const toward = clamp01((FILM.warmHalfWidthDeg + 15 - off) / 15);
  const gain = 1 + (FILM.chroma - 1) * w * toward;
  let a = lab[1] * gain, b = lab[2] * gain;
  const ch = Math.hypot(a, b), cap = FILM.chromaMax;
  const soft = ch > 0.7 * cap ? 0.7 * cap + 0.3 * cap * Math.tanh((ch - 0.7 * cap) / (0.3 * cap)) : ch;
  const k = soft / Math.max(ch, 1e-9);
  a *= k; b *= k;
  const lmsBack = apply(inv(OKLAB_FROM_LMS), [L, a, b]).map((v) => v ** 3);
  return apply(inv(LMS_FROM_709), lmsBack).map(srgbEncode);
}

export function develop(rgbCdm2, { lux, whiteK = WHITE_K, evComp = 0 }) {
  const wb = apply(whiteBalanceMatrix(whiteK), rgbCdm2);
  const k = exposureScale(lux, evComp);
  return filmView(wb.map((v) => v * k));
}
