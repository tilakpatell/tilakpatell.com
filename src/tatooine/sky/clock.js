// Tatooine's shared clock: one instant and one seed give every player the
// same time of day, so the suns, the weather and the life agree everywhere.
// Pure; no three.js.

/** Tatooine's local day, in standard seconds (23 standard hours). */
export const TATOOINE_DAY_S = 23 * 3600

/** Local days in a Tatooine year. */
export const TATOOINE_YEAR_DAYS = 304

/** A 32-bit integer from any seed (number or string). */
export function seedInt(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (Math.floor(seed) >>> 0) ^ 0x9e3779b9
  const s = String(seed ?? '')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A hash of an integer and a seed, uniform in [0, 1). */
export function hash01(i, seed = 0) {
  let h = (Math.imul(Math.floor(i) | 0, 0x27d4eb2d) ^ seedInt(seed)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** One-dimensional smooth value noise in [0, 1), C1 continuous. */
export function smoothNoise1(x, seed = 0) {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return hash01(i, seed) * (1 - u) + hash01(i + 1, seed) * u
}

/**
 * The local time of day at an instant.
 * @param {number} tSeconds the shared instant, seconds since the Unix epoch
 * @param {number|string} seed the world's seed: it shifts the day's phase
 * @param {{ hour?: number }} [pin] a pinned hour (0..23) for proofs and shots
 * @returns {{ day: number, dayFraction: number, hour: number, yearFraction: number }}
 */
export function skyTime(tSeconds, seed, pin = {}) {
  const phase = hash01(0, seed) * TATOOINE_DAY_S
  const local = tSeconds + phase
  let day = Math.floor(local / TATOOINE_DAY_S)
  let dayFraction = local / TATOOINE_DAY_S - day
  if (Number.isFinite(pin.hour)) dayFraction = (((pin.hour / 23) % 1) + 1) % 1
  const yearFraction = (((day / TATOOINE_YEAR_DAYS) % 1) + 1) % 1
  return { day, dayFraction, hour: dayFraction * 23, yearFraction }
}
