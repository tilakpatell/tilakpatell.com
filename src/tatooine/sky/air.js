// Tatooine's air: a dry, dusty, Earth-like atmosphere over a planet 5,232 km
// in radius. Single scattering by molecules (Rayleigh) and by mineral dust
// (Mie, Cornette-Shanks phase), with the dust's iron oxides absorbing blue.
// This file is the reference: the sky shader (skyShader.js) mirrors it, and
// the tests hold both the physics and what a desert sky looks like.
// Pure; no three.js. Lengths in metres.

export const PLANET_RADIUS = 5232e3
export const ATMOSPHERE_TOP = PLANET_RADIUS + 100e3
export const RAYLEIGH_SCALE_HEIGHT = 8000
export const DUST_SCALE_HEIGHT = 1600

/** Reference wavelengths for red, green and blue, in nm. */
export const RGB_NM = Object.freeze([680, 550, 440])

/**
 * The air at a dust load.
 * @param {{ aod?: number, absorption?: number, g?: number, groundAlbedo?: number, multiple?: number }} [o]
 *   aod: the dust's optical depth at 550 nm overhead (a clear desert day ~0.12, haze
 *   ~0.4, a haboob 10 or more); absorption: the share of the dust's extinction that is
 *   absorbed at 550 nm (fine mineral dust ~0.07, a storm's coarse load more); g: its
 *   forward scattering
 */
export function airParams(o = {}) {
  return { aod: o.aod ?? 0.12, absorption: o.absorption ?? 0.07, g: o.g ?? 0.76, groundAlbedo: o.groundAlbedo ?? 0.4, multiple: o.multiple ?? 0.45 }
}

/**
 * The light that reaches the air other than straight from a sun: sand bouncing
 * sunlight back up (a desert's albedo is about 0.4) and the sky's own higher
 * orders of scattering, taken as one isotropic source per sun. Radiance, cd/m²,
 * per unit colour of that sun at the ground on a level surface.
 * An approximation (single scattering alone leaves a desert sky too dark and
 * too saturated at the horizon); the shader uses the same number.
 */
export function secondarySource(params) {
  return (params.groundAlbedo / Math.PI) * 0.25 + params.multiple / (4 * Math.PI)
}

/**
 * The share of the dust's scattering the secondary source feeds: the dust's
 * scattering is mostly forward and single, a clear sky's higher orders mostly
 * molecular, so the secondary light is weighted toward the blue.
 */
export const SECOND_DUST = 0.3

/** Each sun's colour times illuminance on level ground (lux, linear sRGB), for the secondary source. */
export function groundIrradiance(sun, params) {
  const mu = sun.direction[1]
  if (mu <= 0) return [0, 0, 0]
  const depths = opticalDepths(0, mu, 16)
  return [0, 1, 2].map((c) => sun.rgb[c] * mu * transmittanceAt(RGB_NM[c], depths, params))
}

/** Extinction coefficients per metre at sea level, at a wavelength. */
export function coefficients(nm, params) {
  const rayleigh = 13.558e-6 * (550 / nm) ** 4.08
  const dustScatter = ((params.aod * (1 - params.absorption)) / DUST_SCALE_HEIGHT) * (550 / nm) ** 0.3
  const dustAbsorb = ((params.aod * params.absorption) / DUST_SCALE_HEIGHT) * (550 / nm) ** 2.6
  return { rayleigh, dustScatter, dustAbsorb }
}

/** The same at the three reference wavelengths, for the shader. */
export function coefficientsRGB(params) {
  const c = RGB_NM.map((nm) => coefficients(nm, params))
  return {
    rayleigh: c.map((k) => k.rayleigh),
    dustScatter: c.map((k) => k.dustScatter),
    dustAbsorb: c.map((k) => k.dustAbsorb),
  }
}

/** Relative densities (1 at sea level) of the molecules and the dust at a height. */
export function densities(height) {
  const h = Math.max(0, height)
  return [Math.exp(-h / RAYLEIGH_SCALE_HEIGHT), Math.exp(-h / DUST_SCALE_HEIGHT)]
}

/** Distance from radius r, at cosine-of-zenith mu, to the top of the air. */
function toTop(r, mu) {
  const d = r * r * (mu * mu - 1) + ATMOSPHERE_TOP * ATMOSPHERE_TOP
  return -r * mu + Math.sqrt(Math.max(0, d))
}

