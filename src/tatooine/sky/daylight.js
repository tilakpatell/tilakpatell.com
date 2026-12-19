// Sky v003 round the day. Houdini lit three settings (sunset, morning, noon);
// where no pin or shot holds the light, the suns stand where suns.js puts them
// at the world's instant, each with the light Houdini gave that sun at that
// height, and the sky, the air and the meter are the two settings either side
// of Tatoo I's elevation, mixed by it and turned round to its azimuth. Below
// the sunset setting the sunset holds while the discs sink (v003 has no night).
// Pure; no three.js.

import { skyTime } from './clock.js'
import { sunPositions } from './suns.js'
import V003 from './v003.json'

const DEG = Math.PI / 180

/** The heat shimmer by setting: noon's sun-baked ground, the morning's warming, none at sunset. */
export const SHIMMER = Object.freeze({ sunset: 0, morning: 0.35, noon: 1 })
/** The local hour each setting stands for. */
export const HOURS = Object.freeze({ morning: 8, noon: 11.5, sunset: 19.5 })

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

/** The settings' names in order of Tatoo I's elevation, lowest first. */
export function ladder(settings = V003.settings) {
  return Object.keys(settings).sort((a, b) => settings[a].suns[0].elevationDeg - settings[b].suns[0].elevationDeg)
}

/** The settings either side of Tatoo I's elevation and the upper one's weight, held at both ends. */
export function bracket(elevationDeg, settings = V003.settings) {
  const names = ladder(settings)
  const at = (n) => settings[n].suns[0].elevationDeg
  if (elevationDeg <= at(names[0])) return { a: names[0], b: names[0], w: 0 }
  for (let i = 1; i < names.length; i++) {
    const a = names[i - 1], b = names[i]
    if (elevationDeg <= at(b)) return { a, b, w: (elevationDeg - at(a)) / (at(b) - at(a)) }
  }
  const top = names[names.length - 1]
  return { a: top, b: top, w: 0 }
}

/**
 * Sun k's light at an elevation (rgb lux and lux, normal to it): Houdini's for that sun,
 * log-linear in elevation between the settings, held above the highest; below the lowest
 * the same slope runs on and the disc sinks under the horizon.
 */
export function sunLight(k, elevationDeg, settings = V003.settings) {
  const points = Object.values(settings).map((s) => s.suns[k]).sort((p, q) => p.elevationDeg - q.elevationDeg)
  const r = points[0].angularRadiusDeg
  const e = Math.max(-r, Math.min(elevationDeg, points[points.length - 1].elevationDeg))
  let i = 1
  while (i < points.length - 1 && e > points[i].elevationDeg) i++
  const p = points[i - 1], q = points[i]
  const t = (e - p.elevationDeg) / (q.elevationDeg - p.elevationDeg)
  const disc = Math.min(1, Math.max(0, (elevationDeg + r) / (2 * r)))
  const lerp = (x, y) => Math.exp(Math.log(Math.max(x, 1e-6)) * (1 - t) + Math.log(Math.max(y, 1e-6)) * t) * disc
  return { rgbLux: p.rgbLux.map((c, j) => lerp(c, q.rgbLux[j])), normalLux: lerp(p.normalLux, q.normalLux) }
}

/**
 * The light for two suns where they stand (`at`: name, direction, elevationDeg, azimuthDeg each):
 * each sun's light, the settings to mix (`mix`: name, weight, and the turn in radians, clockwise
 * from north, that brings the setting's suns round to Tatoo I's azimuth) and the meter's numbers
 * (film.meterLux).
 */
export function daylightFor(at, settings = V003.settings) {
  const { a, b, w } = bracket(at[0].elevationDeg, settings)
  const suns = at.map((p, k) => ({
    name: p.name,
    direction: p.direction,
    elevationDeg: p.elevationDeg,
    azimuthDeg: p.azimuthDeg,
    angularRadiusDeg: settings[a].suns[k].angularRadiusDeg,
    ...sunLight(k, p.elevationDeg, settings),
  }))
  const turn = (n) => wrap((at[0].azimuthDeg - settings[n].suns[0].azimuthDeg) * DEG)
  const mix = a === b ? [{ name: a, weight: 1, turn: turn(a) }] : [{ name: a, weight: 1 - w, turn: turn(a) }, { name: b, weight: w, turn: turn(b) }]
  const skyOnLevelLux = Math.exp(Math.log(settings[a].skyOnLevelLux) * (1 - w) + Math.log(settings[b].skyOnLevelLux) * w)
  const sunsOnLevelLux = suns.reduce((e, s) => e + s.normalLux * Math.max(0, s.direction[1]), 0)
  return {
    elevationDeg: at[0].elevationDeg,
    mix,
    suns,
    levelLux: skyOnLevelLux + sunsOnLevelLux,
    skyOnLevelLux,
    sunsOnLevelLux,
    meterEvComp: settings[a].meterEvComp * (1 - w) + settings[b].meterEvComp * w,
    shimmer: (SHIMMER[a] ?? 0) * (1 - w) + (SHIMMER[b] ?? 0) * w,
  }
}

/** The light at the world's instant (seconds since the epoch), the suns from the shared clock. */
export function daylightAt(tSeconds, seed = 'tatooine', settings = V003.settings) {
  const time = skyTime(tSeconds, seed)
  return { hour: time.hour, ...daylightFor(sunPositions(time), settings) }
}

/**
 * Two texture slots for the mix's keys (a setting's dome or air table): a key already in a
 * slot keeps it, a new one takes the slot the others do not hold. Returns the slots' keys
 * after and each key's slot.
 */
export function assignSlots(slots, keys) {
  const next = slots.slice()
  const at = keys.map((k) => next.indexOf(k))
  keys.forEach((k, i) => {
    if (at[i] >= 0) return
    at[i] = [0, 1].find((s) => !at.includes(s))
    next[at[i]] = k
  })
  return { slots: next, at }
}

/** A pinned setting's light as Houdini lit it, in daylightAt's shape. */
export function settingLight(name, settings = V003.settings) {
  const s = settings[name]
  return {
    hour: HOURS[name],
    elevationDeg: s.suns[0].elevationDeg,
    mix: [{ name, weight: 1, turn: 0 }],
    suns: s.suns,
    levelLux: s.levelLux,
    skyOnLevelLux: s.skyOnLevelLux,
    sunsOnLevelLux: s.sunsOnLevelLux,
    meterEvComp: s.meterEvComp,
    shimmer: SHIMMER[name] ?? 0,
  }
}
