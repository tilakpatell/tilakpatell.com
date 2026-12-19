import { add, closestPointOnTriangle, cross, dot, norm, parseTerrainCutouts, rayHeights, scale, subtract, TriGrid, unit } from './portalGeometry.js'

export const WAIST_M = 0.90
export const MAX_STEP_M = 0.32
export const MIN_HEADROOM_M = 1.80
export const CAPSULE_R = 0.35
export const CAPSULE_H = 1.80
export const GRID_CELL_M = 1.0

export const walkProbe = (ok, floorY, headroomM, wallClearM, reason) => ({ ok, floorY, headroomM, wallClearM, reason })

// Producer-classified collision soups, Y up, +X east, +Z south, in metres.
export class InteriorSite {
  constructor({
    id, walkableTris = [], ceilingTris = [], wallTris = [], anchorX = 0, anchorZ = 0, yawDeg = 0,
    footprintXZ = [-50, 50, -50, 50], surfaceType = 'hardpan', portals = {}, groundOffsetM = 0,
    gradeY = portals.gradeY ?? portals.surfaceY ?? 0, terrainCutouts = parseTerrainCutouts(portals),
  }) {
    Object.assign(this, { id, anchorX, anchorZ, yawDeg, footprintXZ, surfaceType, portals, groundOffsetM, gradeY, terrainCutouts })
    this.walk = new TriGrid(walkableTris, GRID_CELL_M)
    this.ceiling = new TriGrid(ceilingTris, GRID_CELL_M)
    this.wall = new TriGrid(wallTris, GRID_CELL_M, CAPSULE_R + 0.05)
    this.frame = null
  }

  inFootprint(x, z) {
    const [x0, x1, z0, z1] = this.footprintXZ
    return x0 <= x && x <= x1 && z0 <= z && z <= z1
  }

  cutoutAtXZ(x, z) {
    return this.terrainCutouts.find((cutout) => cutout.containsXZ(x, z)) ?? null
  }

  floorBelow(x, z, yFrom) {
    const hits = rayHeights(this.walk, x, z).filter((y) => y <= yFrom + 1e-6)
    return hits.length ? [hits.reduce((top, y) => Math.max(top, y), -Infinity), hits.length] : null
  }

  topmost(x, z) {
    return this.floorBelow(x, z, Infinity)?.[0] ?? null
  }

  rayDownAllTris(x, z, yFrom = 30) {
    const cast = (grid) => rayHeights(grid, x, z).filter((y) => y <= yFrom + 1e-6).sort((a, b) => b - a)
    return { walkable: cast(this.walk), ceiling: cast(this.ceiling), wall: cast(this.wall) }
  }

  ceilingAbove(x, z, yFrom) {
    const hits = rayHeights(this.ceiling, x, z).filter((y) => y > yFrom + 1e-6)
    return hits.length ? hits.reduce((bottom, y) => Math.min(bottom, y), Infinity) : null
  }

  // Sphere-stack candidate minima. Strictly keep the first sphere on equal distances.
  capsuleWallQuery(x, feetY, z, radius = CAPSULE_R, stepM = MAX_STEP_M, height = CAPSULE_H) {
    const low = feetY + stepM + radius, high = feetY + height - radius
    const count = Math.max(2, Math.ceil((high - low) / 0.10) + 1)
    const contacts = []
    for (const id of this.wall.near(x, z, radius + 0.05)) {
      const triangle = this.wall.triangle(id)
      const ys = triangle.map((p) => p[1])
      if (Math.max(...ys) < low - radius || Math.min(...ys) > high + radius) continue
      let minimum = { distance: Infinity }
      for (let i = 0; i < count; i++) {
        const p = [x, i === count - 1 ? high : low + i * ((high - low) / (count - 1)), z]
        const displacement = subtract(p, closestPointOnTriangle(p, triangle))
        const distance = norm(displacement)
        if (distance < minimum.distance) minimum = { distance, displacement, triangle }
      }
      contacts.push(minimum)
    }
    return contacts
  }

  wallClearance(x, feetY, z, radius = CAPSULE_R, stepM = MAX_STEP_M, height = CAPSULE_H) {
    const contacts = this.capsuleWallQuery(x, feetY, z, radius, stepM, height)
    return contacts.reduce((min, contact) => Math.min(min, contact.distance), Infinity) - radius
  }

