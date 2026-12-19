// film.js's camera as TSL, for the post chain: the white balance, then
// camera.film_view (the toe and shoulder round grey on the largest channel, the
// photographic shoulder, Oklab chroma on the earth colours), then the sRGB
// encoding. Its input is the scene already exposed (the lights carry the
// meter's scale, so a half-float target never clips the sky); its output is
// display-encoded sRGB, so the pipeline's own output transform is off.

import { Matrix3 } from 'three'
import { abs, atan, cbrt, clamp, dot, exp, float, Fn, max, mix, mod, pow, select, sqrt, tanh, uniform, vec3 } from 'three/tsl'
import { FILM, KNEE, LMS_FROM_709, LMS_FROM_OKLAB, LMS_TO_709, OKLAB_FROM_LMS, whiteBalanceMatrix } from './film.js'

// a constant matrix (film.js's rows) times a vector, row by row: no doubt which way a mat3 is laid out
const rows = (m, v) => vec3(dot(vec3(...m[0]), v), dot(vec3(...m[1]), v), dot(vec3(...m[2]), v))

const shoulderNode = (x) => select(x.lessThanEqual(KNEE), x, float(KNEE).add(float(1 - KNEE).mul(float(1).sub(exp(max(x.sub(KNEE), 0).negate().div(1 - KNEE))))))

const srgbEncodeNode = (lin) => {
  const l = clamp(lin, 0, 1)
  return select(l.lessThanEqual(0.0031308), l.mul(12.92), pow(l, 1 / 2.4).mul(1.055).sub(0.055))
}

const photoLinearNode = Fn(([rgb]) => {
  const c = max(rgb, vec3(0))
  const peak = max(c.x, max(c.y, c.z))
  const toned = shoulderNode(peak)
  const s = select(peak.greaterThan(1e-9), toned.div(max(peak, 1e-9)), 0)
  const t = pow(clamp(toned.sub(KNEE).div(1 - KNEE), 0, 1), 2).mul(0.6)
  return mix(c.mul(s), vec3(toned), t)
})

/** The film look on exposed scene-linear Rec.709 (18% grey at 0.18), to display-encoded sRGB. */
export const filmViewNode = Fn(([rgb]) => {
  const c = max(rgb, vec3(0))
  const peak = max(c.x, max(c.y, c.z))
  const r = max(peak, 1e-9).div(0.18)
  const lifted = select(r.lessThan(1), pow(r, FILM.toe), pow(r, FILM.shoulder)).mul(0.18)
  const s = select(peak.greaterThan(1e-9), lifted.div(max(peak, 1e-9)), 0)
  const lin = clamp(photoLinearNode(c.mul(s)), 0, 1)
  const lms = cbrt(max(rows(LMS_FROM_709, lin), vec3(0)))
  const lab = rows(OKLAB_FROM_LMS, lms).toVar()
  const L = lab.x
  const w = clamp(L.sub(FILM.chromaShadowL).div(0.15), 0, 1).mul(clamp(float(1).sub(L).div(1 - FILM.chromaHighL), 0, 1))
  const hue = atan(lab.z, lab.y).mul(180 / Math.PI)
  const off = abs(mod(hue.sub(FILM.warmHueDeg).add(540), 360).sub(180))
  const toward = clamp(float(FILM.warmHalfWidthDeg + 15).sub(off).div(15), 0, 1)
  const gain = float(1).add(float(FILM.chroma - 1).mul(w).mul(toward))
  const ab = lab.yz.mul(gain)
  const ch = sqrt(ab.x.mul(ab.x).add(ab.y.mul(ab.y)))
  const cap = FILM.chromaMax
  const soft = select(ch.greaterThan(0.7 * cap), float(0.7 * cap).add(tanh(ch.sub(0.7 * cap).div(0.3 * cap)).mul(0.3 * cap)), ch)
  const ab2 = ab.mul(soft.div(max(ch, 1e-9)))
  const back = rows(LMS_FROM_OKLAB, vec3(L, ab2.x, ab2.y))
  const out = rows(LMS_TO_709, back.mul(back).mul(back))
  return srgbEncodeNode(out)
})

/**
 * The camera for a post chain: `white` the balance (a mat3 uniform, Daylight 5,500 K) and
 * `stops` the photographer's compensation on top of the lights' own exposure.
 */
export function createFilm() {
  const white = uniform(new Matrix3().set(...whiteBalanceMatrix().flat()))
  const stops = uniform(0)
  return {
    white,
    stops,
    /** White balance at another temperature, kelvin. */
    setWhite: (K) => white.value.set(...whiteBalanceMatrix(K).flat()),
    node: (color) => filmViewNode(white.mul(color.rgb).mul(pow(float(2), stops))),
  }
}
