// The camera: the Houdini world's one response from absolute light to a
// picture, camera.develop_frame (scripts/houdini/world/sky/camera.py on
// claude/tatooine-weather-2), line for line, so a site frame and a Houdini
// frame of the same scene come out the same colour. Pure, per pixel, for the
// tests and the meter; filmNode.js is the same maths as TSL for the post chain.

const REC709_TO_XYZ = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.072175],
  [0.0193339, 0.119192, 0.9503041],
]
const BRADFORD = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
]
const D65_XY = [0.31271, 0.32902]

export const LMS_FROM_709 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
]
export const OKLAB_FROM_LMS = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
]

/** camera.py's KNEE: below it (display-linear) the scene value is kept. */
export const KNEE = 0.75
/** camera.py's FILM: the film look's toe, shoulder and chroma, tuned on the reference photographs. */
export const FILM = Object.freeze({ toe: 1.8, shoulder: 0.85, chroma: 1.35, chromaShadowL: 0.1, chromaHighL: 0.96, warmHueDeg: 60, warmHalfWidthDeg: 25, chromaMax: 0.1 })
/** The camera's Daylight preset, kelvin. */
export const WHITE_K = 5500

export const mul = (a, b) => a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)))
export const apply = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2])
export function inverse(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g
  const det = a * A + b * B + c * C
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ]
}
export const LMS_TO_709 = inverse(LMS_FROM_709)
export const LMS_FROM_OKLAB = inverse(OKLAB_FROM_LMS)

/** The CIE daylight locus at a correlated colour temperature (4,000 to 25,000 K). */
export function daylightXY(T) {
  const x = T <= 7000
    ? -4.607e9 / T ** 3 + 2.9678e6 / T ** 2 + 0.09911e3 / T + 0.244063
    : -2.0064e9 / T ** 3 + 1.9018e6 / T ** 2 + 0.24748e3 / T + 0.23704
  return [x, -3 * x * x + 2.87 * x - 0.275]
}
const xyToXYZ = ([x, y]) => [x / y, 1, (1 - x - y) / y]

/** Linear Rec.709 to linear Rec.709: what a camera set to Daylight at T does (Bradford, to D65). */
export function whiteBalanceMatrix(T = WHITE_K) {
  const src = apply(BRADFORD, xyToXYZ(daylightXY(T)))
  const dst = apply(BRADFORD, xyToXYZ(D65_XY))
  const diag = [[dst[0] / src[0], 0, 0], [0, dst[1] / src[1], 0], [0, 0, dst[2] / src[2]]]
  const adapt = mul(mul(inverse(BRADFORD), diag), BRADFORD)
  return mul(mul(inverse(REC709_TO_XYZ), adapt), REC709_TO_XYZ)
}

/**
 * The incident meter where the camera stands (camera.meter_lux): the geometric mean of the
 * setting's level light and the light where the camera is (lit 0 in the land's shade), less the
 * setting's compensation. info: { levelLux, skyOnLevelLux, sunsOnLevelLux, meterEvComp }.
 */
export function meterLux(info, lit = 1) {
  const here = info.skyOnLevelLux + lit * info.sunsOnLevelLux
  return Math.sqrt(info.levelLux * Math.max(here, 1e-6)) * 2 ** -(info.meterEvComp ?? 0)
}

export const ev100Incident = (lux) => Math.log2((Math.max(lux, 1e-6) * 100) / 250)

/** From cd/m2 to exposed scene values: a level 18% card at `mid`. */
export const exposureScale = (levelLux, mid = 0.18) => mid / ((0.18 * levelLux) / Math.PI)

export const shoulder = (x) => (x <= KNEE ? x : KNEE + (1 - KNEE) * (1 - Math.exp(-(x - KNEE) / (1 - KNEE))))

export function srgbEncode(v) {
  const l = Math.min(1, Math.max(0, v))
  return l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055
}
export const srgbDecode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

/** Display-linear (before the sRGB encoding) of camera.photo_view: the shoulder on the largest channel, the brightest toward white. */
export function photoLinear(rgb) {
  const c = rgb.map((v) => Math.max(0, v))
  const peak = Math.max(...c)
  const toned = shoulder(peak)
  const s = peak > 1e-9 ? toned / Math.max(peak, 1e-9) : 0
  const t = Math.min(1, Math.max(0, (toned - KNEE) / (1 - KNEE))) ** 2 * 0.6
  return c.map((v) => v * s * (1 - t) + toned * t)
}
export const photoView = (rgb) => photoLinear(rgb).map(srgbEncode)

/** camera.film_view: the toe and shoulder round grey on the largest channel, the photographic tone, then Oklab chroma on the earth colours. */
export function filmView(rgb, { toe = FILM.toe, chroma = FILM.chroma, shoulderK = FILM.shoulder } = {}) {
  const c = rgb.map((v) => Math.max(0, v))
  const peak = Math.max(...c)
  const r = Math.max(peak, 1e-9) / 0.18
  const lifted = 0.18 * (r < 1 ? r ** toe : r ** shoulderK)
  const s = peak > 1e-9 ? lifted / Math.max(peak, 1e-9) : 0
  // photo_view's output is clipped and encoded; the decode gives back the clipped linear
  const lin = photoLinear(c.map((v) => v * s)).map((v) => Math.min(1, Math.max(0, v)))
  const lms = apply(LMS_FROM_709, lin).map((v) => Math.cbrt(Math.max(0, v)))
  const lab = apply(OKLAB_FROM_LMS, lms)
  const L = lab[0]
  const w = Math.min(1, Math.max(0, (L - FILM.chromaShadowL) / 0.15)) * Math.min(1, Math.max(0, (1 - L) / (1 - FILM.chromaHighL)))
  const hue = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI
  const off = Math.abs((((hue - FILM.warmHueDeg + 180) % 360) + 360) % 360 - 180)
  const toward = Math.min(1, Math.max(0, (FILM.warmHalfWidthDeg + 15 - off) / 15))
  const g = 1 + (chroma - 1) * w * toward
  let a = lab[1] * g, b = lab[2] * g
  const ch = Math.hypot(a, b)
  const cap = FILM.chromaMax
  const soft = ch > 0.7 * cap ? 0.7 * cap + 0.3 * cap * Math.tanh((ch - 0.7 * cap) / (0.3 * cap)) : ch
  const k = soft / Math.max(ch, 1e-9)
  a *= k
  b *= k
  const back = apply(LMS_FROM_OKLAB, [L, a, b]).map((v) => v ** 3)
  return apply(LMS_TO_709, back).map(srgbEncode)
}

/** camera.develop: a render's linear Rec.709 cd/m2 to display-encoded sRGB in 0..1. */
export function develop(rgbCdm2, levelLux, { whiteK = WHITE_K, evComp = 0, view = filmView } = {}) {
  const wb = apply(whiteBalanceMatrix(whiteK), rgbCdm2)
  const k = exposureScale(levelLux) * 2 ** evComp
  return view(wb.map((v) => Math.fround(v * k))).map((v) => Math.min(1, Math.max(0, v)))
}

/** camera.develop_frame: the meter where the camera stands, the setting's compensation, then develop. */
export const developFrame = (rgbCdm2, info, lit = 1, o) => develop(rgbCdm2, meterLux(info, lit), o)
