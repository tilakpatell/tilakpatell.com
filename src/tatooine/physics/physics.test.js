import { describe, expect, it } from 'vitest'
import { Group, Vector3 } from 'three'
import { createHeroCloth, CLOTH_COLUMNS } from '../cast/clothSim.js'
import { dustDevils, saltation, SALTATION_THRESHOLD } from '../air/dust.js'
import { devilShear } from '../air/devils.js'
import { boxPlanes, hullVertices, sphereHullContact } from '../models/collide.js'
import {
  createSurfaceReader, kickUp, PHYSICS_IDS, physicsFromLand, reposeSlide, saltationFlux, slideAngle, SURFACES, surfaceOf, walkerPace,
} from './surfacePhysics.js'
import { createWindField, haboobWind, leeFactor, logProfile, regionalWind, REGIONAL, terrainFactors, towardFrom } from './windField.js'
import { clothWind, createTatooinePhysicsWorld, dragForce, makeBody } from './tatooinePhysicsWorld.js'
import { createAnalyticBackend, createStaticGrid } from './analyticBodies.js'
import { chunkHeights } from './rapierBackend.js'
import { holdAngle, planLooseCell, restsOn } from './looseRocks.js'
import { stepRibbon } from './saltationRibbons.js'
import { createWindCloths, localWind } from './windCloths.js'
import { overlayLines } from './physicsOverlay.js'

const DEG = Math.PI / 180
const { sand, dune_sand: dune, gravel, hardpan, salt_crust: salt, mud, rock } = PHYSICS_IDS

// a ground reader [h, nx, ny, nz] from any height function, by central differences
const groundOf = (h) => (x, z, out = [0, 0, 0, 0]) => {
  const e = 0.25
  const gx = (h(x + e, z) - h(x - e, z)) / (2 * e), gz = (h(x, z + e) - h(x, z - e)) / (2 * e)
  const l = Math.hypot(gx, 1, gz)
  out[0] = h(x, z)
  out[1] = -gx / l
  out[2] = 1 / l
  out[3] = -gz / l
  return out
}
// a plane falling toward +x at `deg`
const incline = (deg) => (x) => -Math.tan(deg * DEG) * x
const flat = () => 0

