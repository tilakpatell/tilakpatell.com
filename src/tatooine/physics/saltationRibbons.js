// The sand the wind is moving, drawn: low ribbons of saltating grains that
// race over the ground along the local wind (windField.js), snaking with its
// gusts, thick where the flux is high, gone in a cliff's or a boulder's lee
// and wherever the ground's own threshold is not met (gravel, crust, rock).
// Each ribbon is a slanted sheet a hand or two high, its head carried by the
// wind at half a metre up, its tail the path it took; the grains in it stream
// as noise carried downwind. One mesh, CPU-stepped, a pure-TSL node material
// lit like the ground (+0 raw GLSL).
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshStandardNodeMaterial, Vector2 } from 'three/webgpu'
import { attribute, dot, mix, mx_noise_float, positionWorld, smoothstep, uniform, vec2, vec3 } from 'three/tsl'
import { ORIGIN } from '../world/origin.js'

/** Points along a ribbon, and how often its tail takes a sample, seconds. */
export const RIBBON_POINTS = 14
export const RIBBON_SAMPLE_S = 0.05
export const RIBBON_COUNT = Object.freeze({ low: 140, mid: 240, high: 340, ultra: 460 })

/**
 * One ribbon head's step (pure): carried by the wind half a metre up, it
 * eases toward the flux's alpha (in over 0.4 s, out over 0.25 s), and ages.
 * `windAt(x, y, z, out)` as windField.js's `at`.
 */
export function stepRibbon(r, windAt, heightFn, dt, w = {}) {
  const gy = heightFn(r.x, r.z)
  windAt(r.x, gy + 0.5, r.z, w)
  r.vx = w.vector[0]
  r.vz = w.vector[2]
  r.x += r.vx * dt
  r.z += r.vz * dt
  r.y = gy
  r.flux = w.flux
  // seen, not weighed: a light streaming (flux 0.05, a 9 m/s breeze) already reads; a gale's is dense
  const target = (1 - Math.exp(-10 * w.flux)) * Math.min(1, r.age / 0.4) * Math.min(1, Math.max(0, (r.life - r.age) / 0.6))
  r.alpha += (target - r.alpha) * Math.min(1, dt / (target > r.alpha ? 0.4 : 0.25))
  r.age += dt
  return r
}

/**
 * The ribbons for a world.
 * @param {{ root: object, windAt: Function, heightFn: Function, quality?: string, seed?: number }} o
 */
