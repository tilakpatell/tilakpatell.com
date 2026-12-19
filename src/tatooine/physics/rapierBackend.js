// The physics on Rapier (@dimforge/rapier3d 0.21), handed in by the page
// (pages/Tatooine.jsx passes the site's lib/physics/engine.js loader:
// Tatooine's import fence keeps the package itself out of src/tatooine). The
// land is loaded as heightfield chunks round the focus, each with its ground
// class's friction and restitution; the rocks round them as balls and the
// houses as convex hulls (models/collide.js's planes, cornered). Rapier has no
// rolling resistance, so each step lays one on: a torque against the spin of
// Crr·N·r (and the body's angularity), and the loose bed's drag on its skid.
import { hullVertices } from '../models/collide.js'
import { G, groundDrag, surfaceOf } from './surfacePhysics.js'

/** The heightfield's height matrix as Rapier 0.21 reads it (probed: a ramp in x lands a ball at h(x)): (n + 1)² heights, column-major, a column per x step, a row per z step. */
export function chunkHeights(heightFn, x0, z0, size, n) {
  const step = size / n
  const heights = new Float32Array((n + 1) * (n + 1))
  for (let c = 0; c <= n; c++) for (let r = 0; r <= n; r++) heights[c * (n + 1) + r] = heightFn(x0 + c * step, z0 + r * step)
  return heights
}

/**
 * @param {object} R the RAPIER namespace (lib/physics/engine.js's loadEngine())
 * @param {{ heightFn: Function, surfaceAt: Function, staticsIn?: (x0: number, z0: number, x1: number, z1: number) => object[],
 *   chunk?: number, cells?: number, reach?: number }} o
 */