describe('surface physics: the seven v003 classes', () => {
  it('names all seven ids as the planet packs them', () => {
    expect(SURFACES.slice(1).map((s) => [s.id, s.name])).toEqual([
      [1, 'sand'], [2, 'dune_sand'], [3, 'gravel'], [4, 'hardpan'], [5, 'salt_crust'], [6, 'mud'], [7, 'rock'],
    ])
    expect(surfaceOf(99).name).toBe('sand')
  })
  it('gives rock more grip, less drag and more bounce than dune sand', () => {
    expect(surfaceOf(rock).muS).toBeGreaterThan(surfaceOf(dune).muS)
    expect(surfaceOf(rock).muK).toBeGreaterThan(surfaceOf(dune).muK)
    expect(surfaceOf(dune).rolling).toBeGreaterThan(10 * surfaceOf(rock).rolling)
    expect(surfaceOf(dune).sinkDrag).toBeGreaterThan(surfaceOf(rock).sinkDrag * 10)
    expect(surfaceOf(rock).restitution).toBeGreaterThan(surfaceOf(dune).restitution * 3)
  })
  it('holds dune sand to ~32°, gravel and talus to ~35°, and rock and hardpan far steeper', () => {
    expect(slideAngle(dune)).toBe(32)
    expect(slideAngle(gravel)).toBe(35)
    expect(slideAngle(rock)).toBeGreaterThan(40)
    expect(slideAngle(hardpan)).toBeGreaterThan(38)
    expect(slideAngle(mud)).toBeLessThan(slideAngle(sand))
  })
  it('lets a 34° slip face avalanche while the same slope of rock holds', () => {
    expect(reposeSlide(dune, 30).holds).toBe(true)
    const face = reposeSlide(dune, 34)
    expect(face.holds).toBe(false)
    // flowing at its dynamic angle (30°): g (sin 34° − tan 30° cos 34°)
    expect(face.accel).toBeCloseTo(9.81 * (Math.sin(34 * DEG) - Math.tan(30 * DEG) * Math.cos(34 * DEG)), 5)
    expect(reposeSlide(rock, 34).holds).toBe(true)
    expect(reposeSlide(gravel, 34).holds).toBe(true)
    expect(reposeSlide(gravel, 37).holds).toBe(false)
  })
  it('makes climbing a dune slow work next to climbing rock (Tobler, with sink)', () => {
    expect(walkerPace(dune, 0.35)).toBeLessThan(0.45 * walkerPace(rock, 0.35))
    expect(walkerPace(dune, 0)).toBeLessThan(walkerPace(hardpan, 0))
    expect(walkerPace(rock, 0)).toBeCloseTo(1, 5)
    // Tobler's quickest is a gentle 5% descent, about 19% over the flat (held to 12% here)
    expect(walkerPace(rock, -0.05)).toBeGreaterThan(1.1)
  })
  it('sets dune sand moving at 5 m/s and leaves gravel, crust, mud and rock still', () => {
    expect(saltationFlux(dune, 4.9)).toBe(0)
    expect(saltationFlux(dune, 6)).toBeGreaterThan(0)
    expect(saltationFlux(dune, 14)).toBeGreaterThan(saltationFlux(dune, 8))
    for (const id of [gravel, salt, mud, rock]) expect(saltationFlux(id, 8)).toBe(0)
    expect(saltationFlux(hardpan, 12)).toBeGreaterThan(0)
    expect(kickUp(dune, 3)).toBeGreaterThan(kickUp(hardpan, 3))
    expect(kickUp(hardpan, 3)).toBeGreaterThan(kickUp(rock, 3))
  })
  it('reads the baked land and v003 bytes as physics classes', () => {
    expect(physicsFromLand({ sand: 0.8, reg: 0.2 }, 4)).toBe(sand)
    expect(physicsFromLand({ sand: 0.8 }, 22)).toBe(dune)
    expect(physicsFromLand({ sandstone: 0.6, sand: 0.4 }, 10)).toBe(rock)
    expect(physicsFromLand({ pan: 1 }, 1)).toBe(salt)
    expect(physicsFromLand({ damp: 1 }, 1)).toBe(mud)
    expect(physicsFromLand({ reg: 1 }, 5)).toBe(gravel)
    expect(physicsFromLand({ hardpan: 0.7, town: 0.3 }, 2)).toBe(hardpan)
    const fromV003 = createSurfaceReader({ categoricalAt: () => (3 << 4) | 7 })
    expect(fromV003(0, 0)).toBe(rock)
    const bySlope = createSurfaceReader({ sample: groundOf(incline(45)) })
    expect(bySlope(0, 0)).toBe(rock)
  })
})

