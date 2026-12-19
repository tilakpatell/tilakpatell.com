// The sand-moving wind near the ground, as the land, its rocks and its sand
// read it: the region's prevailing wind (tat-planet's planet/wind.json, v3:
// from 250°, toward 70°, a west-south-west wind carrying sand east-north-east),
// turned by the ground it crosses. Pure; no three.js. air/windNode.js is the
// same sums in TSL for the materials.
//
// Frames: bearings are degrees clockwise from true north. The stage frame is
// x east, z south (north = -z). A planet tile's wind stream (the v003 loose
// tile's w.png, and the .t3tile v4 `wind` stream) carries east and north
// components as bytes, (v + 1) / 2, as the land lane's wind.png.

/** The region's wind (planet/wind.json v3, `region`). Speeds in m/s at 10 m. */
export const REGION_WIND = Object.freeze({
  fromDeg: 250,
  towardDeg: 70,
  speed: 8,
  gusts: 14,
  sandMovesAbove: 5,
  variesDeg: 25,
})

const RAD = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** A bearing as a unit vector in the stage frame, [x east, z south]. */
export const bearingXZ = (deg) => [Math.sin(deg * RAD), -Math.cos(deg * RAD)]

/** Where the region's wind and its sand go, [x, z] (toward 70°: east-north-east). */
export const WIND_TOWARD = Object.freeze(bearingXZ(REGION_WIND.towardDeg))

/**
 * How the ground turns the wind. Where the ground slopes, part of the wind's
 * push up or down the fall line is turned along the contour: air is
 * channelled along a canyon and parted round a mesa rather than climbing it
 * (the steering the land lane's wind.png carries along the scarps). `slope`
 * is the gradient's magnitude (rise over run) over which the turning grows,
 * and `share` the most of the fall-line push it removes.
 */
export const STEER = Object.freeze({ slope: Object.freeze([0.12, 0.9]), share: 0.75 })

/**
 * The wind turned by the ground: `wind` a unit [x, z], (gx, gz) the height's
 * gradient (dh/dx, dh/dz). Returns a unit [x, z].
 */
export function steerWind(wind, gx, gz, steer = STEER) {
  const m = Math.hypot(gx, gz)
  if (m < 1e-6) return [wind[0], wind[1]]
  const ux = gx / m, uz = gz / m
  const along = wind[0] * ux + wind[1] * uz
  const s = smoothstep(steer.slope[0], steer.slope[1], m) * steer.share
  const x = wind[0] - ux * along * s, z = wind[1] - uz * along * s
  const l = Math.hypot(x, z)
  return l > 1e-6 ? [x / l, z / l] : [wind[0], wind[1]]
}

/** A wind component (-1..1) as a byte, (v + 1) / 2 of 255, and back. */
export const windByte = (v) => Math.round((clamp(v, -1, 1) + 1) * 127.5)
export const byteWind = (b) => b / 127.5 - 1

/**
 * A wind from its east and north bytes, as a unit stage [x, z], or null where
 * the bytes hold no direction (a calm, or a tile with no wind written).
 */
export function windFromBytes(east, north) {
  const e = byteWind(east), n = byteWind(north)
  const l = Math.hypot(e, n)
  return l < 0.08 ? null : [e / l, -n / l]
}

/** A unit stage [x, z] wind as its east and north bytes. */
export const bytesFromWind = ([x, z]) => [windByte(x), windByte(-z)]

/**
 * Wind shadow: how far a point lies in the lee of ground upwind of it, 0..1.
 * Behind a crest the wind separates and its sand settles where the ground
 * upwind stands above a line falling at the shadow angle (Werner's 15°, as
 * the bake's dunes.js). `heightAt(x, z)`; `reach` the distances looked
 * upwind, metres.
 */
export const SHADOW_DEG = 15
export function windShadow(heightAt, x, z, wind = WIND_TOWARD, reach = [3, 8, 20]) {
  const h = heightAt(x, z)
  const tan = Math.tan(SHADOW_DEG * RAD)
  let lee = 0
  for (const d of reach) {
    const rise = heightAt(x - wind[0] * d, z - wind[1] * d) - h
    lee = Math.max(lee, smoothstep(0, 0.6, rise / d - tan))
  }
  return lee
}

/**
 * How much a surface faces into the wind, -1..1: 1 for a face square to the
 * wind's source (the worn, sand-blasted side of a rock), -1 for its lee.
 * (nx, nz): the surface normal's level part.
 */
export function windward(nx, nz, wind = WIND_TOWARD) {
  const l = Math.hypot(nx, nz)
  return l < 1e-6 ? 0 : -(nx * wind[0] + nz * wind[1]) / l
}