export function createRapierBackend(R, { heightFn, surfaceAt, staticsIn = () => [], chunk = 64, cells = 32, reach = 1, h = 1 / 60 }) {
  const world = new R.World({ x: 0, y: -G, z: 0 })
  world.timestep = h
  const chunks = new Map()
  const bodies = new Map()
  const handles = new Map()
  let carry = 0
  const MIN = R.CoefficientCombineRule.Min

  function buildChunk(i, j) {
    const x0 = i * chunk, z0 = j * chunk
    const counts = new Array(8).fill(0)
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) counts[surfaceAt(x0 + ((a + 0.5) * chunk) / 5, z0 + ((b + 0.5) * chunk) / 5)]++
    const id = counts.indexOf(Math.max(...counts))
    const mat = surfaceOf(id)
    const desc = R.ColliderDesc.heightfield(cells, cells, chunkHeights(heightFn, x0, z0, chunk, cells), { x: chunk, y: 1, z: chunk }, R.HeightFieldFlags?.FIX_INTERNAL_EDGES)
      .setTranslation(x0 + chunk / 2, 0, z0 + chunk / 2)
      .setFriction(mat.muS)
      .setRestitution(mat.restitution)
    const colliders = [world.createCollider(desc)]
    for (const s of staticsIn(x0, z0, x0 + chunk, z0 + chunk)) {
      let d = null
      if (s.planes) {
        const v = hullVertices(s.planes)
        d = v.length >= 4 ? R.ColliderDesc.convexHull(Float32Array.from(v.flat())) : null
      } else d = R.ColliderDesc.ball(s.r).setTranslation(s.c[0], s.c[1], s.c[2])
      if (d) colliders.push(world.createCollider(d.setFriction(surfaceOf(7).muS).setRestitution(surfaceOf(7).restitution)))
    }
    chunks.set(`${i},${j}`, { colliders, id })
  }

  // A body whose land is not loaded has nothing under it: it is held where it lies (disabled, at rest)
  // and let go when its chunk comes in. The loose stones are planned wider than the chunks round the walker.
  const loadedAt = (x, z) => chunks.has(`${Math.floor(x / chunk)},${Math.floor(z / chunk)}`)
  function hold(body) {
    const t = body.translation()
    const on = loadedAt(t.x, t.z)
    if (on === body.isEnabled()) return
    if (!on) {
      body.setLinvel({ x: 0, y: 0, z: 0 }, false)
      body.setAngvel({ x: 0, y: 0, z: 0 }, false)
    }
    body.setEnabled(on)
  }

  /** Load the land and its rocks round (x, z); drop what is well behind; hold what is off the land. */
  function focus(x, z) {
    const ci = Math.floor(x / chunk), cj = Math.floor(z / chunk)
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) if (!chunks.has(`${i},${j}`)) buildChunk(i, j)
    for (const [k, c] of chunks) {
      const [i, j] = k.split(',').map(Number)
      if (Math.abs(i - ci) <= reach + 1 && Math.abs(j - cj) <= reach + 1) continue
      for (const col of c.colliders) world.removeCollider(col, false)
      chunks.delete(k)
    }
    for (const body of handles.values()) hold(body)
  }

  function add(b) {
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(b.p[0], b.p[1], b.p[2])
      .setRotation({ x: b.q[0], y: b.q[1], z: b.q[2], w: b.q[3] })
      .setLinvel(b.v[0], b.v[1], b.v[2])
      .setAngvel({ x: b.w[0], y: b.w[1], z: b.w[2] })
      .setLinearDamping(0.01)
      .setAngularDamping(0.04)
      .setCcdEnabled(true)
    if (b.sleeping) desc.setSleeping(true)
    const body = world.createRigidBody(desc)
    let cd = null
    if (b.shape === 'box') cd = R.ColliderDesc.roundCuboid(b.half[0] - 0.02, b.half[1] - 0.02, b.half[2] - 0.02, 0.02)
    else if (b.shape === 'cylinder') cd = R.ColliderDesc.cylinder(b.half[1], b.half[0])
    else if (b.hull) cd = R.ColliderDesc.convexHull(b.hull)
    cd = (cd ?? R.ColliderDesc.ball(b.radius))
      .setMass(b.mass)
      .setFriction(b.muS)
      .setFrictionCombineRule(MIN)
      .setRestitution(b.restitution)
      .setRestitutionCombineRule(MIN)
    world.createCollider(cd, body)
    hold(body)
    handles.set(b.id, body)
    bodies.set(b.id, b)
    return b
  }

  function remove(id) {
    const body = handles.get(id)
    if (body) world.removeRigidBody(body)
    handles.delete(id)
    bodies.delete(id)
  }

  // the ground's part Rapier leaves out: rolling resistance and the bed's drag
  function groundLosses(b, body) {
    const t = body.translation()
    const clear = t.y - b.radius - heightFn(t.x, t.z)
    b.grounded = clear < 0.15
    if (!b.grounded) return
    const id = surfaceAt(t.x, t.z)
    b.surface = id
    const { rolling, sinkDrag } = groundDrag(id, { radius: b.radius })
    const w = body.angvel(), v = body.linvel()
    const wl = Math.hypot(w.x, w.y, w.z)
    if (wl > 1e-4) {
      const tau = Math.min((rolling * b.mass + b.angularity * 0.5 * b.mass * G) * b.radius, (b.inertia * wl) / h)
      body.addTorque({ x: (-w.x / wl) * tau, y: (-w.y / wl) * tau, z: (-w.z / wl) * tau }, false)
    }
    const k = Math.min(sinkDrag * b.mass, b.mass / h)
    body.addForce({ x: -v.x * k, y: 0, z: -v.z * k }, false)
  }

  function read(b) {
    const body = handles.get(b.id)
    if (!body) return b
    const t = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel()
    b.p[0] = t.x; b.p[1] = t.y; b.p[2] = t.z
    b.q[0] = q.x; b.q[1] = q.y; b.q[2] = q.z; b.q[3] = q.w
    b.v[0] = v.x; b.v[1] = v.y; b.v[2] = v.z
    b.w[0] = w.x; b.w[1] = w.y; b.w[2] = w.z
    b.sleeping = body.isSleeping() || !body.isEnabled()
    return b
  }

  function step(dt) {
    carry += Math.min(dt, 0.1)
    while (carry >= h) {
      carry -= h
      for (const [id, body] of handles) {
        if (body.isSleeping() || !body.isEnabled()) continue
        const b = bodies.get(id)
        body.resetForces(false)
        body.resetTorques(false)
        if (b.force[0] || b.force[1] || b.force[2]) body.addForce({ x: b.force[0], y: b.force[1], z: b.force[2] }, false)
        groundLosses(b, body)
      }
      world.step()
    }
    for (const b of bodies.values()) read(b)
  }

  return {
    name: 'rapier',
    version: R.version?.() ?? '0.21',
    add,
    remove,
    step,
    read,
    focus,
    bodies,
    get chunks() {
      return chunks.size
    },
    impulse(b, J) {
      handles.get(b.id)?.applyImpulse({ x: J[0], y: J[1], z: J[2] }, true)
    },
    wake(b) {
      handles.get(b.id)?.wakeUp()
    },
    dispose() {
      world.free()
      chunks.clear()
      handles.clear()
      bodies.clear()
    },
  }
}
