// Sand and dust that the wind lifts: the saltation layer that streams over
// the ground once the wind passes the sand's threshold, and the dust devils
// that hot, still afternoons raise. Every player gets the same devils in the
// same places, from the shared clock, the seed and the weather. Pure.
import { hash01 } from '../sky/clock.js'

/** The wind at 10 m, m/s, at which dry fine sand starts to hop (a friction speed near 0.25 m/s). */
export const SALTATION_THRESHOLD = 6.5

/**
 * How hard the sand streams, 0 (still) to 1 (a gale): Owen's form of Bagnold's
 * flux, q ∝ u³(1 − (uₜ/u)²), zero at the threshold and rising with the cube of
 * the wind, scaled to 1 at 20 m/s. `threshold`: the ground's own (physics/
 * surfacePhysics.js: 5 m/s on dune sand, more on crust and gravel), the
 * land's typical fine sand if not given.
 */
export function saltation(windSpeed, threshold = SALTATION_THRESHOLD) {
  if (!(windSpeed > threshold)) return 0
  const flux = (w) => {
    const u = w / threshold
    return u * u * u - u
  }
  return Math.min(1, flux(windSpeed) / flux(20))
}

/** The grid dust devils are dealt on, metres, and how long a slot lasts, seconds. */
export const DEVIL_CELL = 1500
export const DEVIL_SLOT_S = 600

/**
 * The dust devils near a point at an instant.
 * @param {number} tSeconds the shared instant
 * @param {number|string} seed
 * @param {{ shimmer: number }} heat from heat.js: devils need the hot layer
 * @param {{ windSpeed: number, wind: number[] }} weather from weather.js
 * @param {number[]} centre [x, z] where to look, metres
 * @param {number} [radius] how far round it, metres
 * @param {(x: number, y: number, z: number) => { vector: number[] }} [windAt] the local wind
 *   (physics/windField.js): a devil drifts the way the land turns the wind where it was born, not the region's way
 * @returns {{ x: number, z: number, radius: number, height: number, strength: number, spin: number }[]}
 */
export function dustDevils(tSeconds, seed, heat, weather, centre, radius = 4000, windAt = null) {
  // hot ground and light wind make them; a strong wind shears them apart
  const chance = 0.5 * Math.max(0, heat.shimmer - 0.3) * Math.max(0, 1 - Math.max(0, weather.windSpeed - 3) / 7)
  if (chance <= 0) return []
  const slot = Math.floor(tSeconds / DEVIL_SLOT_S)
  const devils = []
  const n = Math.ceil(radius / DEVIL_CELL)
  const ci = Math.floor(centre[0] / DEVIL_CELL)
  const cj = Math.floor(centre[1] / DEVIL_CELL)
  for (let i = ci - n; i <= ci + n; i++) {
    for (let j = cj - n; j <= cj + n; j++) {
      // the same slot of the same cell gives the same devil to everyone
      for (const s of [slot - 1, slot]) {
        const key = (i * 73856093) ^ (j * 19349663) ^ (s * 83492791)
        if (hash01(key, `${seed}:devil`) >= chance) continue
        const born = s * DEVIL_SLOT_S + DEVIL_SLOT_S * hash01(key, `${seed}:born`)
        const life = 180 + 420 * hash01(key, `${seed}:life`)
        const age = tSeconds - born
        if (age < 0 || age > life) continue
        // it drifts with the wind, a little slower: the local wind where it was born when there is one
        const bx = (i + hash01(key, `${seed}:x`)) * DEVIL_CELL, bz = (j + hash01(key, `${seed}:z`)) * DEVIL_CELL
        const local = windAt?.(bx, 10, bz)?.vector
        const drift = local ? [local[0], local[2]] : [weather.wind[0] * weather.windSpeed, weather.wind[2] * weather.windSpeed]
        const x = bx + drift[0] * 0.7 * age
        const z = bz + drift[1] * 0.7 * age
        if (Math.hypot(x - centre[0], z - centre[1]) > radius) continue
        // it spins up, holds, and dies away
        const k = age / life
        const strength = Math.min(1, k / 0.15) * Math.min(1, (1 - k) / 0.25)
        devils.push({
          x,
          z,
          radius: 3 + 12 * hash01(key, `${seed}:r`),
          height: 60 + 240 * hash01(key, `${seed}:h`),
          strength,
          spin: hash01(key, `${seed}:spin`) < 0.5 ? -1 : 1,
        })
      }
    }
  }
  return devils
}
