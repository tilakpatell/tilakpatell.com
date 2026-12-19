import { DataTexture, DataUtils, HalfFloatType, NearestFilter, RGBAFormat, Vector3 } from 'three'
import { int, ivec2, positionLocal, textureLoad, uniformArray, vertexIndex } from 'three/tsl'

export const CLOTH_COLUMNS = 12
export const CLOTH_ROWS = 10
export const CONSTRAINT_ITERATIONS = 3
export const MAX_BODY_CAPSULES = 4
export const CLOTH_MODES = 8
export const PCA_BYTE_LIMIT = 64 * 1024
const MAX_TIMESTEP = 1 / 60

export function buildClothGrid(width, height, origin) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new RangeError('Invalid cape size')
  const positions = new Float32Array(CLOTH_COLUMNS * CLOTH_ROWS * 3)
  const indices = []
  const constraints = []
  for (let row = 0; row < CLOTH_ROWS; row++) {
    for (let column = 0; column < CLOTH_COLUMNS; column++) {
      const i = row * CLOTH_COLUMNS + column
      positions[i * 3] = origin.x + (column / (CLOTH_COLUMNS - 1) - 0.5) * width
      positions[i * 3 + 1] = origin.y - row / (CLOTH_ROWS - 1) * height
      positions[i * 3 + 2] = origin.z
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, 2]]) {
        if (column + dx < 0 || column + dx >= CLOTH_COLUMNS || row + dy >= CLOTH_ROWS) continue
        const j = i + dx + dy * CLOTH_COLUMNS
        const rest = Math.hypot(dx * width / (CLOTH_COLUMNS - 1), dy * height / (CLOTH_ROWS - 1))
        constraints.push({ a: i * 3, b: j * 3, rest, massA: Number(row > 0), massB: Number(row + dy > 0) })
      }
      if (row < CLOTH_ROWS - 1 && column < CLOTH_COLUMNS - 1) {
        const next = i + CLOTH_COLUMNS
        indices.push(i, next, i + 1, i + 1, next, next + 1)
      }
    }
  }
  return { positions, indices: Uint16Array.from(indices), constraints }
}

function relax(positions, { a, b, rest, massA, massB }) {
  if (!massA && !massB) return
  const dx = positions[b] - positions[a]
  const dy = positions[b + 1] - positions[a + 1]
  const dz = positions[b + 2] - positions[a + 2]
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (length < 1e-8) return
  const correction = (length - rest) / (length * (massA + massB))
  positions[a] += dx * correction * massA
  positions[a + 1] += dy * correction * massA
  positions[a + 2] += dz * correction * massA
  positions[b] -= dx * correction * massB
  positions[b + 1] -= dy * correction * massB
  positions[b + 2] -= dz * correction * massB
}

function projectCapsule(positions, i, { start, end, radius }) {
  const ax = end.x - start.x
  const ay = end.y - start.y
  const az = end.z - start.z
  const length2 = ax * ax + ay * ay + az * az
  const px = positions[i] - start.x
  const py = positions[i + 1] - start.y
  const pz = positions[i + 2] - start.z
  const t = length2 > 0 ? Math.min(1, Math.max(0, (px * ax + py * ay + pz * az) / length2)) : 0
  let x = px - ax * t
  let y = py - ay * t
  let z = pz - az * t
  let distance2 = x * x + y * y + z * z
  if (distance2 >= radius * radius) return
  if (distance2 < 1e-12) {
    // A point on the spine needs a deterministic perpendicular.
    if (length2 === 0) z = 1
    else if (Math.abs(ax) > Math.abs(az)) { x = -ay; y = ax; z = 0 }
    else { x = 0; y = -az; z = ay }
    distance2 = x * x + y * y + z * z
  }
  const factor = radius / Math.sqrt(distance2)
  positions[i] = start.x + ax * t + x * factor
  positions[i + 1] = start.y + ay * t + y * factor
  positions[i + 2] = start.z + az * t + z * factor
}

