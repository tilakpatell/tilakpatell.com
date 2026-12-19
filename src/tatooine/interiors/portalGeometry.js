// Site-local XZ rays and capsule contact, matching interior_oracle.py.
export const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (v) => Math.hypot(v[0], v[1], v[2])
export const unit = (v) => scale(v, 1 / norm(v))
export const clamp01 = (x) => Math.max(0, Math.min(1, x))

function segmentDistanceXZ(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az
  const len2 = dx * dx + dz * dz
  const t = len2 <= 1e-18 ? 0 : clamp01(((x - ax) * dx + (z - az) * dz) / len2)
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz))
}

export function pointInPolygonXZ(x, z, polygon) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i], [xj, zj] = polygon[j]
    if (segmentDistanceXZ(x, z, polygon[j], polygon[i]) <= 1e-9) return true
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside
  }
  return polygon.length >= 3 && inside
}

function centroid(polygon, [xmin, xmax, zmin, zmax]) {
  if (polygon.length === 0) return [0, 0]
  let area2 = 0, x = 0, z = 0
  for (let i = 0; i < polygon.length; i++) {
    const [a, b] = polygon[i], [c, d] = polygon[(i + 1) % polygon.length]
    const term = a * d - b * c
    area2 += term
    x += (a + c) * term
    z += (b + d) * term
  }
  const center = Math.abs(area2) > 1e-12
    ? [x / (3 * area2), z / (3 * area2)]
    : [0, 1].map((axis) => polygon.reduce((total, p) => total + p[axis], 0) / polygon.length)
  if (polygon.length < 3 || pointInPolygonXZ(...center, polygon)) return center
  // A concave outline can have its centroid outside. Find the deepest interior sample.
  let best = center, bestDistance = -1
  for (let ix = 1; ix < 16; ix++) {
    for (let iz = 1; iz < 16; iz++) {
      const x = xmin + (xmax - xmin) * ix / 16
      const z = zmin + (zmax - zmin) * iz / 16
      if (!pointInPolygonXZ(x, z, polygon)) continue
      const distance = Math.min(...polygon.map((p, i) => segmentDistanceXZ(x, z, p, polygon[(i + 1) % polygon.length])))
      if (distance > bestDistance) {
        best = [x, z]
        bestDistance = distance
      }
    }
  }
  return best
}

export class TerrainCutout {
  constructor(id, polygonXZ, depthM = null) {
    this.id = id
    this.polygonXZ = polygonXZ.map(([x, z]) => [Number(x), Number(z)])
    this.depthM = depthM
    const xs = this.polygonXZ.map((p) => p[0])
    const zs = this.polygonXZ.map((p) => p[1])
    this.bboxXZ = xs.length ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : [0, 0, 0, 0]
    this.centroidXZ = centroid(this.polygonXZ, this.bboxXZ)
  }

  containsXZ(x, z) {
    const [x0, x1, z0, z1] = this.bboxXZ
    return this.polygonXZ.length >= 3 && x >= x0 - 1e-9 && x <= x1 + 1e-9
      && z >= z0 - 1e-9 && z <= z1 + 1e-9 && pointInPolygonXZ(x, z, this.polygonXZ)
  }
}

function parseCutout(id, item) {
  let polygon = item?.polygonXZ
  if (!polygon?.length && item?.centerXZ && item.radiusM != null) {
    const [x, z] = item.centerXZ
    polygon = Array.from({ length: 32 }, (_, i) => {
      const angle = Math.PI * 2 * i / 32
      return [Number(x) + item.radiusM * Math.cos(angle), Number(z) + item.radiusM * Math.sin(angle)]
    })
  }
  return polygon?.length >= 3 && new TerrainCutout(String(id), polygon, item.depthM == null ? null : Number(item.depthM))
}

export function parseTerrainCutouts(portals) {
  const current = (Array.isArray(portals?.terrainCutouts) ? portals.terrainCutouts : [])
    .map((item, i) => parseCutout(item?.id ?? `cutout_${i}`, item)).filter(Boolean)
  if (current.length) return current
  return Object.entries(portals?.surfaceCutoutPortalsXZ ?? {}).map(([id, item]) => parseCutout(id, item)).filter(Boolean)
}

// Ericson, Real-Time Collision Detection §5.1.5, in the same vertex/edge order as Python.
export function closestPointOnTriangle(p, [a, b, c]) {
  const ab = subtract(b, a), ac = subtract(c, a), ap = subtract(p, a)
  const d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return a
  const bp = subtract(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return b
  const vc = d1 * d4 - d3 * d2
  const ratio = (numerator, denominator) => Math.abs(denominator) > 1e-18 ? numerator / denominator : 0
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, scale(ab, ratio(d1, d1 - d3)))
  const cp = subtract(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return c
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, scale(ac, ratio(d2, d2 - d6)))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 >= d3 && d5 >= d6) return add(b, scale(subtract(c, b), ratio(d4 - d3, d4 - d3 + d5 - d6)))
  const total = va + vb + vc
  const den = Math.abs(total) > 1e-18 ? total : 1
  return add(add(a, scale(ab, vb / den)), scale(ac, vc / den))
}

function rayXZ(x, z, [a, b, c]) {
  const abx = b[0] - a[0], abz = b[2] - a[2], acx = c[0] - a[0], acz = c[2] - a[2]
  const ax = x - a[0], az = z - a[2]
  const den = abx * acz - acx * abz
  if (Math.abs(den) <= 1e-12) return null
  const u = (ax * acz - acx * az) / den
  const v = (abx * az - ax * abz) / den
  if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) return null
  return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
}

export function rayHeights(grid, x, z) {
  return grid.near(x, z).map((i) => rayXZ(x, z, grid.triangle(i))).filter((y) => y !== null)
}

export class TriGrid {
  constructor(triangles, cell, pad = 0) {
    this.data = ArrayBuffer.isView(triangles) ? triangles : Float64Array.from(triangles.flat(2))
    if (this.data.length % 9) throw new RangeError('Triangle soup must contain nine coordinates per triangle')
    this.cell = cell
    this.cells = new Map()
    const data = this.data
    for (let i = 0; i < data.length; i += 9) {
      const xmin = Math.min(data[i], data[i + 3], data[i + 6]) - pad
      const xmax = Math.max(data[i], data[i + 3], data[i + 6]) + pad
      const zmin = Math.min(data[i + 2], data[i + 5], data[i + 8]) - pad
      const zmax = Math.max(data[i + 2], data[i + 5], data[i + 8]) + pad
      for (let ix = Math.floor(xmin / cell); ix <= Math.floor(xmax / cell); ix++) {
        for (let iz = Math.floor(zmin / cell); iz <= Math.floor(zmax / cell); iz++) {
          const key = `${ix},${iz}`
          const list = this.cells.get(key)
          if (list) list.push(i)
          else this.cells.set(key, [i])
        }
      }
    }
  }

  triangle(i) {
    const a = this.data
    return [[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]]
  }

  near(x, z, radius = 0) {
    const cell = this.cell
    const cells = []
    for (let ix = Math.floor((x - radius) / cell); ix <= Math.floor((x + radius) / cell); ix++) {
      for (let iz = Math.floor((z - radius) / cell); iz <= Math.floor((z + radius) / cell); iz++) {
        const list = this.cells.get(`${ix},${iz}`)
        if (list) cells.push(list)
      }
    }
    if (cells.length < 2) return cells[0] ?? []
    const unique = new Set()
    for (const list of cells) for (const i of list) unique.add(i)
    return [...unique].sort((a, b) => a - b)
  }
}
