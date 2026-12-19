import { add, cross, dot, norm, parseTerrainCutouts, scale, subtract, unit } from './portalGeometry.js'

export const PORTAL_DISTANCE_M = 45
export const PORTAL_REENTER_M = 40
export const SUBTERRANEAN_DEPTH_M = 2.5
export const PORTAL_THRESHOLD_MARGIN_M = 0.45
const WORLD_UP = [0, 1, 0]
const EPSILON = 1e-6

function distanceToBox(eye, { minXYZ: lo, maxXYZ: hi }) {
  return Math.hypot(...eye.map((value, axis) => Math.max(lo[axis] - value, value - hi[axis], 0)))
}

function roomInPlanes({ minXYZ: lo, maxXYZ: hi }, planes) {
  return planes.every(({ normal, constant }) => dot(normal, normal.map((n, i) => n >= 0 ? hi[i] : lo[i])) + constant >= -EPSILON)
}

function clipPolygon(points, { normal, constant }) {
  const clipped = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    const da = dot(normal, a) + constant, db = dot(normal, b) + constant
    if (da >= -EPSILON) clipped.push(a)
    if ((da >= -EPSILON) !== (db >= -EPSILON)) clipped.push(add(a, scale(subtract(b, a), da / (da - db))))
  }
  return clipped
}

function doorwayCorners({ centerXYZ: center, normal, widthM, heightM }) {
  const horizontal = cross(WORLD_UP, normal)
  const half = norm(horizontal) > EPSILON ? scale(unit(horizontal), widthM * 0.5) : [widthM * 0.5, 0, 0]
  const rise = Math.abs(normal[1]) > 0.9 ? [0, 0, heightM] : [0, heightM, 0]
  const left = subtract(center, half), right = add(center, half)
  return [left, right, add(right, rise), add(left, rise)]
}

function aperturePlanes(eye, aperture) {
  const center = scale(aperture.reduce(add, [0, 0, 0]), 1 / aperture.length)
  return aperture.flatMap((corner, i) => {
    const normal = cross(subtract(corner, eye), subtract(aperture[(i + 1) % aperture.length], eye))
    const length = norm(normal)
    if (length < EPSILON) return []
    const sign = dot(normal, subtract(center, eye)) < 0 ? -1 : 1
    const inward = scale(normal, sign / length)
    return [{ normal: inward, constant: -dot(inward, eye) }]
  })
}

function roomVolume(room) {
  return room.maxXYZ.reduce((volume, max, i) => volume * (max - room.minXYZ[i]), 1)
}

// The author marks outdoor rooms implicitly with their grade-level approach
// names. Callers can pass their own exterior room set for other world exports.
const defaultExterior = (id, room) => room.exterior || /^(exterior_|dune_boarding_apron)/.test(id)