describe('the wind field', () => {
  it('blows from 250° toward 70° ENE, 8 m/s typical, gusting to about 14', () => {
    const [x, z] = towardFrom(REGIONAL.fromDeg)
    expect((Math.atan2(x, -z) / DEG + 360) % 360).toBeCloseTo(70, 6)
    let sum = 0, top = 0
    for (let t = 0; t < 3 * 86400; t += 37) {
      const w = regionalWind(t, 7, { pin: { storm: 0 } })
      sum += w.mean
      top = Math.max(top, w.speed)
      expect(w.speed).toBeLessThanOrEqual((REGIONAL.gust * w.mean) / REGIONAL.typical + 1e-9)
    }
    expect(sum / Math.ceil((3 * 86400) / 37)).toBeGreaterThan(7)
    expect(sum / Math.ceil((3 * 86400) / 37)).toBeLessThan(9)
    expect(top).toBeGreaterThan(12)
    expect(regionalWind(0, 7, { pin: { storm: 1 } }).mean).toBeGreaterThan(20)
  })
  it('leaves flat ground alone', () => {
    const f = terrainFactors(flat, 0, 0, [1, 0])
    expect(f.speed).toBeCloseTo(1, 6)
    expect(f.shelter).toBe(1)
    expect(f.channel).toBe(0)
  })
  it('speeds up over a ridge and slows in a hollow', () => {
    const hill = (x, z) => 30 * Math.exp(-(x * x + z * z) / (2 * 40 * 40))
    expect(terrainFactors(hill, 0, 0, [1, 0]).speedUp).toBeGreaterThan(0.15)
    const bowl = (x, z) => -hill(x, z)
    expect(terrainFactors(bowl, 0, 0, [1, 0]).speedUp).toBeLessThan(-0.15)
  })
  it('channels a canyon: turns the wind along its walls, squeezes it along, stills it across', () => {
    // a canyon running east–west, 24 m deep, walls ~50 m apart
    const canyon = (x, z) => 24 * Math.min(1, (z / 50) ** 2)
    const oblique = towardFrom(225) // toward the north-east, 45° off the axis
    const f = terrainFactors(canyon, 0, 0, oblique)
    expect(f.channel).toBeGreaterThan(0.6)
    expect(Math.abs(f.dir[0])).toBeGreaterThan(Math.abs(oblique[0]) + 0.2)
    expect(terrainFactors(canyon, 0, 0, [1, 0]).speed).toBeGreaterThan(1.2)
    expect(terrainFactors(canyon, 0, 0, [0, 1]).speed).toBeLessThan(0.6)
  })
  it('shelters the lee of a cliff and of a boulder, and recovers downwind', () => {
    // a 30 m cliff falling at x = 0, the wind blowing off its top toward +x
    const cliff = (x) => (x < 0 ? 30 : 0)
    expect(terrainFactors(cliff, 15, 0, [1, 0]).shelter).toBeLessThan(0.4)
    expect(terrainFactors(cliff, 400, 0, [1, 0]).shelter).toBeCloseTo(1, 6)
    expect(terrainFactors(cliff, -60, 0, [1, 0]).shelter).toBe(1)
    expect(leeFactor(3)).toBeLessThan(0.3)
    expect(leeFactor(14)).toBeCloseTo(1, 6)
    expect(leeFactor(3, 0.05)).toBeCloseTo(1, 6)
    const boulder = () => [{ x: 0, z: 0, r: 1.5, top: 3 }]
    expect(terrainFactors(flat, 6, 0, [1, 0], { obstacles: boulder }).shelter).toBeLessThan(0.5)
    expect(terrainFactors(flat, 6, 9, [1, 0], { obstacles: boulder }).shelter).toBe(1)
  })
  it('keeps the dune sand still in a cliff lee while it streams in the open', () => {
    const cliff = (x) => (x < 0 ? 30 : 0)
    const field = createWindField({ heightFn: cliff, surfaceAt: () => dune, pin: { windSpeed: 9, fromDeg: 270, storm: 0 } })
    field.update(1000, [60, 0])
    const lee = field.at(12, 1, 0), open = field.at(170, 1, 0)
    expect(field.ready).toBe(true)
    expect(lee.u10).toBeLessThan(0.45 * open.u10)
    expect(lee.saltating).toBe(false)
    expect(open.saltating).toBe(true)
    expect(open.vector[0]).toBeGreaterThan(0)
  })
  it('follows the log law near the ground', () => {
    expect(logProfile(10, 2e-4)).toBeCloseTo(1, 6)
    expect(logProfile(0.5, 2e-4)).toBeLessThan(0.75)
    expect(logProfile(0.5, 0.03)).toBeLessThan(logProfile(0.5, 2e-4))
  })
  it('lets a haboob gust front take over the wind behind its leading edge', () => {
    const front = { dir: [1, 0], speed: 16, height: 1200, tCross: 0, tStart: -3600, tEnd: 3600, length: 60000 }
    expect(haboobWind(front, 0, -2000, 0).intensity).toBeCloseTo(1, 3)
    expect(haboobWind(front, 0, 2000, 0).intensity).toBe(0)
    const field = createWindField({ heightFn: flat, surfaceAt: () => dune, front, pin: { windSpeed: 6 } })
    field.update(0, [-2000, 0])
    expect(field.at(-2000, 10, 0).u10).toBeCloseTo(16 * 1.3, 1)
  })
})

