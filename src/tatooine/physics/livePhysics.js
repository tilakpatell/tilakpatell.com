// The physics on the live world (world/world.js asks for this, once): the
// ground read as physics classes, the wind field over the land and its rocks,
// the bodies world (analytic at once, Rapier when the page's loader brings
// it), loose stones seeded round the walker, the sand ribbons, the cloths on
// the vaporators, the overlay, and the keys: Space jumps, V is a Force push
// along the look, P shows the overlay.
import { CylinderGeometry, DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { mx_noise_float, normalView, positionLocal, positionWorld, sin, smoothstep, uniform, uv, vec3 } from 'three/tsl'
import { MEASURED } from '../land/albedo.js'
import { dustDevils } from '../air/dust.js'
import { devilShear } from '../air/devils.js'
import { createSurfaceReader } from './surfacePhysics.js'
import { createWindField } from './windField.js'
import { createTatooinePhysicsWorld } from './tatooinePhysicsWorld.js'
import { LOOSE_CELL, planLooseCell } from './looseRocks.js'
import { createBodyDraw } from './bodyDraw.js'
import { createSaltationRibbons } from './saltationRibbons.js'
import { createWindCloths } from './windCloths.js'
import { createPhysicsOverlay } from './physicsOverlay.js'

const MAX_LIVE_DEVILS = 4

// Pure-TSL wind-coupled dust devils and haboob dust wall (lives in physics/ to avoid touching sky/nodeLight.js; +0 raw GLSL).
function createWindAirFx({ root, windAt, heightFn, seed }) {
  const clock = uniform(0)
  const sandCol = vec3(MEASURED.sand[0] * 1.15, MEASURED.sand[1] * 1.12, MEASURED.sand[2] * 1.08)
  const devilGeo = new CylinderGeometry(2.6, 0.85, 1, 20, 8, true).translate(0, 0.5, 0)
  const devils = Array.from({ length: MAX_LIVE_DEVILS }, () => {
    const uStrength = uniform(0), uSpin = uniform(1)
    const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
    const h = uv().y
    const twist = uv().x.mul(Math.PI * 2).sub(uSpin.mul(clock.mul(2.4).add(h.mul(7))))
    const swirl = mx_noise_float(vec3(sin(twist).mul(2.2), h.mul(4.5).sub(clock.mul(0.8)), positionLocal.z.mul(2.2)))
    const fade = smoothstep(0, 0.14, h).mul(smoothstep(1, 0.3, h)).mul(normalView.z.abs().pow(1.4))
    mat.colorNode = sandCol
    mat.opacityNode = uStrength.mul(fade).mul(smoothstep(-0.2, 0.65, swirl)).mul(0.42)
    mat.name = 'tatooine_wind_devil'
    const mesh = new Mesh(devilGeo, mat)
    mesh.visible = false
    mesh.renderOrder = 4
    root.add(mesh)
    return { mesh, mat, uStrength, uSpin }
  })
  const wallGeo = new PlaneGeometry(16000, 1000, 20, 6).translate(0, 500, 0)
  const wallFade = uniform(0), wallChurn = uniform(0)
  const wallMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
  const wUv = uv()
  const billow = mx_noise_float(vec3(positionWorld.x.div(700), positionWorld.y.div(350).sub(wallChurn.mul(0.05)), positionWorld.z.div(700)))
  wallMat.colorNode = sandCol.mul(0.88)
  wallMat.opacityNode = wallFade.mul(smoothstep(1, 0.55, wUv.y.add(billow.mul(0.18)))).mul(smoothstep(0, 0.08, wUv.y)).mul(smoothstep(-0.3, 0.6, billow).mul(0.55).add(0.45)).mul(0.6)
  wallMat.name = 'tatooine_wind_haboob'
  const wall = new Mesh(wallGeo, wallMat)
  wall.visible = false
  wall.frustumCulled = false
  wall.renderOrder = 4
  root.add(wall)
  let churn = 0, lastT = null
  const tmpW = {}
  return {
    update(t, camPos, reg, haboob, shimmer = 0.5) {
      clock.value = t % 3600
      const u10 = windAt(camPos.x, camPos.y + 8, camPos.z, tmpW).u10 ?? reg.speed
      churn = lastT !== null ? churn + Math.max(0, Math.min(1, t - lastT)) * Math.max(0.5, u10 / 14) : t % 3600
      lastT = t
      wallChurn.value = churn % 3600
      const weather = { windSpeed: reg.speed, wind: [reg.dir[0], 0, reg.dir[1]] }
      const near = dustDevils(t, seed, { shimmer }, weather, [camPos.x, camPos.z], 4000, windAt)
        .sort((a, b) => Math.hypot(a.x - camPos.x, a.z - camPos.z) - Math.hypot(b.x - camPos.x, b.z - camPos.z))
      for (let i = 0; i < MAX_LIVE_DEVILS; i++) {
        const d = near[i], slot = devils[i]
        const s = d ? d.strength * devilShear(windAt(d.x, 10, d.z, tmpW).u10) : 0
        slot.mesh.visible = s > 0.015
        if (!slot.mesh.visible) continue
        slot.mesh.position.set(d.x, heightFn(d.x, d.z), d.z)
        slot.mesh.scale.set(d.radius, d.height, d.radius)
        slot.uStrength.value = s
        slot.uSpin.value = d.spin
      }
      const showWall = Boolean(haboob?.front) && haboob.intensity > 0.02 && haboob.intensity < 0.85
      wall.visible = showWall
      if (showWall) {
        const f = haboob.front
        const gy = heightFn(camPos.x, camPos.z)
        wallFade.value = 1 - Math.min(1, haboob.intensity * 1.2)
        wall.position.set(f.dir[0] * (haboob.s ?? 0), gy - 20, f.dir[1] * (haboob.s ?? 0))
        wall.rotation.set(0, Math.atan2(f.dir[0], f.dir[1]), 0)
      }
    },
    dispose() {
      root.remove(wall, ...devils.map((d) => d.mesh))
      devilGeo.dispose()
      for (const d of devils) d.mat.dispose()
      wallGeo.dispose()
      wallMat.dispose()
    },
  }
}

/** A grid of the ecology's rocks for the wind's lee: `(x, z, r)` → those near, as { x, z, r, top }. */
export function rockObstacles(rocks, cell = 24) {
  const grid = new Map()
  for (const r of rocks) {
    const o = { x: r.x, z: r.z, r: r.scale * 0.5, top: r.baseY + r.height }
    const k = `${Math.floor(r.x / cell)},${Math.floor(r.z / cell)}`
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(o)
  }
  return (x, z, rad) => {
    const out = []
    for (let i = Math.floor((x - rad) / cell); i <= Math.floor((x + rad) / cell); i++) {
      for (let j = Math.floor((z - rad) / cell); j <= Math.floor((z + rad) / cell); j++) for (const o of grid.get(`${i},${j}`) ?? []) out.push(o)
    }
    return out
  }
}

/** A ground-class reader remembered on a 2 m grid (the land's classes are 24 m texels; the slope's say is local enough). */
export function cachedSurface(read, cell = 2, max = 60000) {
  const memo = new Map()
  return (x, z) => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell)
    const k = i * 100003 + j
    let v = memo.get(k)
    if (v === undefined) {
      if (memo.size > max) memo.clear()
      v = read((i + 0.5) * cell, (j + 0.5) * cell)
      memo.set(k, v)
    }
    return v
  }
}

