// The whole sky at an instant: one call gives every player the same suns,
// their colours and strength at the ground, the air's dust, the weather and
// the camera's exposure. The three.js side (light.js) only draws this. Pure.
import { skyTime } from './clock.js'
import { sunPositions } from './suns.js'
import { moonPositions } from './moons.js'
import { haboobFront, stormHere } from './haboob.js'
import { weatherAt } from './weather.js'
import { airParams, diffuseField, opticalDepths, skyRadiance, transmittanceAt } from './air.js'
import { blackbodyColor, filteredSun, luminance } from './spectrum.js'
import { ev100FromIlluminance, ev100FromLuminance } from './exposure.js'

/** Moonlight's colour temperature: the suns' light reddened a little by the moons' rock. */
const MOONLIGHT_K = 4800

/** Each sun's colour above the air, unit luminance (cached: it never changes). */
const TOA = new Map()
const toaColor = (k) => TOA.get(k) ?? TOA.set(k, blackbodyColor(k)).get(k)

/**
 * The ground's albedo round the landing, linear sRGB: the land lane's pale pan and hardpan
 * (about 0.56/0.50/0.41, a mean near 0.49, after the owner's reference pictures), which the
 * meter, the sand's bounce and the far ground below the horizon all use.
 */
export const SAND_ALBEDO = Object.freeze([0.56, 0.5, 0.41])

/** The sky's illuminance on level ground, linear sRGB lux, from a few samples of its radiance. */
function skyIlluminance(suns, air, second) {
  const sum = [0, 0, 0]
  let n = 0
  for (const elev of [12, 40, 70]) {
    for (let a = 0; a < 360; a += 90) {
      const e = (elev * Math.PI) / 180
      const z = (a * Math.PI) / 180
      const v = [Math.cos(e) * Math.sin(z), Math.sin(e), -Math.cos(e) * Math.cos(z)]
      // weight by cos for the irradiance, sin(e) here, over a band of the hemisphere
      const l = skyRadiance(v, suns, air, { steps: 16, second })
      for (let c = 0; c < 3; c++) sum[c] += l[c] * Math.sin(e) * Math.cos(e)
      n++
    }
  }
  // the mean of L·sinE·cosE over the hemisphere's elevations, times 2π·(π/2), integrates L·cos over it
  return sum.map((x) => (x / n) * Math.PI * Math.PI)
}

/**
 * The sky at an instant.
 * @param {number} tSeconds the shared instant (seconds since the Unix epoch)
 * @param {number|string} seed the world's seed
 * @param {{ hour?: number, storm?: number, kind?: string, at?: number[], haboob?: object }} [pin]
 *   pinned time of day, storm and day kind, for proofs; at: [x, z] where the storm is read
 *   (the camera), from the haboob's front (haboob.js); haboob: a front to use instead of the seed's
 */
export function tatooineSky(tSeconds, seed, pin = {}) {
  const time = skyTime(tSeconds, seed, pin)
  // a storm comes as a haboob's front: where it has reached (pin.at, the camera), the storm is
  const haboob = pin.haboob ?? haboobFront(tSeconds, seed)
  const storm = Number.isFinite(pin.storm) ? pin.storm : pin.at ? stormHere(haboob, pin.at[0], pin.at[1], tSeconds) : undefined
  const weather = weatherAt(tSeconds, seed, { ...pin, storm })
  const air = airParams({ aod: weather.aod, absorption: weather.absorption })
  const suns = sunPositions(time).map((s) => {
    const top = toaColor(s.temperatureK)
    const depths = opticalDepths(0, s.direction[1])
    const f = filteredSun(s.temperatureK, (nm) => transmittanceAt(nm, depths, air))
    return {
      ...s,
      // above the air, for the sky's scattering
      rgb: top.map((c) => c * s.illuminanceLux),
      // at the ground, for the light and its shadow
      color: f.color,
      illuminance: s.illuminanceLux * f.fraction,
    }
  })
  // the moons: sunlight off grey rock, a little warmer than the suns' blend
  const moons = moonPositions(tSeconds, time).map((m) => {
    const depths = opticalDepths(0, m.direction[1])
    const f = filteredSun(MOONLIGHT_K, (nm) => transmittanceAt(nm, depths, air))
    return { ...m, rgb: toaColor(MOONLIGHT_K).map((c) => c * m.illuminanceLux), color: f.color, illuminance: m.illuminanceLux * f.fraction }
  })
  // everything that lights the air: two suns and three moons
  const sources = [...suns, ...moons]
  const directRgb = [0, 1, 2].map((c) => sources.reduce((e, s) => e + s.color[c] * s.illuminance * Math.max(0, s.direction[1]), 0))
  // the diffuse field in two passes: the sky lit by the suns and their bounce, then by its own light too
  const first = skyIlluminance(sources, air, undefined)
  const second = diffuseField(first, directRgb, SAND_ALBEDO)
  const skyRgb = skyIlluminance(sources, air, second)
  const direct = luminance(directRgb)
  const sky = luminance(skyRgb)
  return {
    time,
    weather,
    air,
    suns,
    moons,
    haboob,
    second,
    illuminance: { direct, sky, total: direct + sky, skyRgb, directRgb },
    ev100: ev100FromIlluminance(direct + sky),
  }
}

