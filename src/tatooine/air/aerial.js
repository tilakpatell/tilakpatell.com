// Aerial perspective near the ground: what the air between the camera and a
// thing does to its colour. Over the few hundred metres of height a ground
// scene spans, the air's density is nearly constant along a path, so the
// single-scattering integral has a closed form: L = L0·T + S/σ·(1 − T), with
// σ the extinction, T = exp(−σd), and S the light scattered toward the eye per
// metre. The shader (aerialShader.js) is the same formula. Pure; no three.js.
import { coefficientsRGB, densities, miePhase, rayleighPhase, secondDust } from '../sky/air.js'

/** A storm's dust near the ground (aerialShader.js's tatooineStormDust): extinction by channel, and its colour. */
export const STORM_EXT = Object.freeze([0.92, 1.0, 1.12])
export const STORM_ALBEDO = Object.freeze([0.9, 0.84, 0.74])
export const STORM_SCALE_HEIGHT = 300

/** The storm's dust at a height above the ground, per metre, for a strength in extinction at the ground. */
export const stormDust = (storm, heightAboveGround) => storm * Math.exp(-Math.max(0, heightAboveGround) / STORM_SCALE_HEIGHT)

/**
 * @param {number[]} color the thing's radiance (any units, the same as the lights')
 * @param {number} distance metres
 * @param {number[]} view unit direction from the camera to the thing
 * @param {{ air: object, suns: { direction: number[], light: number[] }[], second: number[], height?: number, storm?: number }} o
 *   suns[i].light: that sun's colour times illuminance at the ground; second: the secondary source;
 *   storm: a storm's dust at the ground, extinction per metre (light.js: 0.08 at full strength)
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
    let v = color[c] * t + (s / sigma) * (1 - t)
    // the storm's veil: the dust lit by the diffuse light alone
    const ts = Math.exp(-stormDust(o.storm ?? 0, o.height ?? 0) * STORM_EXT[c] * distance)
    v = v * ts + o.second[c] * STORM_ALBEDO[c] * (1 - ts)
    tr.push(t * ts)
    out.push(v)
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
