// The physics without Rapier: a small, deterministic rigid-body solver for
// when the WASM engine is not there (Node, Vitest, a browser that refuses it)
// or not up yet. Every body rolls and slides as a sphere of its contact radius
// on the land's own height and normal, with impulse contacts: restitution off
// the softer of the two, Coulomb friction that holds the contact point still
// while it can (so a ball rolls, a = 5/7 g sin θ, until the slope beats
// friction), rolling resistance from the ground and the body's own
// angularity (an angular block tips rather than rolls), and a loose bed's
// drag. Rocks are spheres, houses convex hulls (models/collide.js). Pure.
import { sphereHullContact } from '../models/collide.js'
import { G, groundDrag, surfaceOf } from './surfacePhysics.js'

const SUBSTEP = 1 / 120
const SLEEP_V = 0.06, SLEEP_W = 0.12, SLEEP_AFTER = 0.6

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** A static grid of colliders by (x, z): spheres { c, r } and hulls { planes, c, r } (c, r: a bounding sphere). */
export function createStaticGrid(cell = 16) {
  const cells = new Map()
  const key = (i, j) => `${i},${j}`
  const all = []
  return {
    all,
    add(s) {
      all.push(s)
      const r = s.r
      for (let i = Math.floor((s.c[0] - r) / cell); i <= Math.floor((s.c[0] + r) / cell); i++) {
        for (let j = Math.floor((s.c[2] - r) / cell); j <= Math.floor((s.c[2] + r) / cell); j++) {
          const k = key(i, j)
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(s)
        }
      }
      return s
    },
    near(x, z, r = 0) {
      const out = new Set()
      for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) {
        for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const s of cells.get(key(i, j)) ?? []) out.add(s)
      }
      return out
    },
  }
}

/**
 * The analytic world. `ground(x, z, out)` → [h, nx, ny, nz]; `surfaceAt(x,
 * z)` → physics id; `statics` a createStaticGrid. Bodies are plain records
 * (tatooinePhysicsWorld.js makes them) that this moves in place.
 */
