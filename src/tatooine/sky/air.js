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

/** The ozone layer: a tent of density peaking at 25 km, 15 km either side. */
export const OZONE_PEAK = 25e3
export const OZONE_HALF_WIDTH = 15e3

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
 * The share of the dust's scattering the secondary source feeds. In a clear sky
 * the dust scatters mostly forward and once, and the higher orders are mostly
 * molecular (weighted toward the blue); as the dust thickens its own higher
 * orders take over, until a dusty overcast is a pale, nearly even glow.
 */
export function secondDust(params) {
  return 0.3 + 0.7 * (1 - Math.exp(-params.aod / 0.8))
}

/** The secondary source from the direct sun alone: a first guess, before the sky's own light is known. */
export function defaultSecond(suns, params) {
  const second = [0, 0, 0]
  const k = secondarySource(params)
  for (const sun of suns) {
    const e = groundIrradiance(sun, params)
    for (let c = 0; c < 3; c++) second[c] += e[c] * k
  }
  return second
}

/**
 * The secondary source from the whole diffuse field: the mean radiance round a
 * point near the ground, half sky (its illuminance over π) and half sand
 * (albedo times everything that falls on it, over π). Inside a sandstorm,
 * where no sun gets through, this is nearly all the light there is.
 * @param {number[]} skyRgb the sky's illuminance on level ground, linear sRGB lux
 * @param {number[]} directRgb the suns' illuminance on level ground
 * @param {number[]} albedo the sand's
 */
export function diffuseField(skyRgb, directRgb, albedo) {
  return [0, 1, 2].map((c) => 0.5 * (skyRgb[c] / Math.PI + (albedo[c] * (directRgb[c] + skyRgb[c])) / Math.PI))
}

/** Each sun's colour times illuminance on level ground (lux, linear sRGB), for the secondary source. */
export function groundIrradiance(sun, params) {
  const mu = sun.direction[1]
  if (mu <= 0) return [0, 0, 0]
  const depths = opticalDepths(0, mu)
  return [0, 1, 2].map((c) => sun.rgb[c] * mu * transmittanceAt(RGB_NM[c], depths, params))
}

/** Extinction coefficients per metre at sea level, at a wavelength. */
export function coefficients(nm, params) {
  const rayleigh = 13.558e-6 * (550 / nm) ** 4.08
  const dustScatter = ((params.aod * (1 - params.absorption)) / DUST_SCALE_HEIGHT) * (550 / nm) ** 0.3
  const dustAbsorb = ((params.aod * params.absorption) / DUST_SCALE_HEIGHT) * (550 / nm) ** 2.6
  // ozone's Chappuis band (peak near 600 nm), at the layer's peak density: it takes
  // orange and green out of the long twilight paths, so the sky above a sunset goes violet
  const ozone = (params.ozoneScale ?? 1) * 2.3e-6 * Math.exp(-0.5 * ((nm - 590) / 60) ** 2)
  return { rayleigh, dustScatter, dustAbsorb, ozone }
}

/** The same at the three reference wavelengths, for the shader. */
export function coefficientsRGB(params) {
  const c = RGB_NM.map((nm) => coefficients(nm, params))
  return {
    rayleigh: c.map((k) => k.rayleigh),
    dustScatter: c.map((k) => k.dustScatter),
    dustAbsorb: c.map((k) => k.dustAbsorb),
    ozone: c.map((k) => k.ozone),
  }
}

/** Relative densities of the molecules and the dust (1 at sea level) and the ozone (1 at its peak) at a height. */
export function densities(height) {
  const h = Math.max(0, height)
  return [Math.exp(-h / RAYLEIGH_SCALE_HEIGHT), Math.exp(-h / DUST_SCALE_HEIGHT), Math.max(0, 1 - Math.abs(h - OZONE_PEAK) / OZONE_HALF_WIDTH)]
}

/**
 * The ozone column from a height toward a direction, metres at peak density: the
 * layer's whole column over the cosine of the ray's zenith angle where it crosses
 * the peak (a thin shell), half of it when the ray starts inside the layer above the peak.
 */
