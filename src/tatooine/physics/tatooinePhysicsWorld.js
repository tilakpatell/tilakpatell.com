// Tatooine's physics: real gravity (9.81 m/s²), the land as chunked
// heightfields, the rocks and houses as solid 3D colliders, and bodies that
// tumble: boulders, scree, the town's cargo drums. On Rapier when the page
// hands it in (rapierBackend.js), on the deterministic analytic solver until
// then or without it (analyticBodies.js); the switch keeps every body where
// it is. Each frame the local wind (windField.js) drags on every body, a
// storm's gusts wake what they can move, and the Force shoves what it is
// aimed at. Walkers keep to the ground's own friction, sink, repose and grip
// (surfacePhysics.js); speeders hover over it. Pure; no three.js.
import { pushOut } from '../models/collide.js'
import { createAnalyticBackend, createStaticGrid } from './analyticBodies.js'
import { createRapierBackend } from './rapierBackend.js'
import { G, kickUp, reposeSlide, slideAngle, slopeOf, surfaceOf, walkerPace } from './surfacePhysics.js'
import { AIR_DENSITY } from './windField.js'

/**
 * What each kind of body is made of: density (kg/m³) or mass, how angular it
 * is (0 a ball, 1 a block: how much it would rather tip than roll), its own
 * friction and bounce, and its drag coefficient. Sandstone 2.2–2.4 t/m³; an
 * empty steel drum about 20 kg; a rough stone's Cd near 0.8, a drum's 1.
 */
export const BODY_KINDS = Object.freeze({
  boulder: Object.freeze({ shape: 'sphere', density: 2300, fill: 0.55, angularity: 0.55, muS: 0.85, muK: 0.7, restitution: 0.45, cd: 0.8 }),
  debris: Object.freeze({ shape: 'sphere', density: 2300, fill: 0.5, angularity: 0.75, muS: 0.85, muK: 0.7, restitution: 0.35, cd: 0.9 }),
  crate: Object.freeze({ shape: 'cylinder', mass: 21, angularity: 0.12, muS: 0.5, muK: 0.4, restitution: 0.3, cd: 1 }),
})

let nextId = 1

/**
 * A body record, the one state both solvers move. `spec`: kind, position p,
 * size (a rock's width, metres; a drum is 0.9 m), optional rotation q,
 * velocity v, hull (Float32Array of corner points for Rapier), sleeping.
 */
export function makeBody({ kind = 'boulder', p, size = 1, q = [0, 0, 0, 1], v = [0, 0, 0], w = [0, 0, 0], hull = null, sleeping = false, variant = 0 }) {
  const k = BODY_KINDS[kind] ?? BODY_KINDS.boulder
  const b = { id: nextId++, kind, variant, shape: k.shape, size, p: [...p], q: [...q], v: [...v], w: [...w], force: [0, 0, 0], sleeping, grounded: false, surface: 0, hull }
  if (k.shape === 'cylinder') {
    b.half = [size / 2, size / 2, size / 2]
    b.radius = size * 0.56
    b.mass = k.mass
    b.inertia = (b.mass * (3 * (size / 2) ** 2 + size * size)) / 12
    b.area = size * size
  } else {
    // a rock one `size` wide and ROCK_ASPECT tall (ecology/desertGeology.js) rolls on about this sphere
    b.radius = size * 0.42
    b.mass = k.density * k.fill * (4 / 3) * Math.PI * (size / 2) ** 3
    b.inertia = 0.4 * b.mass * b.radius * b.radius
    b.area = Math.PI * b.radius * b.radius
  }
  Object.assign(b, { angularity: k.angularity, muS: k.muS, muK: k.muK, restitution: k.restitution, cd: k.cd })
  return b
}

/** The wind's drag on a body, newtons: ½ ρ Cd A |u − v| (u − v). */
export function dragForce(wind, v, area, cd, out = [0, 0, 0]) {
  const rx = wind[0] - v[0], ry = wind[1] - v[1], rz = wind[2] - v[2]
  const k = 0.5 * AIR_DENSITY * cd * area * Math.hypot(rx, ry, rz)
  out[0] = k * rx
  out[1] = k * ry
  out[2] = k * rz
  return out
}

/** The steady push (N) that would set a resting body going on flat ground: it slides past μs m g, a round one rolls past (Crr + angularity/2) m g. */
export const holdForce = (b, surfaceId) => {
  const s = surfaceOf(surfaceId)
  return b.mass * G * Math.min(Math.min(s.muS, b.muS), s.rolling + b.angularity * 0.5)
}