export function createSaltationRibbons({ root, windAt, heightFn, quality = 'high', seed = 1977, radius = 44 }) {
  const count = RIBBON_COUNT[quality] ?? RIBBON_COUNT.high
  const P = RIBBON_POINTS
  const verts = count * P * 2
  const position = new Float32Array(verts * 3)
  const alpha = new Float32Array(verts)
  const index = new Uint32Array(count * (P - 1) * 6)
  for (let r = 0, k = 0; r < count; r++) {
    for (let i = 0; i < P - 1; i++) {
      const a = (r * P + i) * 2
      index.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], k)
      k += 6
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('aAlpha', new BufferAttribute(alpha, 1))
  geometry.setIndex(new BufferAttribute(index, 1))
  const up = new Float32Array(verts * 3)
  for (let i = 1; i < verts * 3; i += 3) up[i] = 1
  geometry.setAttribute('normal', new BufferAttribute(up, 3))

  // Sharp low-altitude wind-driven sand streaks: anisotropically stretched along the wind direction so
  // crosswind and downwind ribbons read as distinct snaking sand streamers rather than a blurry veil.
  const flowDir = uniform(new Vector2(1, 0))
  const flowSpeed = uniform(8)
  const clock = uniform(0)
  const P3 = positionWorld.add(ORIGIN)
  const xz = vec2(P3.x, P3.z)
  const across = vec2(flowDir.y.negate(), flowDir.x)
  const along = dot(xz, flowDir).sub(clock.mul(flowSpeed))
  const side = dot(xz, across)
  const streakCoord = vec3(along.mul(0.28), P3.y.mul(10), side.mul(3.4))
  const filament = smoothstep(0.34, 0.84, mx_noise_float(streakCoord).mul(0.5).add(0.5))
  const wisp = smoothstep(0.28, 0.78, mx_noise_float(vec3(along.mul(0.72), P3.y.mul(16), side.mul(7.2))).mul(0.5).add(0.5))
  const grains = filament.mul(0.72).add(wisp.mul(0.28))
  const sandWarm = new Color(0xe8c793)
  const sandSunlit = new Color(0xf8e6c4)
  const material = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, metalness: 0, roughness: 0.96 })
  material.colorNode = mix(vec3(sandWarm.r, sandWarm.g, sandWarm.b), vec3(sandSunlit.r, sandSunlit.g, sandSunlit.b), wisp)
  material.opacityNode = attribute('aAlpha', 'float').mul(grains.mul(0.85).add(0.15))
  material.name = 'tatooine_saltation_ribbons'
  const mesh = new Mesh(geometry, material)
  mesh.name = 'tatooine-saltation'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  mesh.castShadow = false
  mesh.receiveShadow = true
  root.add(mesh)

  let s = (Number(seed) || 1977) >>> 0
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const w = {}
  const ribbons = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, age: 0, life: 0, alpha: 0, flux: 0, dead: true, trail: new Float32Array(P * 3), since: 0, width: 0.4, height: 0.15, phase: 0 }))
  let active = 0

  function spawn(r, cx, cz, dir) {
    for (let tries = 0; tries < 3; tries++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * radius
      // seeded a little upwind, so they stream into view
      const x = cx + Math.cos(a) * d - dir[0] * radius * 0.35, z = cz + Math.sin(a) * d - dir[1] * radius * 0.35
      const gy = heightFn(x, z)
      windAt(x, gy + 0.5, z, w)
      if (w.flux <= 0.01) continue
      Object.assign(r, { x, z, y: gy, age: 0, life: 1.8 + rand() * 3, alpha: 0, dead: false, since: 0, width: 0.16 + rand() * 0.34 + w.flux * 0.42, height: 0.06 + 0.24 * Math.min(1, w.flux * 1.5) + rand() * 0.06, phase: rand() * 6.28 })
      for (let i = 0; i < P; i++) r.trail.set([x, gy, z], i * 3)
      return true
    }
    r.dead = true
    return false
  }

  function writeRibbon(k, r) {
    const base = k * P * 2
    for (let i = 0; i < P; i++) {
      const cx = i === 0 ? r.x : r.trail[i * 3], cy = i === 0 ? r.y : r.trail[i * 3 + 1], cz = i === 0 ? r.z : r.trail[i * 3 + 2]
      const j = Math.min(P - 1, i + 1)
      let tx = cx - r.trail[j * 3], tz = cz - r.trail[j * 3 + 2]
      const tl = Math.hypot(tx, tz)
      if (!Number.isFinite(tl) || tl < 1e-5) [tx, tz] = [Number.isFinite(r.vx) && Math.abs(r.vx) > 1e-4 ? r.vx : 1, Number.isFinite(r.vz) ? r.vz : 0]
      const l = Math.hypot(tx, tz) || 1
      const sx = -tz / l, sz = tx / l
      const along = i / (P - 1)
      const taper = Math.sin(Math.PI * Math.min(1, along * 1.15 + 0.08)) ** 0.6
      const snake = Math.sin(r.phase + r.age * 3.1 + i * 0.55) * 0.22
      const half = (Number.isFinite(r.width) ? r.width : 0.2) * taper * 0.5
      const ox = (Number.isFinite(cx) ? cx : 0) + sx * snake, oz = (Number.isFinite(cz) ? cz : 0) + sz * snake
      const ry = Number.isFinite(cy) ? cy : 0
      const rh = Number.isFinite(r.height) ? r.height : 0.1
      const v = (base + i * 2) * 3
      position[v] = ox - sx * half
      position[v + 1] = ry + 0.02
      position[v + 2] = oz - sz * half
      position[v + 3] = ox + sx * half
      position[v + 4] = ry + 0.02 + rh * taper
      position[v + 5] = oz + sz * half
      const a = r.alpha * (1 - along) ** 0.7 * Math.min(1, i / 1.5 + 0.2) * 0.92
      alpha[base + i * 2] = a
      alpha[base + i * 2 + 1] = a * 0.3
    }
  }

  return {
    mesh,
    get active() {
      return active
    },
    /** Step every ribbon; `camera` where they gather, `dir` the regional wind's way (x, z). */
    update(dt, cameraPosition, t, dir = [1, 0], regionalSpeed = 8) {
      const cx = cameraPosition.x, cz = cameraPosition.z
      const l = Math.hypot(dir[0], dir[1]) || 1
      flowDir.value.set(dir[0] / l, dir[1] / l)
      flowSpeed.value = regionalSpeed * 0.85
      clock.value = t % 600
      active = 0
      let spawned = 0
      ribbons.forEach((r, k) => {
        if (r.dead || r.age > r.life || Math.hypot(r.x - cx, r.z - cz) > radius * 1.4) {
          if (spawned < 12 && spawn(r, cx, cz, dir)) spawned++
          else {
            r.alpha = 0
            r.dead = true
          }
        }
        if (!r.dead) {
          stepRibbon(r, windAt, heightFn, dt, w)
          r.since += dt
          if (r.since >= RIBBON_SAMPLE_S) {
            r.since = 0
            r.trail.copyWithin(3, 0, (P - 1) * 3)
            r.trail.set([r.x, r.y, r.z], 0)
          }
          if (r.alpha > 0.02) active++
        }
        writeRibbon(k, r)
      })
      geometry.attributes.position.needsUpdate = true
      geometry.attributes.aAlpha.needsUpdate = true
    },
    dispose() {
      root.remove(mesh)
      geometry.dispose()
      material.dispose()
    },
  }
}