/** True when a ray from radius r at mu meets the ground. */
export function hitsGround(r, mu) {
  return mu < 0 && r * r * (mu * mu - 1) + PLANET_RADIUS * PLANET_RADIUS >= 0
}

/**
 * Density-weighted path lengths (metres at sea-level density) of molecules and
 * dust from a height toward a direction, to space. Infinity when the ground is in the way.
 */
export function opticalDepths(height, mu, steps = 32) {
  const r = PLANET_RADIUS + height
  if (hitsGround(r, mu)) return [Infinity, Infinity]
  const len = toTop(r, mu)
  const ds = len / steps
  let m = 0
  let d = 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds
    const h = Math.sqrt(r * r + t * t + 2 * r * t * mu) - PLANET_RADIUS
    const [a, b] = densities(h)
    m += a * ds
    d += b * ds
  }
  return [m, d]
}

/** Transmittance at a wavelength through the given path lengths. */
export function transmittanceAt(nm, depths, params) {
  if (!Number.isFinite(depths[0])) return 0
  const k = coefficients(nm, params)
  return Math.exp(-(k.rayleigh * depths[0] + (k.dustScatter + k.dustAbsorb) * depths[1]))
}

export const rayleighPhase = (mu) => (3 / (16 * Math.PI)) * (1 + mu * mu)

export function miePhase(mu, g) {
  const g2 = g * g
  return (3 * (1 - g2) * (1 + mu * mu)) / (8 * Math.PI * (2 + g2) * (1 + g2 - 2 * g * mu) ** 1.5)
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * The sky's radiance toward a view direction, by single scattering of every sun.
 * @param {number[]} view unit direction, +y up
 * @param {{ direction: number[], rgb: number[] }[]} suns each sun's direction and its
 *   colour times illuminance above the air (linear sRGB, lux)
 * @param {{ aod: number, g: number }} params
 * @returns {number[]} linear sRGB radiance, cd/m² per channel
 */
export function skyRadiance(view, suns, params, { height = 0, steps = 24, lightSteps = 8 } = {}) {
  const k = coefficientsRGB(params)
  const ext = [0, 1, 2].map((i) => ({ m: k.rayleigh[i], d: k.dustScatter[i] + k.dustAbsorb[i] }))
  const r0 = PLANET_RADIUS + height
  const mu = view[1]
  const ground = hitsGround(r0, mu)
  let len
  if (ground) {
    const disc = r0 * r0 * (mu * mu - 1) + PLANET_RADIUS * PLANET_RADIUS
    len = -r0 * mu - Math.sqrt(disc)
  } else len = toTop(r0, mu)
  const ds = len / steps
  const out = [0, 0, 0]
  const second = [0, 0, 0]
  const kSecond = secondarySource(params)
  for (const sun of suns) {
    const e = groundIrradiance(sun, params)
    for (let c = 0; c < 3; c++) second[c] += e[c] * kSecond
  }
  let depthM = 0
  let depthD = 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds
    const p = [view[0] * t, r0 + view[1] * t, view[2] * t]
    const rp = Math.hypot(p[0], p[1], p[2])
    const [a, b] = densities(rp - PLANET_RADIUS)
    const midM = depthM + 0.5 * a * ds
    const midD = depthD + 0.5 * b * ds
    depthM += a * ds
    depthD += b * ds
    for (let c = 0; c < 3; c++) {
      const tr = Math.exp(-(ext[c].m * midM + ext[c].d * midD))
      out[c] += second[c] * tr * (k.rayleigh[c] * a + SECOND_DUST * k.dustScatter[c] * b) * ds
    }
    const up = [p[0] / rp, p[1] / rp, p[2] / rp]
    for (const sun of suns) {
      const muS = dot(up, sun.direction)
      const toSun = opticalDepths(rp - PLANET_RADIUS, muS, lightSteps)
      if (!Number.isFinite(toSun[0])) continue
      const cos = dot(view, sun.direction)
      const pr = rayleighPhase(cos)
      const pm = miePhase(cos, params.g)
      for (let c = 0; c < 3; c++) {
        const tr = Math.exp(-(ext[c].m * (midM + toSun[0]) + ext[c].d * (midD + toSun[1])))
        out[c] += sun.rgb[c] * tr * (k.rayleigh[c] * a * pr + k.dustScatter[c] * b * pm) * ds
      }
    }
  }
  return out
}