/** Metre-scaled cape. Pass current shoulder pins and body capsules in cloth-local space. */
export function createHeroCloth({ width = 1.15, height = 1.5, origin = new Vector3() } = {}) {
  const { positions, indices, constraints } = buildClothGrid(width, height, origin)
  const previous = positions.slice()
  const kick = new Vector3()
  const point = new Vector3()
  const velocity = new Vector3()
  let elapsed = MAX_TIMESTEP
  const freeStart = CLOTH_COLUMNS * 3

  // wind: an acceleration, or `(point, velocity, vertex) => acceleration` (physics/windCloth.js's aerodynamic drag needs the cloth's own motion)
  function step(dt, { wind, capsules = [], pins } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return
    if (capsules.length > MAX_BODY_CAPSULES) throw new RangeError('Too many body capsules')
    if (pins && pins.length !== freeStart) throw new RangeError('Expected one XYZ pin per column')
    if (pins) positions.set(pins, 0)
    const duration = Math.min(MAX_TIMESTEP * 4, dt)
    const substeps = Math.ceil(duration / MAX_TIMESTEP)
    const timestep = duration / substeps
    const dt2 = timestep * timestep
    for (let k = 0; k < substeps; k++) {
      const damping = Math.pow(0.985, timestep / MAX_TIMESTEP) * timestep / elapsed
      for (let i = freeStart; i < positions.length; i += 3) {
        const x = positions[i], y = positions[i + 1], z = positions[i + 2]
        const gust = typeof wind === 'function'
          ? wind(point.set(x, y, z), velocity.set(x - previous[i], y - previous[i + 1], z - previous[i + 2]).divideScalar(elapsed), i / 3)
          : wind
        positions[i] += (x - previous[i]) * damping + (gust?.x ?? 0) * dt2 + kick.x * timestep
        positions[i + 1] += (y - previous[i + 1]) * damping + ((gust?.y ?? 0) - 9.81) * dt2 + kick.y * timestep
        positions[i + 2] += (z - previous[i + 2]) * damping + (gust?.z ?? 0) * dt2 + kick.z * timestep
        previous[i] = x
        previous[i + 1] = y
        previous[i + 2] = z
      }
      kick.set(0, 0, 0)
      elapsed = timestep
      for (let iteration = 0; iteration < CONSTRAINT_ITERATIONS; iteration++) {
        for (const constraint of constraints) relax(positions, constraint)
        for (const capsule of capsules) {
          for (let i = freeStart; i < positions.length; i += 3) projectCapsule(positions, i, capsule)
        }
      }
    }
  }

  return { positions, indices, step, impulse: (velocityDelta) => kick.add(velocityDelta) }
}

/** Pack eight XYZ eigen-displacements per vertex. Vertex indices match the baked mesh. */
export function createPcaClothTexture(modes) {
  const values = modes[0]?.length
  if (modes.length !== CLOTH_MODES || !values || values % 3 !== 0 || modes.some((mode) => mode.length !== values)) {
    throw new RangeError('Expected eight equally sized PCA modes with XYZ displacements')
  }
  const vertices = values / 3
  const byteLength = CLOTH_MODES * vertices * 4 * Uint16Array.BYTES_PER_ELEMENT
  if (byteLength >= PCA_BYTE_LIMIT) throw new RangeError('PCA data exceeds the cloth budget')
  const data = new Uint16Array(byteLength / Uint16Array.BYTES_PER_ELEMENT)
  for (let vertex = 0; vertex < vertices; vertex++) {
    for (let mode = 0; mode < CLOTH_MODES; mode++) {
      const offset = (vertex * CLOTH_MODES + mode) * 4
      for (let axis = 0; axis < 3; axis++) {
        const delta = modes[mode][vertex * 3 + axis]
        if (!Number.isFinite(delta) || Math.abs(delta) > 65504) throw new RangeError('Invalid half-float displacement')
        data[offset + axis] = DataUtils.toHalfFloat(delta)
      }
    }
  }
  const texture = new DataTexture(data, CLOTH_MODES, vertices, RGBAFormat, HalfFloatType)
  texture.magFilter = texture.minFilter = NearestFilter
  texture.needsUpdate = true
  return texture
}

/** Supply PCA weights from the animation pose and wind. Update the existing array per frame. */
export function createPcaClothNode(texture, weights = Array(CLOTH_MODES).fill(0)) {
  if (weights.length !== CLOTH_MODES) throw new RangeError('Expected eight PCA weights')
  const weightNode = uniformArray(weights, 'float')
  let positionNode = positionLocal
  for (let mode = 0; mode < CLOTH_MODES; mode++) {
    const delta = textureLoad(texture, ivec2(mode, int(vertexIndex)), int(0)).xyz
    positionNode = positionNode.add(delta.mul(weightNode.element(int(mode))))
  }
  return { positionNode, weights }
}

/**
 * Deterministic desert wind + haboob gust acceleration vector for capes, cloaks and banners.
 * Keeps sheltered interior/alcove cloth calm while letting exposed ridge/dune robes billow.
 */
export function computeDesertClothWind({
  windDir = [0.94, 0.34],
  windSpeed = 8,
  haboobIntensity = 0,
  time = 0,
  phase = 0,
  sheltered = false,
  out = new Vector3(),
} = {}) {
  const len = Math.hypot(windDir[0], windDir[1]) || 1
  const dx = windDir[0] / len
  const dz = windDir[1] / len
  const shelterScale = sheltered ? 0.12 : 1.0
  const baseSpeed = Math.max(0, windSpeed) * (1 + Math.max(0, haboobIntensity) * 2.4)
  const swell = 0.72 + 0.28 * Math.sin(time * 1.45 + phase * 6.283)
  const flutter = 0.16 * Math.sin(time * 4.8 + phase * 11.3) + 0.08 * Math.cos(time * 7.9 + phase * 4.1)
  const mag = (baseSpeed * 0.55) * (swell + flutter) * shelterScale
  const crossGust = (baseSpeed * 0.14) * Math.sin(time * 2.6 + phase * 8.7) * shelterScale
  const lift = Math.max(0, mag * 0.18 + haboobIntensity * 1.4 * shelterScale)
  return out.set(dx * mag - dz * crossGust, lift, dz * mag + dx * crossGust)
}