/**
 * @param {{ root: object, ground: object, groundHeight: Function, sampleAt: Function, ecology?: object,
 *   seed?: number, quality?: string, engine?: (() => Promise<object>) | null, showOverlay?: boolean }} o
 */
export function createLivePhysics({ root, ground, groundHeight, sampleAt, ecology = null, seed = 1977, quality = 'high', engine = null, showOverlay = false }) {
  const surfaceAt = cachedSurface(createSurfaceReader({ share: ground?.classes ? ground.share : null, names: ground?.classes?.names ?? null, sample: sampleAt }))
  const rocks = ecology?.plan?.rocks ?? []
  const field = createWindField({ heightFn: groundHeight, seed, surfaceAt, obstacles: rocks.length ? rockObstacles(rocks) : null })
  const world = createTatooinePhysicsWorld({ ground: sampleAt, heightFn: groundHeight, surfaceAt, wind: field })
  // the ecology's rocks are solid: a ball each, about as big as the stone (a tall crag gets a second, higher one)
  for (const r of rocks) {
    const rad = 0.25 * (r.scale + r.height)
    world.addStatic({ x: r.x, y: r.y, z: r.z, r: rad })
    if (r.height > r.scale * 1.1) world.addStatic({ x: r.x, y: r.y + r.height * 0.3, z: r.z, r: r.scale * 0.45 })
  }
  const draw = createBodyDraw({ root })
  ecology?.texturesReady?.then((sets) => draw.setTextures(sets)).catch(() => {})
  const ribbons = createSaltationRibbons({ root, windAt: field.at, heightFn: groundHeight, quality, seed })
  const cloths = createWindCloths({ root, windAt: field.at, heightFn: groundHeight, quality })
  const airFx = createWindAirFx({ root, windAt: field.at, heightFn: groundHeight, seed })
  const overlay = createPhysicsOverlay({ visible: showOverlay })
  const vaporators = ecology?.plan?.vaporators ?? []
  // the engine: asked with a long wait (a cold dev server compiles it first), asked once more if that fails
  let rapierState = engine ? 'loading' : 'none'
  const bring = (tries) =>
    engine({ timeoutMs: 45000 })
      .then((R) => {
        world.useRapier(R)
        rapierState = world.backend === 'rapier' ? 'ready' : 'failed'
      })
      .catch((e) => {
        if (tries > 0) return setTimeout(() => bring(tries - 1), 3000)
        rapierState = 'failed'
        console.warn('tatooine: rapier', e?.message ?? e)
      })
  if (engine) bring(1)
  // what each part costs a frame, ms (smoothed), for the overlay's reader and the proofs
  const cost = { wind: 0, step: 0, ribbons: 0, cloths: 0, total: 0 }
  const timed = (key, fn) => {
    const a = performance.now()
    fn()
    cost[key] += (performance.now() - a - cost[key]) * 0.1
  }

  // loose stones on the cells round the walker; cells left behind are cleared
  const cells = new Map()
  const loose = (cx, cz) => {
    const ci = Math.floor(cx / LOOSE_CELL), cj = Math.floor(cz / LOOSE_CELL)
    const want = new Set()
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        const k = `${i},${j}`
        want.add(k)
        if (cells.has(k)) continue
        cells.set(k, planLooseCell(i, j, { seed, ground: sampleAt, surfaceAt }).map((s) => world.addBody({ ...s, hull: draw.hullFor(s.kind, s.variant, s.size) }).id))
      }
    }
    for (const [k, ids] of cells) {
      if (want.has(k)) continue
      for (const id of ids) world.removeBody(id)
      cells.delete(k)
    }
  }

  // a cloth on each of the three vaporators nearest the walker, looked for again every few seconds
  let nextMasts = 0
  let pinnedMasts = false
  const masts = (cx, cz, now) => {
    if (pinnedMasts || now < nextMasts || !vaporators.length) return
    nextMasts = now + 3
    const near = [...vaporators].sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, 3)
    const key = near.map((v) => `${v.x},${v.z}`).join('|')
    if (key === masts.key) return
    masts.key = key
    cloths.place(near.map((v, i) => ({ x: v.x + 1.4, z: v.z + 0.6, yaw: 0.35 + i * 0.9 })))
  }

  let held = new Set()
  const pressed = (keys, code) => keys?.has(code) && !held.has(code)
  let lastPush = null

  return {
    world,
    field,
    get windSpeed() {
      return field.regional.speed
    },
    get haboob() {
      return field.haboob.intensity
    },
    /** One frame: the wind, the stones round the walker, the solver, the drawing, the overlay. */
    update(t, dt, camera, state, keys = null, look = [0, 0, -1]) {
      const c = camera.position
      if (pressed(keys, 'KeyV')) lastPush = world.forcePush([c.x, c.y, c.z], look).length
      if (pressed(keys, 'KeyP')) overlay.toggle()
      held = new Set(keys ?? [])
      const start = performance.now()
      timed('wind', () => field.update(t, [c.x, c.z]))
      loose(c.x, c.z)
      masts(c.x, c.z, t)
      timed('step', () => {
        world.step(dt, [c.x, c.z])
        draw.update(world.bodies)
      })
      const reg = field.regional
      timed('ribbons', () => ribbons.update(dt, c, t, reg.dir, reg.speed))
      timed('cloths', () => cloths.update(dt, t))
      airFx.update(t, c, reg, field.haboob)
      overlay.paint(() => world.telemetry(state.x, state.z), () => ({ regional: reg, haboob: field.haboob.intensity, storm: reg.storm, ribbons: ribbons.active, cloths: cloths.masts.length }))
      cost.total += (performance.now() - start - cost.total) * 0.1
    },
    /** A walk step through the physics: `s` from view.js's walk on flat ground (the legs' intent). */
    walk(state, s, keys, dt) {
      return world.walk(state, [s.x - state.x, s.z - state.z], dt, { jump: Boolean(keys?.has('Space')) })
    },
    /** For window.__tatooine__ (proofs and the curious). */
    hook: {
      get rapier() {
        return rapierState
      },
      get backend() {
        return world.backend
      },
      get ready() {
        return field.ready
      },
      telemetry: (x, z) => world.telemetry(x, z),
      height: (x, z) => groundHeight(x, z),
      wind: (x, y, z) => field.at(x, y, z, {}),
      get bodies() {
        return world.bodies.map((b) => ({ id: b.id, kind: b.kind, p: b.p.map((v) => +v.toFixed(2)), speed: +Math.hypot(...b.v).toFixed(2), sleeping: b.sleeping, surface: b.surface }))
      },
      spawn: (kind, x, z, size = 1, lift = 0, variant = 0) => {
        const sz = kind === 'crate' ? 0.9 : size
        const v = kind === 'crate' ? 0 : variant
        return world.addBody({ kind, p: [x, groundHeight(x, z) + sz * 0.45 + lift, z], size: sz, variant: v, hull: draw.hullFor(kind, v, sz) }).id
      },
      push: (origin, dir, o) => world.forcePush(origin, dir, o),
      setWind: (pin) => field.setPin(pin),
      setFront: (front) => field.setFront(front),
      placeCloths: (list) => {
        pinnedMasts = true
        cloths.place(list)
      },
      hem: (i) => cloths.hem(i),
      overlay: (on) => overlay.show(on),
      get lastPush() {
        return lastPush
      },
      get ribbons() {
        return ribbons.active
      },
      /** ms a frame, smoothed: the wind, the solver and drawing the bodies, the ribbons, the cloths, and all of it. */
      get cost() {
        return Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, +v.toFixed(3)]))
      },
    },
    dispose() {
      overlay.dispose()
      airFx.dispose()
      cloths.dispose()
      ribbons.dispose()
      draw.dispose()
      world.dispose()
    },
  }
}