/** Local hours worth shooting on a day: noon, a low sun, and the binary sunset. */
export function keyHours(day = 0, yearFraction = 0) {
  const at = (f) => sunPositions({ dayFraction: f, day, yearFraction })
  // Tatoo II a degree above the horizon, Tatoo I a few above it: the films' shot
  let setTwo = null
  for (let f = 0.55; f < 0.95 && setTwo === null; f += 1 / (23 * 600)) if (at(f)[1].elevationDeg < 1) setTwo = f
  let low = null
  for (let f = 0.55; f < 0.95 && low === null; f += 1 / (23 * 120)) if (at(f)[0].elevationDeg < 12) low = f
  return {
    noon: 11.5,
    lowSun: low * 23,
    binarySunset: setTwo * 23,
  }
}

/**
 * What a camera's meter reads looking along a direction: the mean luminance of
 * the sky and sand in a cone round it, as an averaging (reflected) meter does.
 * Looking into a low sun's sky it exposes for that sky, as the films' binary
 * sunset is exposed, and the dunes go to silhouette.
 * @param {ReturnType<typeof tatooineSky>} sky
 * @param {number[]} forward the camera's unit forward direction
 * @param {number[]} [sand] the sand's albedo, linear
 */
export function meterView(sky, forward, sand = SAND_ALBEDO) {
  const sandL = luminance(sand) / Math.PI * sky.illuminance.total
  const f = forward
  // two axes across the forward direction
  const side = Math.hypot(f[0], f[2]) > 1e-3 ? [-f[2], 0, f[0]].map((v) => v / Math.hypot(f[0], f[2])) : [1, 0, 0]
  const up = [f[1] * side[2] - f[2] * side[1], f[2] * side[0] - f[0] * side[2], f[0] * side[1] - f[1] * side[0]]
  let sum = 0
  let n = 0
  for (const [a, b] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.25], [0, -0.25], [0.6, 0.2], [-0.6, 0.2], [0.3, -0.4], [-0.3, -0.4]]) {
    const d = [0, 1, 2].map((i) => f[i] + a * side[i] + b * up[i])
    const l = Math.hypot(...d)
    const v = d.map((x) => x / l)
    sum += v[1] > 0 ? luminance(skyRadiance(v, [...sky.suns, ...sky.moons], sky.air, { steps: 16, second: sky.second })) : sandL
    n++
  }
  return ev100FromLuminance(sum / n)
}

/** The moments a proof shoots, by name, each on a clear day with no storm. */
export const PROOF_PINS = Object.freeze(['noon', 'low', 'sunset', 'night', 'storm', 'gale'])

/**
 * A pin for tatooineSky (and createTatooineLight's `pin`) by name: the day's own noon, low sun
 * or binary sunset (the suns' separation changes by the day), or midnight, always clear; or a
 * clear afternoon with a haboob's front 2 km off and coming (`front`, stood by light.js); or a
 * gale under a low sun (15 m/s), the crests smoking.
 * @param {'noon'|'low'|'sunset'|'night'|'storm'|'gale'} name
 * @param {number} tSeconds the instant being shot
 * @param {number|string} seed
 * @returns {{ hour: number, storm?: number, kind: string, front?: number, windSpeed?: number }}
 */
export function proofPin(name, tSeconds, seed) {
  const t = skyTime(tSeconds, seed)
  const k = keyHours(t.day, t.yearFraction)
  const hour = { noon: k.noon, low: k.lowSun, sunset: k.binarySunset, night: 0.5, storm: 15, gale: k.lowSun }[name]
  if (hour === undefined) throw new Error(`proofPin: one of ${PROOF_PINS.join(', ')}, not ${name}`)
  // a storm arriving: a haboob's front 2 km upwind of the camera, coming at it (light.js stands it)
  if (name === 'storm') return { hour, kind: 'clear', front: 2000 }
  // a gale with no storm: the crests smoke, the sand streams, under a low sun
  if (name === 'gale') return { hour, storm: 0, kind: 'clear', windSpeed: 15 }
  return { hour, storm: 0, kind: 'clear' }
}
