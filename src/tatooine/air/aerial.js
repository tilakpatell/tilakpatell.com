// Aerial perspective near the ground: what the air between the camera and a
// thing does to its colour. Over the few hundred metres of height a ground
// scene spans, the air's density is nearly constant along a path, so the
// single-scattering integral has a closed form: L = L0·T + S/σ·(1 − T), with
// σ the extinction, T = exp(−σd), and S the light scattered toward the eye per
// metre. The shader (aerialShader.js) is the same formula. Pure; no three.js.
import { coefficientsRGB, densities, miePhase, rayleighPhase, secondDust } from '../sky/air.js'

/**
 * @param {number[]} color the thing's radiance (any units, the same as the lights')
 * @param {number} distance metres
 * @param {number[]} view unit direction from the camera to the thing
 * @param {{ air: object, suns: { direction: number[], light: number[] }[], second: number[], height?: number }} o
 *   suns[i].light: that sun's colour times illuminance at the ground; second: the secondary source
 * @returns {{ color: number[], transmittance: number[] }}
 */
export function aerial(color, distance, view, o) {
  const k = coefficientsRGB(o.air)
  const [rm, rd] = densities(o.height ?? 0)
  const out = []
  const tr = []
  for (let c = 0; c < 3; c++) {
    const sigma = k.rayleigh[c] * rm + (k.dustScatter[c] + k.dustAbsorb[c]) * rd
    let s = o.second[c] * (k.rayleigh[c] * rm + secondDust(o.air) * k.dustScatter[c] * rd)
    for (const sun of o.suns) {
      if (sun.direction[1] < -0.05) continue
      const cos = view[0] * sun.direction[0] + view[1] * sun.direction[1] + view[2] * sun.direction[2]
      s += sun.light[c] * (k.rayleigh[c] * rm * rayleighPhase(cos) + k.dustScatter[c] * rd * miePhase(cos, o.air.g))
    }
    const t = Math.exp(-sigma * distance)
    tr.push(t)
    out.push(color[c] * t + (s / sigma) * (1 - t))
  }
  return { color: out, transmittance: tr }
}

/** The distance, metres, at which the air leaves 2% of a thing's own light at 550 nm: the visibility. */
export function visibility(air, height = 0) {
  const k = coefficientsRGB(air)
  const [rm, rd] = densities(height)
  const sigma = k.rayleigh[1] * rm + (k.dustScatter[1] + k.dustAbsorb[1]) * rd
  return Math.log(50) / sigma
}
