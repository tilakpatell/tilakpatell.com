import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from 'three'
import { texture, uniform, vec2 } from 'three/tsl'
import { pointInPolygonXZ } from './portalGeometry.js'

export const CUTOUT_RESOLUTION = 256
export const CUTOUT_RANGE_M = 512

// The raster is conservative: every texel intersected by a polygon edge is
// included. The missing terrain collar is at most one texel beyond the outline.
function segmentIntersectsRectangle([ax, az], [bx, bz], x0, z0, x1, z1) {
  let near = 0, far = 1
  for (const [a, d, lo, hi] of [[ax, bx - ax, x0, x1], [az, bz - az, z0, z1]]) {
    if (d === 0) {
      if (a < lo || a > hi) return false
      continue
    }
    const start = (lo - a) / d, end = (hi - a) / d
    near = Math.max(near, Math.min(start, end))
    far = Math.min(far, Math.max(start, end))
    if (near > far) return false
  }
  return true
}

export function rasterizeTerrainCutouts(cutouts) {
  const polygons = cutouts.map((cutout) => cutout.polygonXZ ?? cutout).filter((p) => p.length >= 3)
  if (!polygons.length) return null
  const vertices = polygons.flat()
  const xs = vertices.map(([x]) => x), zs = vertices.map((p) => p[1])
  const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const [x0, x1, z0, z1] = bounds
  if (!bounds.every(Number.isFinite) || x0 >= x1 || z0 >= z1) throw new RangeError('Invalid terrain cutout bounds')
  const size = CUTOUT_RESOLUTION
  const dx = (x1 - x0) / size, dz = (z1 - z0) / size
  const data = new Uint8Array(size * size)
  for (const polygon of polygons) {
    const edges = polygon.map((p, i) => [p, polygon[(i + 1) % polygon.length]])
    const px = polygon.map((p) => p[0]), pz = polygon.map((p) => p[1])
    const ix0 = Math.max(0, Math.floor((Math.min(...px) - x0) / dx) - 1)
    const ix1 = Math.min(size - 1, Math.ceil((Math.max(...px) - x0) / dx))
    const iz0 = Math.max(0, Math.floor((Math.min(...pz) - z0) / dz) - 1)
    const iz1 = Math.min(size - 1, Math.ceil((Math.max(...pz) - z0) / dz))
    for (let iz = iz0; iz <= iz1; iz++) {
      const z = z0 + iz * dz
      for (let ix = ix0; ix <= ix1; ix++) {
        const x = x0 + ix * dx
        if (data[ix + iz * size]) continue
        if (pointInPolygonXZ(x + dx * 0.5, z + dz * 0.5, polygon)
          || edges.some(([a, b]) => segmentIntersectsRectangle(a, b, x, z, x + dx, z + dz))) data[ix + iz * size] = 255
      }
    }
  }
  const map = new DataTexture(data, size, size, RedFormat, UnsignedByteType)
  map.name = 'tatooine-terrain-cutouts'
  map.minFilter = map.magFilter = NearestFilter
  map.generateMipmaps = false
  map.needsUpdate = true
  return { map, bounds, enabled: uniform(1) }
}

export function sampleTerrainCutout({ map, bounds }, x, z) {
  const [x0, x1, z0, z1] = bounds
  if (x < x0 || x > x1 || z < z0 || z > z1) return false
  const { data, width: n } = map.image
  const ix = Math.min(n - 1, Math.floor(n * (x - x0) / (x1 - x0)))
  const iz = Math.min(n - 1, Math.floor(n * (z - z0) / (z1 - z0)))
  return data[ix + iz * n] > 0
}

export function terrainCutoutNode(mask, positionXZ) {
  const [x0, x1, z0, z1] = mask.bounds
  const uv = positionXZ.sub(vec2(x0, z0)).div(vec2(x1 - x0, z1 - z0))
  const inside = uv.x.greaterThanEqual(0).and(uv.x.lessThanEqual(1))
    .and(uv.y.greaterThanEqual(0)).and(uv.y.lessThanEqual(1))
  return mask.enabled.greaterThan(0.5).and(inside).and(texture(mask.map, uv).r.greaterThan(0.5))
}

// NodeMaterial evaluates maskNode as a fragment discard and retains any prior mask.
export function applyTerrainCutoutNode(material, mask, positionXZ) {
  for (const entry of Array.isArray(mask) ? mask : [mask]) {
    if (!entry) continue
    const keep = terrainCutoutNode(entry, positionXZ).not()
    material.maskNode = material.maskNode ? material.maskNode.and(keep) : keep
  }
  return material
}
