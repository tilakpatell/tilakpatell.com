// The sandstorm as it really comes: a haboob, a wall of dust driven out ahead
// of a storm's downdraught, a few hundred metres to a kilometre and a half
// tall, sweeping over the land at 10 to 22 m/s. The storms the clock deals
// (weather.js's windows) each come as one front, the same for every player:
// where it has reached, the storm is; ahead of it the air is clear and the
// wall is seen coming. Pure; no three.js.
import { hash01 } from './clock.js'
import { STORM_CHANCE, STORM_WINDOW_H } from './weather.js'

/** How deep the front's edge is, metres: clear air to the full storm. */
export const FRONT_EDGE = 350

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * The haboob whose storm window holds an instant, or null.
 * @param {number} tSeconds the shared instant
 * @param {number|string} seed
 * @returns {null | { dir: number[], speed: number, height: number, tCross: number, tStart: number, tEnd: number, length: number }}
 *   dir: the way it travels (x, z); tCross: when its front crosses the world's origin;
 *   tStart, tEnd: the window it can be anywhere near the region (±12 km of the origin);
 *   length: how deep the storm is behind its front, metres
 */
export function haboobFront(tSeconds, seed) {
  const k = Math.floor(tSeconds / 3600 / STORM_WINDOW_H)
  if (hash01(k, `${seed}:storm`) >= STORM_CHANCE) return null
  const h = (tag) => hash01(k, `${seed}:haboob:${tag}`)
  // the outflow runs roughly with the prevailing wind, from the west-south-west
  const a = ((250 + 90 * (h('dir') - 0.5) + 180) * Math.PI) / 180
  const dir = [-Math.sin(a + Math.PI), Math.cos(a + Math.PI)]
  const speed = 10 + 12 * h('speed')
  const height = 500 + 1100 * h('height')
  const hoursLong = 1 + 2 * h('long')
  const length = speed * hoursLong * 3600
  const windowStart = k * STORM_WINDOW_H * 3600
  const tCross = windowStart + 3600 * (3 + (STORM_WINDOW_H - 8) * h('at'))
  const reach = 12000
  const tStart = tCross - reach / speed
  const tEnd = tCross + (reach + length) / speed
  if (tSeconds < tStart || tSeconds > tEnd) return null
  return { dir, speed, height, tCross, tStart, tEnd, length }
}

/**
 * A front for a proof: standing `front` metres upwind of the camera at t0, coming at it.
 * @param {{ front: number, speed?: number, height?: number }} pin
 * @param {number} t0 the instant the proof starts
 * @param {number[]} at [x, z] the camera
 * @param {number[]} dir the way it travels (x, z), unit
 */
export function frontFromPin(pin, t0, at, dir) {
  const speed = pin.speed ?? 16
  const height = pin.height ?? 1200
  const s = at[0] * dir[0] + at[1] * dir[1]
  // its front crosses the origin's line when s_front = 0: s_front(t) = speed·(t − tCross)
  const tCross = t0 - (s - pin.front) / speed
  const length = speed * 2 * 3600
  return { dir, speed, height, tCross, tStart: t0 - 3600, tEnd: t0 + 4 * 3600, length }
}

/** Where the front is at an instant, as a distance along its direction from the origin's line. */
export const frontAt = (f, t) => f.speed * (t - f.tCross)

/**
 * The storm's strength at a place and instant, 0 (clear) to 1: full behind the front for the
 * storm's depth, a sharp edge ahead, easing out at its back.
 */
export function stormHere(f, x, z, t) {
  if (!f || t < f.tStart || t > f.tEnd) return 0
  const s = x * f.dir[0] + z * f.dir[1]
  const behind = frontAt(f, t) - s
  if (behind <= 0) return 0
  return smooth(0, FRONT_EDGE, behind) * (1 - smooth(f.length - 4 * FRONT_EDGE, f.length, behind))
}