export function createPortalCuller({ rooms = {}, doorways = [], terrainCutouts = [], gradeY = 0, exteriorRooms } = {}) {
  const entries = Object.entries(rooms)
  const outdoor = new Set(exteriorRooms ?? entries.filter(([id, room]) => defaultExterior(id, room)).map(([id]) => id))
  const doors = new Map()
  const virtualExterior = new Set()
  const connect = (door, corners) => {
    for (const id of [door.from, door.to]) {
      if (!Object.hasOwn(rooms, id) && /exterior|apron|street|ramp|yard/.test(id)) virtualExterior.add(id)
      if (!doors.has(id)) doors.set(id, [])
      doors.get(id).push({ door, corners })
    }
  }
  const openDoorways = []
  for (const door of doorways) {
    if (!door.from || !door.to || !door.centerXYZ || !door.normal || !(door.widthM > 0 && door.heightM > 0)) continue
    connect(door, doorwayCorners(door))
    if (door.state !== 'CLOSED' && door.state !== 'SEALED') openDoorways.push(door)
  }
  for (const cutout of parseTerrainCutouts({ terrainCutouts })) {
    const [x0, x1, z0, z1] = cutout.bboxXZ
    for (const [id, { minXYZ: lo, maxXYZ: hi, floorY = lo[1] }] of entries) {
      if (floorY >= gradeY || lo[0] >= x1 || hi[0] <= x0 || lo[2] >= z1 || hi[2] <= z0) continue
      // Fan triangles handle concave apertures without opening their bounding box.
      for (let i = 0; i < cutout.polygonXZ.length; i++) {
        const p = cutout.polygonXZ[i], q = cutout.polygonXZ[(i + 1) % cutout.polygonXZ.length]
        const center = cutout.centroidXZ
        const midpoint = [(p[0] + q[0] + center[0]) / 3, (p[1] + q[1] + center[1]) / 3]
        if (!cutout.containsXZ(...midpoint)) continue
        connect({ from: 'exterior_cutouts', to: id, state: 'OPEN' }, [center, p, q].map(([x, z]) => [x, gradeY, z]))
      }
    }
  }
  let active = false
  return {
    update(eye, frustum = []) {
      const distance = entries.reduce((d, [, box]) => Math.min(d, distanceToBox(eye, box)), Infinity)
      active = distance <= (active ? PORTAL_DISTANCE_M : PORTAL_REENTER_M)
      const visibleRooms = new Set()
      if (!active) return { active, distance, visibleRooms, exteriorVisible: true }
      const inside = entries.filter(([, box]) => distanceToBox(eye, box) === 0)
        .sort((a, b) => roomVolume(a[1]) - roomVolume(b[1]))[0]?.[0]
      const exteriorStarts = [...virtualExterior, ...outdoor]
      let exteriorVisible = !inside || outdoor.has(inside) || eye[1] >= gradeY - SUBTERRANEAN_DEPTH_M
      const starts = inside ? [inside] : exteriorStarts
      const visit = (id, planes, path) => {
        if (path.has(id)) return
        if (!Object.hasOwn(rooms, id)) {
          if (path.size > 0 && virtualExterior.has(id)) exteriorVisible = true
        } else {
          if (path.size > 0 && !roomInPlanes(rooms[id], planes)) return
          visibleRooms.add(id)
          if (outdoor.has(id)) exteriorVisible = true
        }
        const nextPath = new Set(path).add(id)
        for (const { door, corners } of doors.get(id) ?? []) {
          const next = door.from === id ? door.to : door.from
          if (nextPath.has(next) || door.state === 'CLOSED' || door.state === 'SEALED') continue
          const aperture = planes.reduce((polygon, plane) => polygon.length ? clipPolygon(polygon, plane) : polygon, corners)
          if (aperture.length >= 3) visit(next, [...planes, ...aperturePlanes(eye, aperture)], nextPath)
        }
      }
      for (const id of starts) visit(id, frustum, new Set())
      // Anti-flicker portal threshold straddle guard: while the eye crosses within
      // PORTAL_THRESHOLD_MARGIN_M of an open doorway plane, keep both adjacent rooms
      // (and exterior when connected) visible so zero 1-frame black/cutout pops occur.
      let straddlingDoorway = null
      for (const door of openDoorways) {
        const dPlane = Math.abs(dot(subtract(eye, door.centerXYZ), unit(door.normal)))
        const offset = subtract(eye, door.centerXYZ)
        const dCenter = norm(offset)
        const maxLateral = Math.hypot(door.widthM * 0.5, door.heightM) + PORTAL_THRESHOLD_MARGIN_M
        if (dPlane <= PORTAL_THRESHOLD_MARGIN_M && dCenter <= maxLateral) {
          straddlingDoorway = door
          for (const side of [door.from, door.to]) {
            if (Object.hasOwn(rooms, side)) visibleRooms.add(side)
            if (outdoor.has(side) || virtualExterior.has(side)) exteriorVisible = true
          }
        }
      }
      return { active, distance, visibleRooms, exteriorVisible, straddlingDoorway }
    },
  }
}

// Bind only portal-owned objects. Hosts include room meshes, lamps and probe
// volumes in rooms and the terrain, far scenery and CSM lights in exterior.
export function applyPortalVisibility({ visibleRooms, exteriorVisible }, { rooms = {}, exterior = [] }) {
  for (const [id, objects] of Object.entries(rooms)) {
    for (const object of objects) object.visible = visibleRooms.has(id)
  }
  for (const object of exterior) object.visible = exteriorVisible
}