describe('collisions in 3D (models/collide.js)', () => {
  it('corners a box hull and pushes a sphere off its nearest face', () => {
    const planes = boxPlanes([0, 1, 0], [2, 1, 3])
    const v = hullVertices(planes)
    expect(v).toHaveLength(8)
    expect(v.every(([x, y, z]) => Math.abs(Math.abs(x) - 2) < 1e-9 && (Math.abs(y) < 1e-9 || Math.abs(y - 2) < 1e-9) && Math.abs(Math.abs(z) - 3) < 1e-9)).toBe(true)
    const hit = sphereHullContact([2.3, 1, 0], 0.5, planes)
    expect(hit.normal).toEqual([1, 0, 0])
    expect(hit.depth).toBeCloseTo(0.2, 9)
    expect(sphereHullContact([3, 1, 0], 0.5, planes)).toBe(null)
  })
})

// the analytic world on a ground, with an optional class and statics
const worldOn = (h, id, o = {}) => createTatooinePhysicsWorld({ ground: groundOf(h), heightFn: h, surfaceAt: () => id, ...o })
const run = (world, seconds, focus = [0, 0]) => {
  for (let t = 0; t < seconds; t += 1 / 60) world.step(1 / 60, focus)
}

describe('bodies on the analytic solver', () => {
  it('falls at 9.81 m/s²', () => {
    const world = worldOn(() => -1000, rock)
    const b = world.addBody({ kind: 'boulder', p: [0, 100, 0], size: 1 })
    run(world, 1)
    expect(100 - b.p[1]).toBeCloseTo(0.5 * 9.81, 0)
  })
  it('rolls a round stone down a slope at 5/7 g sin θ, as a ball should', () => {
    const world = worldOn(incline(20), rock)
    const b = world.addBody({ kind: 'crate', p: [0, 1, 0], size: 0.9 })
    b.angularity = 0
    run(world, 1.5)
    const along = b.p[0] / Math.cos(20 * DEG)
    const roll = 0.5 * (5 / 7) * 9.81 * Math.sin(20 * DEG) * 1.5 ** 2
    expect(along).toBeGreaterThan(roll * 0.85)
    expect(along).toBeLessThan(0.5 * 9.81 * Math.sin(20 * DEG) * 1.5 ** 2)
  })
  it('rests a boulder on a gentle dune and tumbles one down a steep rock face', () => {
    const calm = worldOn(incline(10), dune)
    const resting = calm.addBody({ kind: 'boulder', p: [0, 0.45, 0], size: 1 })
    run(calm, 3)
    expect(resting.sleeping).toBe(true)
    expect(Math.abs(resting.p[0])).toBeLessThan(0.3)
    const steep = worldOn(incline(40), rock)
    const tumbling = steep.addBody({ kind: 'boulder', p: [0, 0.45, 0], size: 1 })
    run(steep, 3)
    expect(tumbling.p[0]).toBeGreaterThan(8)
    expect(Math.hypot(...tumbling.v)).toBeGreaterThan(3)
  })
  it('stops a stone rolling at 4 m/s far sooner in dune sand than on rock', () => {
    const dist = (id) => {
      const world = worldOn(flat, id)
      // a round wadi cobble, so the ground's part shows rather than the stone's corners
      const b = world.addBody({ kind: 'debris', p: [0, 0.3 * 0.42, 0], size: 0.3, v: [4, 0, 0] })
      b.angularity = 0.1
      run(world, 6)
      return b.p[0]
    }
    expect(dist(dune)).toBeLessThan(0.5 * dist(rock))
  })
  it('stops a boulder rolling down a ramp at the cliff it runs into', () => {
    // 35° bedrock: 5/7 g sin θ less the rock's rolling hold, ~1.7 m/s²; a sandstone wall across the ramp 14 m down
    const world = worldOn(incline(35), rock)
    const wall = boxPlanes([14, -10, 0], [2, 20, 20])
    world.addStatic({ planes: wall, c: [14, -10, 0], r: 28 })
    const b = world.addBody({ kind: 'boulder', p: [0, 0.6, 0], size: 1.2 })
    let peak = 0, maxX = -Infinity
    for (let t = 0; t < 14; t += 1 / 60) {
      world.step(1 / 60)
      peak = Math.max(peak, Math.hypot(...b.v))
      maxX = Math.max(maxX, b.p[0])
    }
    expect(peak).toBeGreaterThan(5)
    expect(maxX).toBeLessThan(12 - b.radius + 0.05)
    expect(Math.hypot(...b.v)).toBeLessThan(0.5)
    expect(b.p[0]).toBeGreaterThan(12 - b.radius - 1.5)
  })
  it('lets a storm gust tumble an empty drum and leaves a boulder where it lies', () => {
    const gale = { at: (x, y, z, out) => Object.assign(out, { vector: [26, 0, 0], u10: 26 }) }
    const world = worldOn(flat, hardpan, { wind: gale })
    const drum = world.addBody({ kind: 'crate', p: [0, 0.5, 0], size: 0.9 })
    const stone = world.addBody({ kind: 'boulder', p: [0, 0.6, 30], size: 1.4 })
    run(world, 3)
    expect(drum.p[0]).toBeGreaterThan(2)
    expect(Math.abs(stone.p[0])).toBeLessThan(0.05)
    expect(dragForce([26, 0, 0], [0, 0, 0], 0.81, 1)[0]).toBeCloseTo(0.5 * 1.15 * 0.81 * 26 * 26, 6)
  })
  it('shoves what the Force is aimed at and nothing behind it', () => {
    const world = worldOn(flat, hardpan)
    const ahead = world.addBody({ kind: 'boulder', p: [6, 0.4, 0], size: 1 })
    const behind = world.addBody({ kind: 'boulder', p: [-6, 0.4, 0], size: 1 })
    run(world, 1)
    expect(world.forcePush([0, 1, 0], [1, 0, 0])).toEqual([ahead.id])
    run(world, 0.5)
    expect(ahead.p[0]).toBeGreaterThan(7)
    expect(Math.abs(behind.p[0] + 6)).toBeLessThan(0.05)
  })
})

