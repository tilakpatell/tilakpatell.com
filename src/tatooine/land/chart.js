// The land's chart on the planet: the azimuthal equidistant map (the
// exponential map) round the region's anchor, 33.6 N 8.0 E, on the sphere of
// radius 5,232.5 km. A point (x, z) of the stage frame (x east, z = −north)
// is the place reached by walking hypot(x, z) metres along the great circle
// that way. The planet's directions are the site's (+Y north, longitude 0 at
// +X, 90 E at −Z), as Astra's planet map has them. Pure; the same sums as the
// site's flight chart, written again here because Tatooine imports nothing of
// the site's (the fence).

export const PLANET_R = 5232500
export const ANCHOR = { latDeg: 33.6, lonDeg: 8.0 }

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function dirOfLatLon(lat, lon) {
  const theta = ((90 - lat) / 180) * Math.PI
  const phi = ((lon + 180) / 360) * Math.PI * 2
  const s = Math.sin(theta)
  return [-Math.cos(phi) * s, Math.cos(theta), Math.sin(phi) * s]
}

export function chart(latDeg = ANCHOR.latDeg, lonDeg = ANCHOR.lonDeg, R = PLANET_R) {
  const up = dirOfLatLon(latDeg, lonDeg)
  const k = up[1]
  const north = norm([-k * up[0], 1 - k * up[1], -k * up[2]])
  const east = cross(north, up)
  return {
    R,
    up,
    east,
    north,
    /** the planet's unit direction under stage point (x, z) */
    toDir(x, z, out = [0, 0, 0]) {
      const d = Math.hypot(x, z)
      if (d === 0) {
        out[0] = up[0]; out[1] = up[1]; out[2] = up[2]
        return out
      }
      const a = x / d, b = -z / d, c = Math.cos(d / R), s = Math.sin(d / R)
      for (let q = 0; q < 3; q++) out[q] = up[q] * c + (east[q] * a + north[q] * b) * s
      const l = Math.hypot(out[0], out[1], out[2])
      out[0] /= l; out[1] /= l; out[2] /= l
      return out
    },
    /** the stage point [x, z] over a direction */
    toStage(dir) {
      const e = dot(dir, east), n = dot(dir, north)
      const side = Math.hypot(e, n)
      const angle = Math.atan2(side, dot(dir, up))
      if (side < 1e-15) return angle > 1 ? [Math.PI * R, 0] : [0, 0]
      const f = (angle * R) / side
      return [e * f, -n * f]
    },
  }
}
