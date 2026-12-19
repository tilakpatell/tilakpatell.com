// A floating origin in 4096 m world cells, for distances true to the planet's
// own (Tatooine's radius is about 5,232,500 m). A float32 at that radius has a
// spacing of 0.5 m, so a vertex, a shadow texel or a physics body drawn there
// shakes; within half a cell of the origin the spacing is under 0.25 mm. The
// controller keeps the exact double-precision origin (a whole number of
// cells, so exact in float32 as well out to 2^36 m) and moves it once the
// camera is past the cell's edge by a hysteresis margin, so jitter at an edge
// does not rebase back and forth. A move tells every registered hook, in the
// order registered, by how much the world moved; the hook factories here
// shift a camera, tile roots, physics bodies and shadow cascades, each a
// contract of its own, so no other file need change to take part.
//
// Two ways to draw with it: hooks that shift what lives in the local frame
// when the origin moves (persistent), or withRebasedFrame around one draw
// (the stage-frame scene moved by -origin for the frame, then put back, as
// world/origin.js does). A shader that wants the stage frame adds the
// controller's `uniform` to positionWorld.

import * as THREE from 'three'
import { uniform } from 'three/tsl'

/** The cell, metres: a power of two, exact in float32 and float64. */
export const FLOATING_ORIGIN_CELL = 4096

/** The margin past a cell's edge, as a share of the cell, before the origin moves: it moves past cellSize * (0.5 + ratio). */
export const DEFAULT_HYSTERESIS_RATIO = 0.25

const zero = (v) => (v === 0 ? 0 : v)

const isArrayLike = (p) => Array.isArray(p) || ArrayBuffer.isView(p)

/** [x, y, z] from an array, a typed array or a { x, y, z } vector. */
function read(p) {
  if (p == null) throw new TypeError('Expected a position')
  return isArrayLike(p) ? [p[0], p[1], p[2]] : [p.x, p.y, p.z]
}

/** Write x, y, z into an array, a typed array or a { x, y, z } vector, -0 read as 0. */
function write(out, x, y, z) {
  if (isArrayLike(out)) {
    out[0] = zero(x)
    out[1] = zero(y)
    out[2] = zero(z)
  } else {
    out.x = zero(x)
    out.y = zero(y)
    out.z = zero(z)
  }
  return out
}

function checkCell(cellSize) {
  if (!(Number.isFinite(cellSize) && cellSize > 0)) throw new RangeError('Invalid floating-origin cell size')
  return cellSize
}

function checkFinite(p) {
  const v = read(p)
  if (!v.every(Number.isFinite)) throw new RangeError('Floating-origin position must be finite')
  return v
}

/** The integer cell a world position falls in (the nearest cell centre). Pure. */
export function cellCoordsFor(worldPos, cellSize = FLOATING_ORIGIN_CELL) {
  checkCell(cellSize)
  return read(worldPos).map((v) => zero(Math.round(v / cellSize)))
}

/** The centre of that cell, world metres. Pure. */
export function cellOriginFor(worldPos, cellSize = FLOATING_ORIGIN_CELL) {
  return cellCoordsFor(worldPos, cellSize).map((c) => zero(c * cellSize))
}

/** World to the frame about `origin`, in float64. */
export function worldToLocal(worldPos, origin, out = [0, 0, 0]) {
  const [x, y, z] = read(worldPos)
  const [ox, oy, oz] = read(origin)
  return write(out, x - ox, y - oy, z - oz)
}

/** The frame about `origin` back to world, in float64. */
export function localToWorld(localPos, origin, out = [0, 0, 0]) {
  const [x, y, z] = read(localPos)
  const [ox, oy, oz] = read(origin)
  return write(out, x + ox, y + oy, z + oz)
}

const bits = new DataView(new ArrayBuffer(4))

/**
 * The spacing of float32 values at |value|: the gap from it to the next float32 up.
 * 0.5 at 5,232,500 m; 2^-12 m (0.244 mm) from 2048 m to just under 4096 m.
 */
export function float32UlpAt(value) {
  const a = Math.fround(Math.abs(value))
  if (Number.isNaN(a)) return NaN
  if (a === Infinity) return Infinity
  bits.setFloat32(0, a)
  const exponent = (bits.getUint32(0) >>> 23) & 0xff
  return exponent === 0 ? 2 ** -149 : 2 ** (exponent - 150)
}

/** The value snapped to a whole number of shadow texels (exact for power-of-two texels). */
export function snapShadowTexel(value, texelSize) {
  if (!(Number.isFinite(texelSize) && texelSize > 0) || !Number.isFinite(value)) return value
  return zero(Math.round(value / texelSize) * texelSize)
}