export function createAnalyticBackend({ ground, surfaceAt, statics = createStaticGrid() }) {
  const bodies = new Map()
  const g4 = [0, 0, 0, 0]
  let carry = 0

  function add(b) {
    b.sleeping = b.sleeping ?? false
    b.still = 0
    bodies.set(b.id, b)
    return b
  }
  const remove = (id) => bodies.delete(id)
  const wake = (b) => {
    b.sleeping = false
    b.still = 0
  }

  // one contact: push-out done; the impulses (normal, then friction at the contact point), then the bed's drag
  function contact(b, n, mat, h, support) {
    const vn = dot(b.v, n)
    let jn = 0
    if (vn < 0) {
      const e = -vn > 0.7 ? Math.min(b.restitution, mat.restitution) : 0
      jn = -(1 + e) * vn * b.mass
      for (let k = 0; k < 3; k++) b.v[k] += (n[k] * jn) / b.mass
    }
    const cap = jn + b.mass * G * Math.max(0, support) * h
    const rc = [-n[0] * b.radius, -n[1] * b.radius, -n[2] * b.radius]
    const wr = cross(b.w, rc)
    const vc = [b.v[0] + wr[0], b.v[1] + wr[1], b.v[2] + wr[2]]
    const vcn = dot(vc, n)
    const vt = [vc[0] - n[0] * vcn, vc[1] - n[1] * vcn, vc[2] - n[2] * vcn]
    const slip = Math.hypot(vt[0], vt[1], vt[2])
    if (slip > 1e-9) {
      const k = 1 / b.mass + (b.radius * b.radius) / b.inertia
      const mu = slip < 0.05 ? Math.min(mat.muS, b.muS) : Math.min(mat.muK, b.muK)
      const jt = Math.min(slip / k, mu * cap)
      const J = vt.map((c) => (-c / slip) * jt)
      for (let q = 0; q < 3; q++) b.v[q] += J[q] / b.mass
      const tw = cross(rc, J)
      for (let q = 0; q < 3; q++) b.w[q] += tw[q] / b.inertia
    }
    return jn
  }

  // rolling resistance and the bed's drag on what moves along the ground
  function groundLoss(b, n, id, h) {
    const { rolling, sinkDrag } = groundDrag(id, { radius: b.radius, ny: n[1] })
    const vn = dot(b.v, n)
    const vt = [b.v[0] - n[0] * vn, b.v[1] - n[1] * vn, b.v[2] - n[2] * vn]
    const speed = Math.hypot(vt[0], vt[1], vt[2])
    const loss = (rolling + b.angularity * 0.5 * G * Math.max(0, n[1])) * h + sinkDrag * speed * h
    const keep = speed > 1e-9 ? Math.max(0, 1 - loss / speed) : 0
    for (let k = 0; k < 3; k++) b.v[k] = n[k] * vn + vt[k] * keep
    const wl = Math.hypot(b.w[0], b.w[1], b.w[2])
    const wKeep = wl > 1e-9 ? Math.max(0, 1 - (loss / Math.max(b.radius, 0.05)) / wl) : 0
    const wk = speed > 1e-9 ? keep : wKeep
    for (let k = 0; k < 3; k++) b.w[k] *= wk
  }

  function integrate(b, h) {
    const f = b.force
    b.v[0] += (f[0] / b.mass) * h
    b.v[1] += (f[1] / b.mass - G) * h
    b.v[2] += (f[2] / b.mass) * h
    for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * h
    // q += ½ (ω, 0) ⊗ q · h
    const [qx, qy, qz, qw] = b.q, [wx, wy, wz] = b.w
    b.q[0] += 0.5 * h * (wx * qw + wy * qz - wz * qy)
    b.q[1] += 0.5 * h * (wy * qw + wz * qx - wx * qz)
    b.q[2] += 0.5 * h * (wz * qw + wx * qy - wy * qx)
    b.q[3] += 0.5 * h * (-wx * qx - wy * qy - wz * qz)
    const ql = Math.hypot(...b.q) || 1
    for (let k = 0; k < 4; k++) b.q[k] /= ql
    b.grounded = false
    // the land
    ground(b.p[0], b.p[2], g4)
    const n = [g4[1], g4[2], g4[3]]
    const dist = (b.p[1] - g4[0]) * n[1]
    if (dist < b.radius) {
      const pen = b.radius - dist
      for (let k = 0; k < 3; k++) b.p[k] += n[k] * pen
      const id = surfaceAt(b.p[0], b.p[2])
      const mat = surfaceOf(id)
      contact(b, n, mat, h, n[1])
      groundLoss(b, n, id, h)
      b.grounded = true
      b.surface = id
    }
    // rocks and houses
    for (const s of statics.near(b.p[0], b.p[2], b.radius + 1)) {
      let hit = null
      if (s.planes) hit = sphereHullContact(b.p, b.radius, s.planes)
      else {
        const d = [b.p[0] - s.c[0], b.p[1] - s.c[1], b.p[2] - s.c[2]]
        const l = Math.hypot(d[0], d[1], d[2])
        if (l < b.radius + s.r && l > 1e-9) hit = { normal: d.map((c) => c / l), depth: b.radius + s.r - l }
      }
      if (!hit) continue
      for (let k = 0; k < 3; k++) b.p[k] += hit.normal[k] * hit.depth
      contact(b, hit.normal, surfaceOf(7), h, hit.normal[1])
      if (hit.normal[1] > 0.5) b.grounded = true
    }
  }

  // bodies on each other: equal and opposite impulses along the line between them
  function collidePairs(list) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        if (a.sleeping && b.sleeping) continue
        const d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]]
        const l = Math.hypot(d[0], d[1], d[2])
        const overlap = a.radius + b.radius - l
        if (overlap <= 0 || l < 1e-9) continue
        const n = d.map((c) => c / l)
        const ia = 1 / a.mass, ib = 1 / b.mass
        for (let k = 0; k < 3; k++) {
          a.p[k] -= n[k] * overlap * (ia / (ia + ib))
          b.p[k] += n[k] * overlap * (ib / (ia + ib))
        }
        const vrel = (b.v[0] - a.v[0]) * n[0] + (b.v[1] - a.v[1]) * n[1] + (b.v[2] - a.v[2]) * n[2]
        if (vrel >= 0) continue
        const e = Math.min(a.restitution, b.restitution)
        const imp = (-(1 + e) * vrel) / (ia + ib)
        for (let k = 0; k < 3; k++) {
          a.v[k] -= n[k] * imp * ia
          b.v[k] += n[k] * imp * ib
        }
        if (imp * ib > 0.05) wake(b)
        if (imp * ia > 0.05) wake(a)
      }
    }
  }

  function step(dt) {
    carry += Math.min(dt, 0.1)
    const list = [...bodies.values()]
    while (carry >= SUBSTEP) {
      carry -= SUBSTEP
      for (const b of list) {
        if (b.sleeping) continue
        integrate(b, SUBSTEP)
        const still = Math.hypot(...b.v) < SLEEP_V && Math.hypot(...b.w) < SLEEP_W && b.grounded
        b.still = still ? b.still + SUBSTEP : 0
        if (b.still > SLEEP_AFTER) {
          b.sleeping = true
          b.v.fill(0)
          b.w.fill(0)
        }
      }
      collidePairs(list)
    }
  }

  return {
    name: 'analytic',
    add,
    remove,
    step,
    bodies,
    statics,
    addStatic: (s) => statics.add(s),
    impulse(b, J) {
      wake(b)
      for (let k = 0; k < 3; k++) b.v[k] += J[k] / b.mass
    },
    /** Write a body's state back (a no-op here: the records are the state). */
    read: (b) => b,
    focus() {},
    dispose() {
      bodies.clear()
    },
  }
}