  wallContactNormalXZ(x, feetY, z, { radius = CAPSULE_R, stepM = MAX_STEP_M, height = CAPSULE_H, refXZ = null } = {}) {
    const contacts = this.capsuleWallQuery(x, feetY, z, radius, stepM, height)
    if (!contacts.length) return [Infinity, null]
    const minimum = contacts.reduce((min, contact) => Math.min(min, contact.distance), Infinity)
    const clearance = minimum - radius
    const cutoff = Math.max(radius + 1e-4, minimum + 0.02)
    let sumX = 0, sumZ = 0, sumWeight = 0
    for (const { distance, displacement, triangle } of contacts) {
      if (distance > cutoff) continue
      let [nx, , nz] = displacement
      let horizontal = Math.hypot(nx, nz)
      if (horizontal <= 1e-9) {
        const [a, b, c] = triangle
        ;[nx, , nz] = cross(subtract(b, a), subtract(c, a))
        horizontal = Math.hypot(nx, nz)
        if (horizontal <= 1e-9) continue
        if (refXZ && nx * (refXZ[0] - x) + nz * (refXZ[1] - z) < 0) {
          nx = -nx
          nz = -nz
        }
      }
      const weight = Math.max(1e-5, cutoff + 1e-3 - distance)
      sumX += weight * nx / horizontal
      sumZ += weight * nz / horizontal
      sumWeight += weight
    }
    const length = Math.hypot(sumX, sumZ)
    return [clearance, sumWeight <= 0 || length < 0.15 * sumWeight || length < 1e-9 ? null : [sumX / length, sumZ / length]]
  }

  probe(x, z, feetY, { maxStep = MAX_STEP_M, checkWalls = true } = {}) {
    const hit = this.floorBelow(x, z, feetY + WAIST_M)
    if (!hit) return walkProbe(false, null, null, null, 'no-floor')
    const floorY = hit[0]
    if (floorY - feetY > maxStep + 1e-6) return walkProbe(false, floorY, null, null, `step-up ${(floorY - feetY).toFixed(3)} m`)
    if (feetY - floorY > maxStep + 1e-6) return walkProbe(false, floorY, null, null, `drop ${(feetY - floorY).toFixed(3)} m`)
    const ceiling = this.ceilingAbove(x, z, floorY + 0.02)
    const head = ceiling === null ? Infinity : ceiling - floorY
    if (head < MIN_HEADROOM_M) return walkProbe(false, floorY, head, null, `headroom ${head.toFixed(3)} m`)
    const clear = checkWalls ? this.wallClearance(x, floorY, z) : Infinity
    if (clear < 0) return walkProbe(false, floorY, head, clear, `wall ${clear.toFixed(3)} m`)
    return walkProbe(true, floorY, head, clear, 'ok')
  }

  tryWallSlide(x, z, feetY, dx, dz, { candidateFloorY = feetY } = {}) {
    const stepLength = Math.hypot(dx, dz)
    if (stepLength < 1e-9) return null
    const [, normal] = this.wallContactNormalXZ(x + dx, candidateFloorY, z + dz, { refXZ: [x, z] })
    if (!normal) return null
    const [nx, nz] = normal
    const normalMotion = dx * nx + dz * nz
    const tangentialMotion = -dx * nz + dz * nx
    const tx = normalMotion < 0 ? dx - normalMotion * nx : -tangentialMotion * nz
    const tz = normalMotion < 0 ? dz - normalMotion * nz : tangentialMotion * nx
    if (Math.hypot(tx, tz) < 1e-4) return null
    const maxMove = stepLength * 1.08 + 0.035
    for (const [tangent, bias] of [[1, 0], [1, 0.005], [1, 0.015], [1, 0.030], [0.5, 0], [0.5, 0.010]]) {
      const cx = x + tangent * tx + bias * nx, cz = z + tangent * tz + bias * nz
      const mx = cx - x, mz = cz - z
      if (mx * dx + mz * dz <= 1e-6 || Math.hypot(mx, mz) > maxMove) continue
      const result = this.probe(cx, cz, feetY)
      if (result.ok) return [cx, cz, result]
    }
    return null
  }

  bind(spec, groundRadiusM) {
    const up = unit(spec.usdWorldToECEF([this.anchorX, 0, this.anchorZ]))
    const [anchorEast] = spec.anchorBasis()
    const east = unit(subtract(anchorEast, scale(up, dot(anchorEast, up))))
    const south = cross(east, up)
    const yaw = this.yawDeg * Math.PI / 180
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    this.frame = {
      origin: scale(up, groundRadiusM + this.groundOffsetM),
      east: unit(add(scale(east, cy), scale(south, -sy))),
      up,
      south: unit(add(scale(east, sy), scale(south, cy))),
    }
  }

  get bound() {
    return this.frame !== null
  }

  localToECEF(p) {
    return add(this.frame.origin, this.localDirToECEF(p))
  }

  ecefToLocal(p) {
    const { origin, east, up, south } = this.frame
    const r = subtract(p, origin)
    return [dot(r, east), dot(r, up), dot(r, south)]
  }

  localDirToECEF([x, y, z]) {
    const { east, up, south } = this.frame
    return add(add(scale(east, x), scale(up, y)), scale(south, z))
  }

  dirToLocalXZ(d) {
    const { origin, east, up, south } = this.frame
    const du = dot(d, up)
    if (du <= 0.5) return null
    const r = subtract(scale(d, dot(origin, up) / du), origin)
    return [dot(r, east), dot(r, south)]
  }
}