/**
 * Aerodynamic cloth (cast/clothSim.js's wind callback): a sheet takes the
 * pressure of the wind across it, a = ½ ρ Cd (u·n)|u·n| n / μ, with u the
 * wind relative to the cloth, n its normal there and μ its mass per square
 * metre (canvas 0.3 kg/m²), plus a little skin friction along it, and the
 * flutter of the wake it sheds.
 * @param {(x: number, y: number, z: number) => { vector: number[] }} windAt
 * @param {Float32Array} normals the cloth's vertex normals, refreshed each frame
 */
export function clothWind(windAt, normals, { cd = 1.2, arealMass = 0.3, skin = 0.02, time = () => 0 } = {}) {
  const w = {}
  const a = { x: 0, y: 0, z: 0 }
  return (p, vel, vertex) => {
    windAt(p.x, p.y, p.z, w)
    const flutter = 1 + 0.28 * Math.sin(time() * 9.3 + vertex * 0.71 + p.x * 1.3) * Math.sin(time() * 5.1 + vertex * 0.37)
    const ux = w.vector[0] * flutter - vel.x, uy = w.vector[1] * flutter - vel.y, uz = w.vector[2] * flutter - vel.z
    const nx = normals[vertex * 3], ny = normals[vertex * 3 + 1], nz = normals[vertex * 3 + 2]
    const un = ux * nx + uy * ny + uz * nz
    const press = (0.5 * AIR_DENSITY * cd * un * Math.abs(un)) / arealMass
    const fric = (0.5 * AIR_DENSITY * skin * Math.hypot(ux, uy, uz)) / arealMass
    a.x = press * nx + fric * ux
    a.y = press * ny + fric * uy
    a.z = press * nz + fric * uz
    return a
  }
}

/** A walker's jump, m/s off firm ground (about a 0.75 m rise); loose sand gives under the push. */
export const JUMP_SPEED = 3.85

/**
 * The physics world.
 * @param {{ ground: (x: number, z: number, out?: number[]) => number[], heightFn?: Function,
 *   surfaceAt: (x: number, z: number) => number, wind?: { at: Function } | null, rapier?: object | null }} o
 *   ground → [h, nx, ny, nz]; rapier: the RAPIER namespace, if the page has it now
 */
