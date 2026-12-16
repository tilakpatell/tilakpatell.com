// Tatooine's three moons, Ghomrassen, Guermessa and Chenini: where each is on
// the shared clock, its phase from the suns' angle, and the light it gives.
// Each rides near the suns' daily path and slips a full turn behind them every
// synodic month, so its phase and its rising move through the days. Pure.
import { TATOOINE_DAY_S } from './clock.js'
import { direction, LATITUDE_DEG, SUNS, TILT_DEG } from './suns.js'

const DEG = Math.PI / 180

/** The moons: angular radius, synodic month in local days, geometric albedo, and the tilt of its path. */
export const MOONS = Object.freeze([
  Object.freeze({ name: 'Ghomrassen', angularRadiusDeg: 0.3, monthDays: 23.7, albedo: 0.14, inclinationDeg: 4, phase0: 0.15 }),
  Object.freeze({ name: 'Guermessa', angularRadiusDeg: 0.17, monthDays: 9.3, albedo: 0.32, inclinationDeg: 7, phase0: 0.55 }),
  Object.freeze({ name: 'Chenini', angularRadiusDeg: 0.11, monthDays: 41.2, albedo: 0.22, inclinationDeg: 2, phase0: 0.8 }),
])

/** A Lambert sphere's brightness at a phase angle, 1 at full. */
export const lambertPhase = (alpha) => (Math.sin(alpha) + (Math.PI - alpha) * Math.cos(alpha)) / Math.PI

/**
 * Each moon at an instant.
 * @param {number} tSeconds the shared instant
 * @param {{ dayFraction: number, yearFraction: number }} time from skyTime
 * @returns {{ name: string, direction: number[], angularRadius: number, phaseAngle: number,
 *   illumination: number, illuminanceLux: number, albedo: number }[]}
 *   illumination: the lit share of the disc; illuminanceLux: what the moon sheds, above the air
 */
export function moonPositions(tSeconds, time, where = {}) {
  const lat = (where.latitudeDeg ?? LATITUDE_DEG) * DEG
  const sunDec = Math.asin(Math.sin(TILT_DEG * DEG) * Math.sin(2 * Math.PI * time.yearFraction))
  const sunHour = 2 * Math.PI * (time.dayFraction - 0.5)
  const sunLux = SUNS.reduce((e, s) => e + s.illuminanceLux, 0)
  const sunDir = direction(lat, sunDec, sunHour)
  const days = tSeconds / TATOOINE_DAY_S
  return MOONS.map((m) => {
    const lag = 2 * Math.PI * ((((days / m.monthDays + m.phase0) % 1) + 1) % 1)
    const node = 2 * Math.PI * (days / (m.monthDays * 6.1))
    const dec = sunDec + m.inclinationDeg * DEG * Math.sin(lag + node)
    const dir = direction(lat, dec, sunHour - lag)
    // phase angle: the sun–moon–observer angle, π less the elongation
    const elongation = Math.acos(Math.max(-1, Math.min(1, dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2])))
    const phaseAngle = Math.PI - elongation
    const rho = m.angularRadiusDeg * DEG
    // a Lambert sphere: E = (2/3)·A·ρ²·E_sun·Φ(α)
    const illuminanceLux = (2 / 3) * m.albedo * rho * rho * sunLux * lambertPhase(phaseAngle)
    return {
      name: m.name,
      direction: dir,
      elevationDeg: Math.asin(Math.max(-1, Math.min(1, dir[1]))) / DEG,
      angularRadius: rho,
      phaseAngle,
      illumination: (1 + Math.cos(phaseAngle)) / 2,
      illuminanceLux,
      albedo: m.albedo,
    }
  })
}