const frozen = (v) => Object.freeze([...v])

/**
 * The floating origin.
 * @param {{ cellSize?: number, hysteresis?: number, initialWorld?: number[] | { x: number, y: number, z: number },
 *   uniformNode?: { value: THREE.Vector3 } | null }} [options]
 */
export function createFloatingOrigin({ cellSize = FLOATING_ORIGIN_CELL, hysteresis = DEFAULT_HYSTERESIS_RATIO, initialWorld = [0, 0, 0], uniformNode = null } = {}) {
  checkCell(cellSize)
  const margin = Number.isFinite(hysteresis) && hysteresis > 0 ? hysteresis : 0
  // past this many metres from the centre on any axis the origin moves; never more than one whole cell
  const limit = margin > 0 ? Math.min(cellSize * (0.5 + margin), cellSize) : cellSize / 2
  let cell = cellCoordsFor(checkFinite(initialWorld), cellSize)
  let origin = cell.map((c) => zero(c * cellSize))
  let rebaseCount = 0
  const hooks = new Map()
  const originUniform = uniformNode ?? uniform(new THREE.Vector3(origin[0], origin[1], origin[2]))
  const sync = () => originUniform.value?.set?.(origin[0], origin[1], origin[2])
  sync()

  const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]

  function moveTo(nextCell) {
    if (sameCell(nextCell, cell)) return null
    const prevOrigin = origin
    const prevCell = cell
    cell = nextCell
    origin = nextCell.map((c) => zero(c * cellSize))
    rebaseCount++
    sync()
    const event = Object.freeze({
      prevOrigin: frozen(prevOrigin),
      nextOrigin: frozen(origin),
      delta: frozen(origin.map((o, i) => zero(o - prevOrigin[i]))),
      cell: frozen(cell),
      prevCell: frozen(prevCell),
      rebaseCount,
      cellSize,
    })
    // every hook hears of the move even if one before it throws; the throw is passed on after
    const errors = []
    for (const handler of [...hooks.values()]) {
      try {
        handler(event)
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length === 1) throw errors[0]
    if (errors.length > 1) throw new AggregateError(errors, 'Floating-origin rebase hooks failed')
    return event
  }

  const result = (event, p) => ({
    rebased: Boolean(event),
    delta: event ? [...event.delta] : [0, 0, 0],
    origin: [...origin],
    cell: [...cell],
    localCamera: worldToLocal(p, origin),
    rebaseCount,
  })

  /** Move the origin if the camera (world metres) is past this cell's edge and margin. */
  function update(cameraWorldPos) {
    const p = checkFinite(cameraWorldPos)
    const target = cellCoordsFor(p, cellSize)
    const far = margin > 0
      ? p.some((v, i) => Math.abs(v - origin[i]) > limit)
      : !sameCell(target, cell)
    return result(far ? moveTo(target) : null, p)
  }

  /** Snap to the cell of a world position now, margin or not (a teleport, a cut). */
  function setOrigin(worldPos) {
    const p = checkFinite(worldPos)
    return result(moveTo(cellCoordsFor(p, cellSize)), p)
  }

  /** Call `handler(event)` on every move, after those registered before it. Returns its unsubscribe. */
  function registerHook(name, handler) {
    if (typeof handler !== 'function') throw new TypeError('A rebase hook is a function')
    hooks.delete(name)
    hooks.set(name, handler)
    return () => {
      if (hooks.get(name) === handler) hooks.delete(name)
    }
  }

  const unregisterHook = (name) => hooks.delete(name)

  /**
   * Draw with the stage-frame scene moved by -origin: `root` and `camera` shifted around
   * drawFn(), their matrices brought up to date, then put back exactly even if it throws.
   */
  function withRebasedFrame(root, camera, drawFn) {
    const [ox, oy, oz] = origin
    const rootAt = root ? [root.position.x, root.position.y, root.position.z] : null
    const cameraAt = camera ? [camera.position.x, camera.position.y, camera.position.z] : null
    try {
      if (root) {
        root.position.set(rootAt[0] - ox, rootAt[1] - oy, rootAt[2] - oz)
        root.updateMatrixWorld?.(true)
      }
      if (camera) {
        camera.position.set(cameraAt[0] - ox, cameraAt[1] - oy, cameraAt[2] - oz)
        camera.updateMatrixWorld?.(true)
      }
      return drawFn()
    } finally {
      if (camera) {
        camera.position.set(cameraAt[0], cameraAt[1], cameraAt[2])
        camera.updateMatrixWorld?.(true)
      }
      if (root) {
        root.position.set(rootAt[0], rootAt[1], rootAt[2])
        root.updateMatrixWorld?.(true)
      }
    }
  }

  return {
    get origin() { return [...origin] },
    get cell() { return [...cell] },
    get rebaseCount() { return rebaseCount },
    cellSize,
    hysteresis: margin,
    /** The origin as a TSL uniform: positionWorld.add(uniform) is the stage position. */
    uniform: originUniform,
    update,
    setOrigin,
    registerHook,
    unregisterHook,
    worldToLocal: (p, out) => worldToLocal(p, origin, out),
    localToWorld: (p, out) => localToWorld(p, origin, out),
    withRebasedFrame,
    getState: () => Object.freeze({ cellSize, hysteresis: margin, origin: frozen(origin), cell: frozen(cell), rebaseCount, hookNames: Object.freeze([...hooks.keys()]) }),
    dispose: () => hooks.clear(),
  }
}