describe('walkers and speeders', () => {
  it('slides a walker down a 34° slip face and lets them stand on 34° rock', () => {
    const on = (id) => {
      const world = worldOn(incline(34), id)
      const st = { x: 0, z: 0 }
      for (let i = 0; i < 120; i++) Object.assign(st, world.walk(st, [0, 0], 1 / 60))
      return st
    }
    // 0.79 m/s² down a 34° face flowing at 30°: about 1.6 m in two seconds
    expect(on(dune).x).toBeCloseTo(0.5 * 9.81 * (Math.sin(34 * DEG) - Math.tan(30 * DEG) * Math.cos(34 * DEG)) * 4, 0)
    expect(on(dune).sliding).toBe(true)
    expect(Math.abs(on(rock).x)).toBeLessThan(1e-9)
  })
  it('jumps under 9.81 m/s² and lands', () => {
    const world = worldOn(flat, rock)
    const st = { x: 0, z: 0 }
    let top = 0, landed = null
    for (let i = 0; i < 90; i++) {
      const r = world.walk(st, [0, 0], 1 / 60, { jump: i === 0 })
      top = Math.max(top, r.lift)
      if (i > 0 && r.landed) landed = i
    }
    expect(top).toBeCloseTo(3.85 ** 2 / (2 * 9.81), 1)
    expect(landed / 60).toBeCloseTo((2 * 3.85) / 9.81, 1)
  })
  it('walks round a boulder rather than through it', () => {
    const world = worldOn(flat, hardpan)
    world.addStatic({ x: 2, y: 0.5, z: 0, r: 1 })
    const st = { x: 0, z: 0.05 }
    for (let i = 0; i < 120; i++) Object.assign(st, world.walk(st, [1.4 / 60, 0], 1 / 60))
    expect(Math.hypot(st.x - 2, st.z)).toBeGreaterThan(1.2)
  })
  it('hovers a speeder: quicker off hardpan than loose sand, pulled down a slope', () => {
    const go = (id, h = flat) => {
      const world = worldOn(h, id)
      const s = { x: 0, z: 0, yaw: 90, v: [0, 0] }
      let r = null
      for (let i = 0; i < 180; i++) r = world.speeder(s, { throttle: 1 }, 1 / 60)
      return r
    }
    expect(go(hardpan).speed).toBeGreaterThan(go(dune).speed)
    expect(go(dune).dust).toBeGreaterThan(go(hardpan).dust)
    const coast = worldOn(incline(15), hardpan)
    const s = { x: 0, z: 0, yaw: 0, v: [0, 0] }
    for (let i = 0; i < 60; i++) coast.speeder(s, {}, 1 / 60)
    expect(s.v[0]).toBeGreaterThan(1.5)
  })
})

