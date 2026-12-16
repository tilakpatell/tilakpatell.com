// Tatooine's weather from the shared clock and seed: the wind, the dust in
// the air and the sandstorms. Every player computes the same weather at the
// same instant, so no one has to send it. Pure; no three.js.
import { hash01, smoothNoise1 } from './clock.js'

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Storms are looked for in windows of this many hours, at most one a window. */
export const STORM_WINDOW_H = 30
export const STORM_CHANCE = 0.15

/** A storm's strength (0..1) at an hour, and its window. */
export function stormAt(hours, seed) {
  const k = Math.floor(hours / STORM_WINDOW_H)
  if (hash01(k, `${seed}:storm`) >= STORM_CHANCE) return 0
  const length = 3 + 5 * hash01(k, `${seed}:storm-len`)
  const start = k * STORM_WINDOW_H + (STORM_WINDOW_H - length - 2) * hash01(k, `${seed}:storm-at`) + 1
  const ramp = 1
  return smoothstep(start, start + ramp, hours) * (1 - smoothstep(start + length - ramp, start + length, hours))
}

/**
 * The weather at an instant.
 * @param {number} tSeconds the shared instant
 * @param {number|string} seed
 * @param {{ storm?: number }} [pin] a pinned storm strength, for proofs
 * @returns {{ windFromDeg: number, wind: number[], windSpeed: number, storm: number, aod: number, absorption: number }}
 *   wind: the unit direction the wind blows toward (x east, z south); windSpeed in m/s at 10 m;
 *   aod and absorption: the dust's optical depth at 550 nm and its absorbed share, for the air
 */
export function weatherAt(tSeconds, seed, pin = {}) {
  const hours = tSeconds / 3600
  const storm = Number.isFinite(pin.storm) ? pin.storm : stormAt(hours, seed)
  // the prevailing wind comes from the west-south-west and wanders
  const windFromDeg = (250 + 90 * (smoothNoise1(hours / 9, `${seed}:wd`) - 0.5) + 360) % 360
  const gust = smoothNoise1(hours / 5, `${seed}:ws`)
  const windSpeed = 2.5 + 8 * gust * gust + 16 * storm
  const from = (windFromDeg * Math.PI) / 180
  const wind = [-Math.sin(from), 0, Math.cos(from)]
  const haze = smoothNoise1(hours / 7, `${seed}:haze`)
  const lifted = 0.012 * Math.max(0, windSpeed - 7) ** 1.5
  const aod = 0.05 + 0.15 * haze * haze + lifted + 14 * storm
  // a storm's coarse, iron-rich load absorbs more than fine haze
  const absorption = 0.07 + 0.18 * storm
  return { windFromDeg, wind, windSpeed, storm, aod, absorption }
}