/** Move a vector (Vector3, { x, y, z } or array) by -delta in place. */
function shiftBy(v, [dx, dy, dz]) {
  if (!v) return
  if (isArrayLike(v)) write(v, v[0] - dx, v[1] - dy, v[2] - dz)
  else write(v, v.x - dx, v.y - dy, v.z - dz)
}

// a Vector3 (or { x, y, z } / array) itself, or what controls hold as `target`
const vectorOf = (t) => (t?.isVector3 || isArrayLike(t) || typeof t?.x === 'number' ? t : t?.target ?? null)

/**
 * A camera that lives in the local frame: moved by -delta with its look target
 * (a Vector3, or controls holding `target`), and `onResetTemporal(event)` told,
 * since a temporal history (TAA, motion vectors) is wrong across the jump.
 */
export function createCameraRebaseHook(camera, { target = null, onResetTemporal = null } = {}) {
  return (event) => {
    shiftBy(camera.position, event.delta)
    shiftBy(vectorOf(target), event.delta)
    camera.updateMatrixWorld?.(true)
    onResetTemporal?.(event)
  }
}

const entriesOf = (target) => (target instanceof Map ? target.values() : target)

/**
 * Tiles in the local frame. Either one root holding stage-frame tiles (put at
 * -origin), or a Map / iterable of { object, worldOrigin } anchored tiles, each
 * put at its anchor less the origin, computed in float64 so the float32 matrix
 * gets small numbers only. Read live on each move: tiles come and go.
 */
export function createTileRootRebaseHook(target) {
  if (target == null || typeof target !== 'object') throw new TypeError('A tile root, or a Map / iterable of { object, worldOrigin }')
  const single = Boolean(target?.isObject3D || (target?.position && typeof target.position.set === 'function' && !(Symbol.iterator in target)))
  const to = [0, 0, 0]
  return ({ nextOrigin }) => {
    if (single) {
      target.position.set(zero(-nextOrigin[0]), zero(-nextOrigin[1]), zero(-nextOrigin[2]))
      target.updateMatrixWorld?.(true)
      return
    }
    for (const tile of entriesOf(target)) {
      if (!tile?.object || !tile.worldOrigin) continue
      worldToLocal(tile.worldOrigin, nextOrigin, to)
      tile.object.position.set(to[0], to[1], to[2])
      tile.object.updateMatrixWorld?.(true)
    }
  }
}

/** Move one physics body by -delta: Rapier's setTranslation without waking it, or a body record's `p`. Velocity is untouched. */
function shiftBody(body, [dx, dy, dz]) {
  if (typeof body?.setTranslation === 'function' && typeof body.translation === 'function') {
    const t = body.translation()
    body.setTranslation({ x: t.x - dx, y: t.y - dy, z: t.z - dz }, false)
  } else if (isArrayLike(body?.p)) {
    shiftBy(body.p, [dx, dy, dz])
  }
}

/**
 * The physics world's offset from the render frame, kept in float64.
 * `physicsOrigin`: where physics' zero is, world metres; `renderOrigin`: the
 * floating origin the render frame is about when this hook is made.
 * With `bodies` (an iterable, a Map of them, or a function returning one) or
 * `onShift`, physics follows the render frame on each move: every body is moved
 * by -delta (asleep stays asleep, velocities kept), physicsOrigin moves by
 * delta, and onShift({ delta, nextOrigin, physicsOrigin }) is told (to move what
 * the hook cannot reach: static colliders, heightfield chunks). Without either,
 * physics stays where it is and only the offset between the frames changes.
 */