describe('loose stones', () => {
  it('perches stones only where they hold, the same for everyone', () => {
    expect(restsOn('boulder', dune, 20)).toBe(true)
    expect(restsOn('boulder', dune, 34)).toBe(false)
    expect(holdAngle('boulder', rock)).toBeLessThan(holdAngle('boulder', dune))
    const ground = groundOf((x, z) => 8 * Math.sin(x / 9) + 6 * Math.cos(z / 7))
    const a = planLooseCell(3, -2, { seed: 5, ground, surfaceAt: () => sand })
    expect(a).toEqual(planLooseCell(3, -2, { seed: 5, ground, surfaceAt: () => sand }))
    expect(a.length).toBeGreaterThan(0)
    for (const s of a) expect(restsOn(s.kind, sand, s.slopeDeg, 0)).toBe(true)
    // seeded where they hold, they stay put
    const world = createTatooinePhysicsWorld({ ground, heightFn: (x, z) => ground(x, z)[0], surfaceAt: () => sand })
    const bodies = a.map((s) => world.addBody(s))
    const start = bodies.map((b) => [...b.p])
    run(world, 2, [3 * 96, -2 * 96])
    bodies.forEach((b, i) => expect(Math.hypot(b.p[0] - start[i][0], b.p[2] - start[i][2])).toBeLessThan(0.35))
  })
})

describe('wind coupled to cloth, dust, devils and the haboob', () => {
  const clothIn = (vector) => {
    const cloth = createHeroCloth({ width: 0.85, height: 1.45, origin: new Vector3(0, 3, 0) })
    const normals = new Float32Array(cloth.positions.length)
    const fill = () => {
      // grid normals from the cloth's own triangles
      normals.fill(0)
      const p = cloth.positions, idx = cloth.indices
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]
        const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        for (const q of [a, b, c]) for (let k = 0; k < 3; k++) normals[q + k] += n[k]
      }
      for (let i = 0; i < normals.length; i += 3) {
        const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
        for (let k = 0; k < 3; k++) normals[i + k] /= l
      }
    }
    const wind = clothWind((x, y, z, out) => Object.assign(out, { vector }), normals)
    for (let i = 0; i < 180; i++) {
      fill()
      cloth.step(1 / 60, { wind })
    }
    const p = cloth.positions, n = p.length / 3
    let z = 0
    for (let k = n - CLOTH_COLUMNS; k < n; k++) z += p[k * 3 + 2]
    return z / CLOTH_COLUMNS
  }
  it('billows a hung cloth downwind and lets it hang in still air', () => {
    expect(clothIn([0, 0, 9])).toBeGreaterThan(0.4)
    expect(clothIn([0, 0, -9])).toBeLessThan(-0.4)
    expect(Math.abs(clothIn([0, 0, 0]))).toBeLessThan(0.02)
  })
  it('turns a mast-frame wind with the mast', () => {
    const w = localWind((x, y, z, out) => Object.assign(out, { vector: [5, 0, 0] }), { x: 0, y: 0, z: 0, yaw: Math.PI / 2 })
    const out = w(0, 0, 0, {})
    expect(out.vector[0]).toBeCloseTo(0, 9)
    expect(out.vector[2]).toBeCloseTo(5, 9)
  })
  it('billows 18x14 Ultra wind cloth in a 20 m/s gale with zero NaN vertices', () => {
    const root = new Group()
    const windAt = (_x, _y, _z, out) => Object.assign(out, { vector: [0, 0, 20] })
    const cloths = createWindCloths({ root, windAt, heightFn: flat, quality: 'ultra' })
    cloths.place([{ x: 0, z: 0, yaw: 0 }])
    for (let i = 0; i < 120; i++) cloths.update(1 / 60, i / 60)
    const hem = cloths.hem(0)
    expect(hem.every(Number.isFinite)).toBe(true)
    expect(hem[2]).toBeGreaterThan(0.5)
    cloths.dispose()
  })
  it('sets dust moving at the ground’s own threshold, and devils drifting with the local wind', () => {
    expect(saltation(6)).toBe(0)
    expect(saltation(6, surfaceOf(dune).threshold)).toBeGreaterThan(0)
    expect(saltation(SALTATION_THRESHOLD + 1)).toBeGreaterThan(0)
    const heat = { shimmer: 1 }, weather = { windSpeed: 1, wind: [1, 0, 0] }
    const west = () => ({ vector: [-4, 0, 0] })
    const t = 600 * 40 + 300
    const plain = dustDevils(t, 3, heat, weather, [0, 0], 8000)
    const steered = dustDevils(t, 3, heat, weather, [0, 0], 8000, west)
    expect(plain.length).toBeGreaterThan(0)
    const later = dustDevils(t + 60, 3, heat, weather, [0, 0], 8000, west)
    const same = later.find((d) => d.radius === steered[0].radius)
    expect(same.x).toBeLessThan(steered[0].x)
    expect(devilShear(12)).toBe(0)
    expect(devilShear(2)).toBe(1)
  })
  it('races sand ribbons along the local wind and lets them die in a lee', () => {
    const open = (x, y, z, out) => Object.assign(out, { vector: [0, 0, -7], flux: 0.4 })
    const r = { x: 0, z: 0, y: 0, vx: 0, vz: 0, age: 0, life: 4, alpha: 0, flux: 0 }
    for (let i = 0; i < 60; i++) stepRibbon(r, open, flat, 1 / 60)
    expect(r.z).toBeCloseTo(-7, 6)
    expect(r.alpha).toBeGreaterThan(0.5)
    const lee = (x, y, z, out) => Object.assign(out, { vector: [0, 0, -1], flux: 0 })
    for (let i = 0; i < 60; i++) stepRibbon(r, lee, flat, 1 / 60)
    expect(r.alpha).toBeLessThan(0.05)
  })
})