export function ozoneColumn(height, mu) {
  const r = PLANET_RADIUS + Math.max(0, height)
  const rs = PLANET_RADIUS + OZONE_PEAK
  const sin2 = (r / rs) ** 2 * (1 - mu * mu)
  const muShell = Math.sqrt(Math.max(0, 1 - sin2))
  const full = OZONE_HALF_WIDTH / Math.max(muShell, 0.035)
  if (height <= OZONE_PEAK - OZONE_HALF_WIDTH) return full
  if (height >= OZONE_PEAK + OZONE_HALF_WIDTH) return 0
  // inside the layer: the share of it still above
  const above = height < OZONE_PEAK ? 1 - 0.5 * ((height - (OZONE_PEAK - OZONE_HALF_WIDTH)) / OZONE_HALF_WIDTH) ** 2 : 0.5 * ((OZONE_PEAK + OZONE_HALF_WIDTH - height) / OZONE_HALF_WIDTH) ** 2
  return full * above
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
 * The column of an exponential layer of scale height H, from a height toward a
 * direction, in metres at sea-level density: the Chapman function in its
 * large-X form, √(πX/2)·e^(Xμ²/2)·erfc(μ√(X/2)), which holds the planet's
 * curvature. Closed form, so a thin dense layer (a storm's dust) is never
 * stepped over.
 */
export function chapmanColumn(height, mu, H) {
  const X = (PLANET_RADIUS + Math.max(0, height)) / H
  const h = Math.max(0, height) / H
  if (mu >= 0) return H * Math.exp(-h) * chapman(X, mu)
  // below the local horizontal: twice the column from the tangent point, less the upward half
  const s = Math.sqrt(1 - mu * mu)
  const ht = X * s - (PLANET_RADIUS / H)
  return H * (2 * Math.exp(-Math.max(0, ht)) * chapman(X * s, 0) - Math.exp(-h) * chapman(X, -mu))
}

/** exp(y²)·erfc(y) for y ≥ 0, to about 1% (a two-sided bound's mean). */
export function erfcx(y) {
  return 2 / (Math.sqrt(Math.PI) * (y + Math.sqrt(y * y + 4 / Math.PI)))
}

/** The Chapman function for a large X (radius over scale height), μ ≥ 0: √(πX/2)·erfcx(√(X/2)·μ). */
export function chapman(X, mu) {
  return Math.sqrt((Math.PI * X) / 2) * erfcx(Math.sqrt(X / 2) * mu)
}

/**
 * Density-weighted path lengths (metres at sea-level density) of molecules and
 * dust from a height toward a direction, to space. Infinity when the ground is in the way.
 * Closed form (chapmanColumn); opticalDepthsMarched is the numerical check.
 */
export function opticalDepths(height, mu) {
  const r = PLANET_RADIUS + height
  if (hitsGround(r, mu)) return [Infinity, Infinity, Infinity]
  return [chapmanColumn(height, mu, RAYLEIGH_SCALE_HEIGHT), chapmanColumn(height, mu, DUST_SCALE_HEIGHT), ozoneColumn(height, mu)]
}

/** The same, marched with steps that grow with distance: for tests. */
export function opticalDepthsMarched(height, mu, steps = 4096) {
  const r = PLANET_RADIUS + height
  if (hitsGround(r, mu)) return [Infinity, Infinity, Infinity]
  const len = toTop(r, mu)
  let m = 0
  let d = 0
  let o = 0
  for (let i = 0; i < steps; i++) {
    const a0 = len * (i / steps) ** 2
    const a1 = len * ((i + 1) / steps) ** 2
    const ds = a1 - a0
    const t = 0.5 * (a0 + a1)
    const h = Math.sqrt(r * r + t * t + 2 * r * t * mu) - PLANET_RADIUS
    const [a, b, z] = densities(h)
    m += a * ds
    d += b * ds
    o += z * ds
  }
  return [m, d, o]
}

/** Transmittance at a wavelength through the given path lengths. */
export function transmittanceAt(nm, depths, params) {
  if (!Number.isFinite(depths[0])) return 0
  const k = coefficients(nm, params)
  return Math.exp(-(k.rayleigh * depths[0] + (k.dustScatter + k.dustAbsorb) * depths[1] + k.ozone * (depths[2] ?? 0)))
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
 *   opts.second: the secondary source's radiance (state.js's diffuseField); by default
 *   the sand's bounce of the direct sun alone
 * @returns {number[]} linear sRGB radiance, cd/m² per channel
 */
export function skyRadiance(view, suns, params, { height = 0, steps = 24, second: given } = {}) {
  const k = coefficientsRGB(params)
  const ext = [0, 1, 2].map((i) => ({ m: k.rayleigh[i], d: k.dustScatter[i] + k.dustAbsorb[i], o: k.ozone[i] }))
  const r0 = PLANET_RADIUS + height
  const mu = view[1]
  const ground = hitsGround(r0, mu)
  let len
  if (ground) {
    const disc = r0 * r0 * (mu * mu - 1) + PLANET_RADIUS * PLANET_RADIUS
    len = -r0 * mu - Math.sqrt(disc)
  } else len = toTop(r0, mu)
  // steps grow with distance (t = len·(i/n)²): the near air, where a thick
  // dust load's light all comes from, is sampled finely
  const at = (i) => len * (i / steps) ** 2
  const out = [0, 0, 0]
  const second = given ?? defaultSecond(suns, params)
  const wDust = secondDust(params)
  let depthM = 0
  let depthD = 0
  let depthO = 0
  // each step integrated exactly for its own extinction (Hillaire 2020): the
  // light scattered in a step and dimmed within it is S·(1 − e^(−σΔ))/σ
  for (let i = 0; i < steps; i++) {
    const ds = at(i + 1) - at(i)
    const t = 0.5 * (at(i) + at(i + 1))
    const p = [view[0] * t, r0 + view[1] * t, view[2] * t]
    const rp = Math.hypot(p[0], p[1], p[2])
    const [a, b, z] = densities(rp - PLANET_RADIUS)
    const up = [p[0] / rp, p[1] / rp, p[2] / rp]
    const src = [0, 1, 2].map((c) => second[c] * (k.rayleigh[c] * a + wDust * k.dustScatter[c] * b))
    for (const sun of suns) {
      const muS = dot(up, sun.direction)
      const toSun = opticalDepths(rp - PLANET_RADIUS, muS)
      if (!Number.isFinite(toSun[0])) continue
      const cos = dot(view, sun.direction)
      const pr = rayleighPhase(cos)
      const pm = miePhase(cos, params.g)
      for (let c = 0; c < 3; c++) {
        const tr = Math.exp(-(ext[c].m * toSun[0] + ext[c].d * toSun[1] + ext[c].o * toSun[2]))
        src[c] += sun.rgb[c] * tr * (k.rayleigh[c] * a * pr + k.dustScatter[c] * b * pm)
      }
    }
    for (let c = 0; c < 3; c++) {
      const sigma = ext[c].m * a + ext[c].d * b + ext[c].o * z
      const toCam = Math.exp(-(ext[c].m * depthM + ext[c].d * depthD + ext[c].o * depthO))
      const within = sigma > 0 ? (1 - Math.exp(-sigma * ds)) / sigma : ds
      out[c] += toCam * src[c] * within
    }
    depthM += a * ds
    depthD += b * ds
    depthO += z * ds
  }
  return out
}