export function createRapierRebaseHook({ onShift = null, bodies = null, physicsOrigin = [0, 0, 0], renderOrigin = [0, 0, 0] } = {}) {
  const physics = read(physicsOrigin)
  const render = read(renderOrigin)
  const follows = bodies != null || typeof onShift === 'function'
  const hook = (event) => {
    const { delta, nextOrigin } = event
    for (let i = 0; i < 3; i++) render[i] = nextOrigin[i]
    if (!follows) return
    for (let i = 0; i < 3; i++) physics[i] = zero(physics[i] + delta[i])
    const list = typeof bodies === 'function' ? bodies() : bodies
    if (list) for (const body of entriesOf(list)) shiftBody(body, delta)
    onShift?.({ delta, nextOrigin, physicsOrigin: [...physics] })
  }
  return Object.defineProperties(hook, {
    physicsOrigin: { get: () => [...physics], enumerable: true },
    renderOrigin: { get: () => [...render], enumerable: true },
    /** Render frame minus physics frame, metres: what renderToPhysics adds. */
    offset: { get: () => render.map((r, i) => zero(r - physics[i])), enumerable: true },
    // the frames' difference first (both near-grid numbers, so near exact), then the small local value
    renderToPhysics: { value: (localPos, out = [0, 0, 0]) => worldToLocal(localPos, physics.map((p, i) => p - render[i]), out) },
    physicsToRender: { value: (physPos, out = [0, 0, 0]) => worldToLocal(physPos, render.map((r, i) => r - physics[i]), out) },
  })
}

const UP = new THREE.Vector3(0, 1, 0)
const eye = new THREE.Vector3()
const look = new THREE.Vector3()
const basis = new THREE.Matrix4()
const xAxis = new THREE.Vector3()
const yAxis = new THREE.Vector3()
const zAxis = new THREE.Vector3()

/**
 * Snap a directional light's shadow camera to its texel grid: the light and its
 * target slide together across the light's view (its direction kept) until the
 * eye sits on a whole texel in light space, so the cascade does not swim.
 * Returns the world-space correction applied, [x, y, z].
 */
export function snapShadowLight(light, texelSize) {
  const target = light.target
  if (!target || !(Number.isFinite(texelSize) && texelSize > 0)) return [0, 0, 0]
  eye.copy(light.position)
  look.copy(target.position)
  if (eye.equals(look)) return [0, 0, 0]
  // the basis three.js gives the shadow camera when it looks from the light at its target
  basis.lookAt(eye, look, light.shadow?.camera?.up ?? UP)
  basis.extractBasis(xAxis, yAxis, zAxis)
  const u = eye.dot(xAxis), v = eye.dot(yAxis)
  const du = snapShadowTexel(u, texelSize) - u, dv = snapShadowTexel(v, texelSize) - v
  const fix = [xAxis.x * du + yAxis.x * dv, xAxis.y * du + yAxis.y * dv, xAxis.z * du + yAxis.z * dv]
  light.position.x += fix[0]
  light.position.y += fix[1]
  light.position.z += fix[2]
  target.position.x += fix[0]
  target.position.y += fix[1]
  target.position.z += fix[2]
  return fix.map(zero)
}

/**
 * Directional shadow lights (one, or one per cascade) in the local frame: each
 * light and its target moved by -delta (a target shared by several is moved
 * once), then snapped to its cascade's texel (texelSizes[i], the last for any
 * after), so the shadows hold still across the move. A snap slides the target
 * with its light; a target another light already slid is left where it is (so
 * that light keeps its direction), and the light sharing it is shifted, not snapped.
 */
export function createShadowCascadeRebaseHook(lights, { texelSizes = [0.125, 0.5, 2.0, 8.0] } = {}) {
  const listOf = () => {
    const l = typeof lights === 'function' ? lights() : lights
    return l?.isLight || l?.position ? [l] : [...(l ?? [])]
  }
  return ({ delta }) => {
    const moved = new Set()
    const list = listOf()
    for (const light of list) {
      for (const object of [light, light.target]) {
        if (!object || moved.has(object)) continue
        moved.add(object)
        shiftBy(object.position, delta)
      }
    }
    const snapped = new Set()
    list.forEach((light, i) => {
      if (!light.target || snapped.has(light.target)) return
      snapped.add(light.target)
      snapShadowLight(light, texelSizes[Math.min(i, texelSizes.length - 1)])
    })
    for (const light of list) {
      light.updateMatrixWorld?.(true)
      light.target?.updateMatrixWorld?.(true)
      light.shadow?.camera?.updateMatrixWorld?.(true)
    }
  }
}
