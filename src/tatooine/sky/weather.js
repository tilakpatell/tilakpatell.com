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

/** A day's kind of sky: most are clear, some carry a raised haze, a few a dusty overcast. */
export const DAY_KINDS = Object.freeze([
  Object.freeze({ kind: 'clear', share: 0.62, aod: 0, absorption: 0.07 }),
  // the Lars homestead's look: an orange dust haze through the whole sky, far land gone in a few km
  Object.freeze({ kind: 'haze', share: 0.25, aod: 0.7, absorption: 0.08 }),
  // the Kenobi gully's look: flat grey-beige light with hardly a shadow, a white-out horizon
  Object.freeze({ kind: 'overcast', share: 0.13, aod: 2.4, absorption: 0.04 }),
])

/** A local day's kind of sky, the same for everyone, eased over the hours either side of midnight. */
export function dayKind(hours, seed, dayHours = 23) {
  const pick = (day) => {
    const u = hash01(day, `${seed}:day-kind`)
    let acc = 0
    for (const k of DAY_KINDS) {
      acc += k.share
      if (u < acc) return k
    }
    return DAY_KINDS[0]
  }
  const d = hours / dayHours
  const day = Math.floor(d)
  const f = d - day
  // blend toward the next day's kind over the last tenth of the night
  const today = pick(day)
  const next = pick(day + 1)
  const w = smoothstep(0.9, 1, f)
  const mix = (k) => today[k] * (1 - w) + next[k] * w
  return { kind: w < 0.5 ? today.kind : next.kind, aod: mix('aod'), absorption: mix('absorption') }
}

/**
 * The weather at an instant.
 * @param {number} tSeconds the shared instant
 * @param {number|string} seed
 * @param {{ storm?: number, kind?: string, windSpeed?: number }} [pin] a pinned storm strength, day kind and wind, for proofs
 * @returns {{ windFromDeg: number, wind: number[], windSpeed: number, storm: number, aod: number, absorption: number }}
 *   wind: the unit direction the wind blows toward (x east, z south); windSpeed in m/s at 10 m;
 *   aod and absorption: the dust's optical depth at 550 nm and its absorbed share, for the air
 */
export function weatherAt(tSeconds, seed, pin = {}) {
  const hours = tSeconds / 3600
  const day = pin.kind ? DAY_KINDS.find((k) => k.kind === pin.kind) ?? DAY_KINDS[0] : dayKind(hours, seed)
  const storm = Number.isFinite(pin.storm) ? pin.storm : stormAt(hours, seed)
  // the prevailing wind comes from the west-south-west and wanders
  const windFromDeg = (250 + 90 * (smoothNoise1(hours / 9, `${seed}:wd`) - 0.5) + 360) % 360
  const gust = smoothNoise1(hours / 5, `${seed}:ws`)
  const windSpeed = Number.isFinite(pin.windSpeed) ? pin.windSpeed : 2.5 + 8 * gust * gust + 16 * storm
  const from = (windFromDeg * Math.PI) / 180
  const wind = [-Math.sin(from), 0, Math.cos(from)]
  const haze = smoothNoise1(hours / 7, `${seed}:haze`)
  const lifted = 0.012 * Math.max(0, windSpeed - 7) ** 1.5
  const aod = 0.05 + 0.15 * haze * haze + lifted + day.aod + 3 * storm
  // a storm's coarse, iron-rich load absorbs more than fine haze
  const absorption = day.absorption + 0.03 * storm
  return { windFromDeg, wind, windSpeed, storm, aod, absorption, kind: storm > 0.5 ? 'storm' : day.kind }
}