describe('the solvers’ plumbing', () => {
  it('lays Rapier heightfield chunks out column by column in x', () => {
    const h = chunkHeights((x, z) => x + 100 * z, 0, 0, 64, 2)
    expect([...h]).toEqual([0, 3200, 6400, 32, 3232, 6432, 64, 3264, 6464])
  })
  it('puts statics in a grid and finds them', () => {
    const g = createStaticGrid(16)
    g.add({ c: [40, 0, 40], r: 2 })
    expect(g.near(41, 39).size).toBe(1)
    expect(g.near(0, 0).size).toBe(0)
    const backend = createAnalyticBackend({ ground: groundOf(flat), surfaceAt: () => rock, statics: g })
    expect(backend.name).toBe('analytic')
  })
  it('makes bodies of real mass: a 1 m sandstone boulder some 660 kg, a drum 21 kg', () => {
    expect(makeBody({ kind: 'boulder', p: [0, 0, 0], size: 1 }).mass).toBeCloseTo(2300 * 0.55 * (4 / 3) * Math.PI * 0.125, 3)
    expect(makeBody({ kind: 'crate', p: [0, 0, 0], size: 0.9 }).mass).toBe(21)
  })
  it('paints the overlay from a telemetry reading', () => {
    const world = worldOn(incline(18), dune, { wind: createWindField({ heightFn: incline(18), surfaceAt: () => dune, pin: { windSpeed: 9, storm: 0 } }) })
    const tm = world.telemetry(0, 0)
    const lines = overlayLines(tm)
    expect(lines[0]).toMatch(/^PHYSICS +analytic fallback/)
    expect(lines[1]).toMatch(/dune_sand · μs 0\.60 μk 0\.50/)
    expect(lines[2]).toMatch(/18\.0° of 32\.0° repose · holds/)
    expect(lines.some((l) => l.startsWith('SAND'))).toBe(true)
  })
})