export function createTatooinePhysicsWorld({ ground, heightFn = (x, z) => ground(x, z)[0], surfaceAt, wind = null, rapier = null, chunk = 64, cells = 48 }) {
  const statics = createStaticGrid()
  const staticsIn = (x0, z0, x1, z1) => [...statics.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2)].filter((s) => s.c[0] >= x0 && s.c[0] < x1 && s.c[2] >= z0 && s.c[2] < z1)
  let backend = rapier ? createRapierBackend(rapier, { heightFn, surfaceAt, staticsIn, chunk, cells }) : createAnalyticBackend({ ground, surfaceAt, statics })
  const records = new Map()
  const g4 = [0, 0, 0, 0]
  const w = {}
  let focusAt = [0, 0]
  let lastWarning = null

  function addBody(spec) {
    const b = spec.id ? spec : makeBody(spec)
    records.set(b.id, b)
    backend.add(b)
    return b
  }
  function removeBody(id) {
    records.delete(id)
    backend.remove(id)
  }

  /** Swap onto Rapier, every body carried over as it is now. */
  function useRapier(R) {
    if (backend.name === 'rapier') return backend
    try {
      const next = createRapierBackend(R, { heightFn, surfaceAt, staticsIn, chunk, cells })
      next.focus(focusAt[0], focusAt[1])
      for (const b of records.values()) next.add(b)
      backend.dispose()
      backend = next
    } catch (e) {
      lastWarning = e?.message ?? String(e)
    }
    return backend
  }

  /** A rock { x, y, z, r } or a house's hull { planes } that bodies and walkers hit. */
  function addStatic(s) {
    const st = s.planes ? { planes: s.planes, c: s.c, r: s.r } : { c: [s.x, s.y, s.z], r: s.r }
    statics.add(st)
    return st
  }

  /** Step: the wind's pull on each body, the storm waking what it can shift, the solver, a fixed 1/60 or 1/120 s at a time. */
  function step(dt, focus = focusAt) {
    focusAt = focus
    backend.focus(focus[0], focus[1])
    for (const b of records.values()) {
      if (!wind) {
        b.force.fill(0)
        continue
      }
      wind.at(b.p[0], b.p[1], b.p[2], w)
      dragForce(w.vector, b.v, b.area, b.cd, b.force)
      if (b.sleeping && Math.hypot(b.force[0], b.force[2]) > holdForce(b, b.surface || surfaceAt(b.p[0], b.p[2]))) {
        if (backend.wake) backend.wake(b)
        else backend.impulse(b, [0, 0, 0])
      }
    }
    backend.step(dt)
  }

  /**
   * The Force: a shove from `origin` along `dir` (unit) to every body within
   * `range` metres and the cone, harder close in, lifted a little so a rock
   * leaves the ground rather than ploughing it. Returns the bodies it moved.
   */
  function forcePush(origin, dir, { range = 14, cone = 0.55, speed = 9 } = {}) {
    const moved = []
    for (const b of records.values()) {
      const d = [b.p[0] - origin[0], b.p[1] - origin[1], b.p[2] - origin[2]]
      const l = Math.hypot(d[0], d[1], d[2])
      if (l > range || l < 1e-6) continue
      const along = (d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / l
      if (along < cone) continue
      const k = speed * (1 - l / range) ** 0.7 * along
      const J = [(d[0] / l) * 0.5 + dir[0] * 0.5, 0.35, (d[2] / l) * 0.5 + dir[2] * 0.5].map((c) => c * k * b.mass)
      backend.impulse(b, J)
      moved.push(b.id)
    }
    return moved
  }

  /**
   * A walker's step. `intent` [dx, dz]: where their legs would carry them on
   * flat, firm ground this frame (view.js's walk on a flat ground). The ground
   * under them sets the pace (Tobler, steeper where it gives) and whether it
   * holds: past its slide angle the walker slides downhill with it (a slip
   * face's avalanche at its dynamic angle, a Coulomb slide on rock). A jump
   * rises under 9.81 m/s² and lands. Rocks and houses are pushed against;
   * bodies run into are shoved with the walker's momentum (80 kg).
   */
  function walk(state, intent, dt, { jump = false, radius = 0.32, height = 1.8 } = {}) {
    const ph = state.physics ?? (state.physics = { lift: 0, vy: 0, slide: [0, 0], grounded: true })
    ground(state.x, state.z, g4)
    const n = [g4[1], g4[2], g4[3]]
    const slope = slopeOf(n[1])
    const id = surfaceAt(state.x, state.z)
    const il = Math.hypot(intent[0], intent[1])
    let mx = 0, mz = 0, pace = 1
    if (il > 0) {
      const rise = -(n[0] * intent[0] + n[2] * intent[1]) / il / Math.max(0.2, n[1])
      pace = ph.grounded ? walkerPace(id, rise) : 0.35
      mx = intent[0] * pace
      mz = intent[1] * pace
    }
    const slide = reposeSlide(id, slope)
    const hn = Math.hypot(n[0], n[2]) || 1
    if (ph.grounded && !slide.holds) {
      ph.slide[0] += (n[0] / hn) * slide.accel * dt
      ph.slide[1] += (n[2] / hn) * slide.accel * dt
    } else if (ph.grounded) {
      const sp = Math.hypot(ph.slide[0], ph.slide[1])
      const keep = sp > 0 ? Math.max(0, 1 - (surfaceOf(id).muK * G * n[1] * dt) / sp) : 0
      ph.slide[0] *= keep
      ph.slide[1] *= keep
    }
    mx += ph.slide[0] * dt
    mz += ph.slide[1] * dt
    if (jump && ph.grounded) {
      ph.vy = JUMP_SPEED * Math.sqrt(surfaceOf(id).grip)
      ph.grounded = false
    }
    ph.landed = 0
    if (!ph.grounded) {
      ph.vy -= G * dt
      ph.lift += ph.vy * dt
      if (ph.lift <= 0) {
        ph.landed = -ph.vy
        ph.lift = 0
        ph.vy = 0
        ph.grounded = true
      }
    }
    let x = state.x + mx, z = state.z + mz
    const feet = heightFn(x, z) + ph.lift
    // rocks: the slice of each sphere at the walker's waist; houses: their hulls
    for (const s of statics.near(x, z, radius + 3)) {
      if (s.planes) {
        const r = pushOut([x, feet, z], { radius, height }, [s.planes])
        ;[x, , z] = r.p
        continue
      }
      const dy = feet + Math.min(height / 2, 0.6) - s.c[1]
      if (Math.abs(dy) >= s.r) continue
      const rr = Math.sqrt(s.r * s.r - dy * dy) + radius
      const dx = x - s.c[0], dz = z - s.c[2], l = Math.hypot(dx, dz)
      if (l < rr && l > 1e-6) {
        x = s.c[0] + (dx / l) * rr
        z = s.c[2] + (dz / l) * rr
      }
    }
    for (const b of records.values()) {
      const dx = b.p[0] - x, dz = b.p[2] - z, l = Math.hypot(dx, dz)
      const reach = radius + b.radius
      if (l >= reach || l < 1e-6 || b.p[1] - b.radius > feet + height || b.p[1] + b.radius < feet) continue
      const share = Math.min(1, 80 / (80 + b.mass))
      const push = reach - l
      x -= (dx / l) * push * (1 - share)
      z -= (dz / l) * push * (1 - share)
      const v = Math.hypot(mx, mz) / Math.max(dt, 1e-3)
      backend.impulse(b, [(dx / l) * 80 * v * 0.5, 0, (dz / l) * 80 * v * 0.5])
    }
    return { x, z, lift: ph.lift, grounded: ph.grounded, sliding: !slide.holds, slope, surface: id, pace, landed: ph.landed }
  }

  /**
   * A landspeeder's step: a repulsorlift on a cushion of air a metre over the
   * land, so no wheel's rolling resistance; the slope pulls it down along the
   * ground (g ny (nx, nz)), its thrust (throttle −1..1) pushes along its yaw,
   * loose sand thins the cushion (less of the thrust bites, more dust), the
   * air drags on it, wind included. `s`: { x, z, yaw (deg), v: [vx, vz] }.
   */
  function speeder(s, { throttle = 0, steer = 0 } = {}, dt, { mass = 1700, thrust = 9500, cdA = 1.4, turn = 70 } = {}) {
    ground(s.x, s.z, g4)
    const id = surfaceAt(s.x, s.z)
    const surf = surfaceOf(id)
    const cushion = 1 - 0.3 * (surf.loose ? Math.min(1, surf.dust) : 0) - 0.15 * (surf.z0 > 0.01 ? 1 : 0)
    const yaw = (s.yaw * Math.PI) / 180
    const fx = Math.sin(yaw), fz = -Math.cos(yaw)
    const aT = (throttle * thrust * cushion) / mass
    const gx = G * g4[2] * g4[1], gz = G * g4[2] * g4[3]
    if (wind) wind.at(s.x, heightFn(s.x, s.z) + 1, s.z, w)
    const u = wind ? w.vector : [0, 0, 0]
    const drag = dragForce([u[0], 0, u[2]], [s.v[0], 0, s.v[1]], cdA, 1)
    s.v[0] += (fx * aT + gx + drag[0] / mass) * dt
    s.v[1] += (fz * aT + gz + drag[2] / mass) * dt
    // the cushion's own losses, light: a hover craft coasts
    const keep = Math.exp(-(0.04 + 0.1 * (1 - cushion)) * dt)
    s.v[0] *= keep
    s.v[1] *= keep
    const speed = Math.hypot(s.v[0], s.v[1])
    s.yaw += steer * turn * dt * Math.min(1, speed / 4)
    s.x += s.v[0] * dt
    s.z += s.v[1] * dt
    const climb = Math.asin(Math.min(1, (thrust * cushion) / (mass * G))) / (Math.PI / 180)
    return { ...s, speed, surface: id, slope: slopeOf(g4[2]), climbLimit: climb, dust: kickUp(id, speed, wind ? w.u10 : 0) }
  }

  /** What the ground and the air are doing at (x, z), for the overlay and the proofs. */
  function telemetry(x, z, eye = 1.7) {
    ground(x, z, g4)
    const id = surfaceAt(x, z)
    const s = surfaceOf(id)
    const slope = slopeOf(g4[2])
    const slide = reposeSlide(id, slope)
    let awake = 0, rolling = 0
    for (const b of records.values()) {
      if (!b.sleeping) awake++
      if (Math.hypot(...b.v) > 0.4) rolling++
    }
    const air = wind ? wind.at(x, g4[0] + eye, z, {}) : null
    return {
      backend: backend.name,
      version: backend.version ?? null,
      chunks: backend.chunks ?? 0,
      bodies: records.size,
      awake,
      rolling,
      statics: statics.all.length,
      surface: { id, name: s.name, muS: s.muS, muK: s.muK, restitution: s.restitution, rolling: s.rolling, slideDeg: slideAngle(id) },
      slopeDeg: slope,
      holds: slide.holds,
      slideAccel: slide.accel,
      wind: air,
      warning: lastWarning,
    }
  }

  return {
    get backend() {
      return backend.name
    },
    get version() {
      return backend.version ?? null
    },
    get bodies() {
      return [...records.values()]
    },
    useRapier,
    addBody,
    removeBody,
    addStatic,
    step,
    forcePush,
    walk,
    speeder,
    telemetry,
    statics,
    dispose() {
      backend.dispose()
      records.clear()
    },
  }
}
