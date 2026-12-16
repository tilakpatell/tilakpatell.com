// Tatoo I and Tatoo II: where each stands in the sky at a local time.
// A close binary seen from a planet: both ride nearly the same daily path,
// a few degrees apart, Tatoo II leading so it sets first. Pure; no three.js.
// Directions are in the world's frame: +x east, +y up, -z north.

const DEG = Math.PI / 180

/** The two suns, as the films show them: a larger yellow-white star and a smaller orange one. */
export const SUNS = Object.freeze([
  Object.freeze({
    name: 'Tatoo I',
    temperatureK: 5900, // a G star, a little cooler than ours: yellow-white
    angularRadiusDeg: 0.33, // a touch larger in the sky than our sun
    illuminanceLux: 118000, // above the air
  }),
  Object.freeze({
    name: 'Tatoo II',
    temperatureK: 4600, // a K star: orange
    angularRadiusDeg: 0.24,
    illuminanceLux: 36000,
  }),
])

/** The landing region's latitude and the planet's axial tilt. */
export const LATITUDE_DEG = 24
export const TILT_DEG = 12

/** The suns' apparent separation on a given local day, in degrees (1.6 to 3.6). */
export function separationDeg(day) {
  return 2.6 + 1.0 * Math.sin((2 * Math.PI * day) / 37 + 0.7)
}

/** Position angle of Tatoo II from Tatoo I, measured from the daily path toward the pole. */
const POSITION_ANGLE_DEG = 28

/** A direction on the sky from a declination and an hour angle, at a latitude (radians). */
export function direction(latRad, decRad, hourRad) {
  const east = -Math.cos(decRad) * Math.sin(hourRad)
  const north = Math.cos(latRad) * Math.sin(decRad) - Math.sin(latRad) * Math.cos(decRad) * Math.cos(hourRad)
  const up = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourRad)
  return [east, up, -north]
}

function describe(sun, dir) {
  const elevation = Math.asin(Math.max(-1, Math.min(1, dir[1])))
  // azimuth from north, clockwise toward east
  const azimuth = (Math.atan2(dir[0], -dir[2]) + 2 * Math.PI) % (2 * Math.PI)
  return {
    ...sun,
    direction: dir,
    elevationDeg: elevation / DEG,
    azimuthDeg: azimuth / DEG,
    angularRadius: sun.angularRadiusDeg * DEG,
  }
}

/**
 * Both suns' directions at a local time.
 * @param {{ dayFraction: number, day: number, yearFraction: number }} time from `skyTime`
 * @param {{ latitudeDeg?: number }} [where]
 */
export function sunPositions(time, where = {}) {
  const lat = (where.latitudeDeg ?? LATITUDE_DEG) * DEG
  const dec = Math.asin(Math.sin(TILT_DEG * DEG) * Math.sin(2 * Math.PI * time.yearFraction))
  const hour = 2 * Math.PI * (time.dayFraction - 0.5)
  const sep = separationDeg(time.day) * DEG
  const pa = POSITION_ANGLE_DEG * DEG
  const dec2 = dec + sep * Math.sin(pa)
  // Tatoo II leads along the path: a larger hour angle, so it sets first
  const hour2 = hour + (sep * Math.cos(pa)) / Math.cos(dec)
  return [
    describe(SUNS[0], direction(lat, dec, hour)),
    describe(SUNS[1], direction(lat, dec2, hour2)),
  ]
}
