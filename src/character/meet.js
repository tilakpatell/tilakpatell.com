// The body meeting the solids: its capsule, seen from above as a circle of
// the body's radius, moved through a ground's solids (shapes.js). It slides
// along a wall, never passes through one, never sticks in a corner; a
// 0.9 m doorway lets it through and a 0.6 m gap does not; another body
// (a solid with `body: true`) is stepped round, not pushed through. Pure.
//
// How: the move is cut into pieces no longer than half the radius, so a
// wall (a segment, with no thickness) cannot be jumped; after each piece the
// circle is pushed out of whatever it overlaps, along the shortest way out,
// a few times over so that two walls of a corner are both answered.

import { NUMBERS } from './numbers.js'
import { closestOn } from './shapes.js'

const PASSES = 8
const MAX_NORMALS = 4

/** The record a meeting is written into, made once and handed back each frame. */
export function newMeeting() {
  return { x: 0, z: 0, hits: 0, normal: [0, 0], normals: [], touched: [], buf: [], c: [0, 0] }
}

// is `s` at the body's height: not under its step, not over its head
const met = (s, feet) => !(s.top !== undefined && s.top <= feet + NUMBERS.body.step) && !(s.bottom !== undefined && s.bottom >= feet + NUMBERS.body.height)

function note(m, s, nx, nz) {
  if (!m.touched.includes(s)) {
    m.touched.push(s)
    m.hits++
    if (m.normals.length < MAX_NORMALS) m.normals.push([nx, nz])
    if (m.hits === 1) {
      m.normal[0] = nx
      m.normal[1] = nz
    }
  }
}

// push (m.x, m.z) out of every solid it overlaps; (fx, fz) is the way it was going, for a centre on a wall
function resolve(m, radius, solids, feet, fx, fz) {
  const { buf, c } = m
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false
    const n = solids.near(m.x, m.z, radius, buf)
    for (let i = 0; i < n; i++) {
      const s = buf[i]
      if (!met(s, feet)) continue
      const d = closestOn(s, m.x, m.z, c)
      if (d >= radius - 1e-9) continue
      let vx = m.x - c[0], vz = m.z - c[1]
      const len = Math.hypot(vx, vz)
      if (len < 1e-12) {
        const f = Math.hypot(fx, fz) || 1
        vx = -fx / f
        vz = -fz / f
      } else {
        const k = d < 0 ? -1 / len : 1 / len
        vx *= k
        vz *= k
      }
      m.x += vx * (radius - d)
      m.z += vz * (radius - d)
      note(m, s, vx, vz)
      moved = true
    }
    if (!moved) return
  }
}

// a body met on the way: the share of the piece that runs into it is turned aside
function stepRound(m, radius, solids, feet, sx, sz) {
  const { buf, c } = m
  const n = solids.near(m.x, m.z, radius + 1e-3, buf)
  for (let i = 0; i < n; i++) {
    const s = buf[i]
    if (!s.body || !met(s, feet)) continue
    const d = closestOn(s, m.x, m.z, c)
    if (d > radius + 1e-3) continue
    const nx = m.x - c[0], nz = m.z - c[1], len = Math.hypot(nx, nz)
    if (len < 1e-12) continue
    const ux = nx / len, uz = nz / len
    const into = sx * ux + sz * uz
    if (into >= 0) continue
    // the tangent on the side the piece already leans to; head on, the walker's right
    let tx = -uz, tz = ux
    const lean = sx * tx + sz * tz
    if (lean < 0 || (Math.abs(lean) < 1e-9 && sx * uz - sz * ux > 0)) {
      tx = -tx
      tz = -tz
    }
    m.x += tx * -into
    m.z += tz * -into
  }
}

/**
 * Moves the body's circle from (x, z) by (dx, dz) through `solids` (the ground's
 * `solids` face), its feet at height `feet`. Writes into `m` (from newMeeting):
 * where it ends (x, z), how many solids it touched (hits) and their normals,
 * each pointing from the solid to the body. Returns `m`.
 */
export function meet(x, z, dx, dz, radius, solids, feet, m) {
  m.x = x
  m.z = z
  m.hits = 0
  m.normal[0] = 0
  m.normal[1] = 0
  m.normals.length = 0
  m.touched.length = 0
  const len = Math.hypot(dx, dz)
  const pieces = Math.max(1, Math.ceil(len / (radius / 2)))
  const sx = dx / pieces, sz = dz / pieces
  resolve(m, radius, solids, feet, dx, dz)
  for (let i = 0; i < pieces; i++) {
    m.x += sx
    m.z += sz
    stepRound(m, radius, solids, feet, sx, sz)
    resolve(m, radius, solids, feet, sx, sz)
  }
  return m
}
