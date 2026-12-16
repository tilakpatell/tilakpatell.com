// Tatooine's night sky: a star catalogue made from the world's seed, with the
// count of stars by magnitude a real naked-eye sky has (about 20 brighter than
// magnitude 1, 9,000 to magnitude 6.5), colours from their temperatures, and
// the whole sky turning about the planet's pole once a sidereal day. Pure.
import { hash01, TATOOINE_DAY_S, TATOOINE_YEAR_DAYS } from './clock.js'
import { LATITUDE_DEG } from './suns.js'

/** The faintest star drawn, and how many stars are that bright or brighter. */
export const FAINTEST = 6.5
export const COUNT = 9000

/** log10 of the number of stars brighter than a magnitude (a fit to the real sky). */
export const brighterThan = (m) => 10 ** (0.6 + 0.5 * m)

/** A star's illuminance at the top of the air, lux, from its visual magnitude. */
export const starLux = (m) => 2.54e-6 * 10 ** (-0.4 * m)

/**
 * The catalogue: unit directions on the celestial sphere (z toward the pole),
 * magnitudes and temperatures.
 * @param {number|string} seed
 * @returns {{ dir: number[], magnitude: number, temperatureK: number }[]}
 */
export function starCatalogue(seed, count = COUNT) {
  const total = brighterThan(FAINTEST)
  const stars = []
  for (let i = 0; i < count; i++) {
    const u = (i + hash01(i, `${seed}:mag`)) / count
    const magnitude = Math.max(-1.4, (Math.log10(u * total) - 0.6) / 0.5)
    const z = 2 * hash01(i, `${seed}:z`) - 1
    const phi = 2 * Math.PI * hash01(i, `${seed}:phi`)
    const r = Math.sqrt(1 - z * z)
    // most naked-eye stars are K and G giants and A and B dwarfs: 3,500 to 25,000 K, weighted to 4,500–7,500
    const t = hash01(i, `${seed}:t`)
    const temperatureK = t < 0.15 ? 3400 + 1100 * (t / 0.15) : t < 0.8 ? 4500 + 3000 * ((t - 0.15) / 0.65) : 7500 + 17500 * ((t - 0.8) / 0.2) ** 2
    stars.push({ dir: [r * Math.cos(phi), r * Math.sin(phi), z], magnitude, temperatureK })
  }
  return stars
}

/**
 * The rotation from the celestial sphere to the world (+x east, +y up, −z north)
 * at a time: the pole stands at the latitude's height in the north, and the sky
 * turns once a sidereal day (one solar day less a year's worth of turn).
 * @returns {number[]} a 3×3 matrix, row-major
 */
export function skyRotation(tSeconds, latitudeDeg = LATITUDE_DEG) {
  const sidereal = TATOOINE_DAY_S * (TATOOINE_YEAR_DAYS / (TATOOINE_YEAR_DAYS + 1))
  // the sky turns westward, as the suns go
  const theta = (-2 * Math.PI * tSeconds) / sidereal
  const lat = (latitudeDeg * Math.PI) / 180
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  // turn about the pole (celestial z), then tilt the pole up to the latitude toward the north
  // celestial x,y,z → local east, north, up: x → east, y → up·cos + north·sin ... (pole along z)
  const sl = Math.sin(lat)
  const cl = Math.cos(lat)
  // spin about the pole, then stand the pole at the latitude's height in the north;
  // rows are the world's x (east), y (up) and z (south), right-handed
  const rows = [
    [-c, s, 0],
    [s * cl, c * cl, sl],
    [s * sl, c * sl, -cl],
  ]
  return rows.flat()
}

/** A celestial direction in the world at a time. */
export function toWorld(dir, m) {
  return [0, 1, 2].map((r) => m[3 * r] * dir[0] + m[3 * r + 1] * dir[1] + m[3 * r + 2] * dir[2])
}
