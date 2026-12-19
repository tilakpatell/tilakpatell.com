// Tatooine's physics on the real Rapier, as the page hands it in (Tatooine.jsx
// passes lib/physics/engine.js's loadEngine to the world). These live beside
// the page, not in src/tatooine: the world's import fence keeps the package,
// and so its loader, out of every file there, tests included.
import { describe, expect, it } from 'vitest'
import { loadEngine } from '../lib/physics/engine.js'
import { createLiftedGround } from '../tatooine/land/cliffRelief.js'
import { SAND_ALBEDO } from '../tatooine/sky/light.js'
import { MEASURED } from '../tatooine/land/albedo.js'
import { boxPlanes } from '../tatooine/models/collide.js'
import { PHYSICS_IDS } from '../tatooine/physics/surfacePhysics.js'
import { createTatooinePhysicsWorld, makeBody } from '../tatooine/physics/tatooinePhysicsWorld.js'

const DEG = Math.PI / 180
const incline = (deg) => (x) => -Math.tan(deg * DEG) * x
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
const onRapier = async (h, id) => {
  const R = await loadEngine({ simd: false })
  return createTatooinePhysicsWorld({ ground: groundOf(h), heightFn: h, surfaceAt: () => id, rapier: R })
}
const run = (world, seconds, focus = [0, 0]) => {
  for (let t = 0; t < seconds; t += 1 / 60) world.step(1 / 60, focus)
}

describe('Tatooine physics on Rapier 0.21', () => {
  it('drops a boulder onto the heightfield chunk and rests it at the ground', async () => {
    const world = await onRapier(() => 3, PHYSICS_IDS.hardpan)
    expect(world.backend).toBe('rapier')
    const b = world.addBody({ kind: 'boulder', p: [5, 10, 5], size: 1 })
    run(world, 3, [5, 5])
    expect(b.p[1]).toBeGreaterThan(3 + b.radius - 0.08)
    expect(b.p[1]).toBeLessThan(3 + b.radius + 0.08)
    world.dispose()
  })

  it('rolls a boulder down a rock ramp and stops it at the cliff across the ramp', async () => {
    const world = await onRapier(incline(35), PHYSICS_IDS.rock)
    world.addStatic({ planes: boxPlanes([14, -10, 8], [2, 20, 20]), c: [14, -10, 8], r: 28 })
    const b = world.addBody({ kind: 'boulder', p: [0, 0.6, 8], size: 1.2 })
    let peak = 0, maxX = -Infinity
    for (let t = 0; t < 10; t += 1 / 60) {
      world.step(1 / 60, [4, 8])
      peak = Math.max(peak, Math.hypot(...b.v))
      maxX = Math.max(maxX, b.p[0])
    }
    expect(peak).toBeGreaterThan(4)
    expect(maxX).toBeLessThan(12 - b.radius + 0.1)
    expect(b.p[0]).toBeGreaterThan(5)
    world.dispose()
  })

  it('lets a block slide on a 33° dune face and hold on 33° rock (the ground’s friction, combined by the lesser)', async () => {
    const slide = async (id) => {
      const world = await onRapier(incline(33), id)
      const b = makeBody({ kind: 'crate', p: [0, 0.32, 6], size: 0.6 })
      Object.assign(b, { shape: 'box', half: [0.35, 0.25, 0.35], muS: 1, muK: 1, angularity: 1 })
      b.q = [0, 0, Math.sin(-33 * DEG / 2), Math.cos(-33 * DEG / 2)]
      world.addBody(b)
      run(world, 2, [0, 6])
      const x = b.p[0]
      world.dispose()
      return x
    }
    // μ 0.6 on tan 33° = 0.65: a = g (sin 33° − 0.6 cos 33°) ≈ 0.41 m/s², some 0.7 m of x in two seconds
    expect(await slide(PHYSICS_IDS.dune_sand)).toBeGreaterThan(0.45)
    expect(Math.abs(await slide(PHYSICS_IDS.rock))).toBeLessThan(0.15)
  })

  it('takes every body across when the page’s Rapier arrives late', async () => {
    const h = () => 0
    const world = createTatooinePhysicsWorld({ ground: groundOf(h), heightFn: h, surfaceAt: () => PHYSICS_IDS.hardpan })
    const b = world.addBody({ kind: 'crate', p: [1, 0.46, 1], size: 0.9, v: [2, 0, 0] })
    run(world, 0.25, [1, 1])
    expect(world.backend).toBe('analytic')
    const x = b.p[0]
    world.useRapier(await loadEngine({ simd: false }))
    expect(world.backend).toBe('rapier')
    run(world, 0.25, [1, 1])
    expect(b.p[0]).toBeGreaterThan(x)
    expect(world.telemetry(1, 1).backend).toBe('rapier')
    world.dispose()
  })

  it('holds a stone still where its land is not loaded, and lets it settle once the land comes in', async () => {
    const world = await onRapier(() => 3, PHYSICS_IDS.hardpan)
    // 300 m out: far past the chunks round the focus (64 m chunks, one ring)
    const far = world.addBody({ kind: 'boulder', p: [300, 3.6, 300], size: 1 })
    const near = world.addBody({ kind: 'boulder', p: [5, 6, 5], size: 1 })
    run(world, 3, [5, 5])
    expect(far.p[1]).toBeCloseTo(3.6, 3)
    expect(Math.hypot(...far.v)).toBe(0)
    expect(near.p[1]).toBeLessThan(3 + near.radius + 0.08)
    // the walker comes over: the land loads under it, and it drops the few cm to rest
    run(world, 3, [300, 300])
    expect(far.p[1]).toBeGreaterThan(3 + far.radius - 0.08)
    expect(far.p[1]).toBeLessThan(3 + far.radius + 0.08)
    world.dispose()
  })

  it('aligns sky SAND_ALBEDO with Sentinel-2 MEASURED.sand and seats boulders on the lifted cliff heightfield in Rapier', async () => {
    expect(SAND_ALBEDO).toEqual(MEASURED.sand)
    const mockGround = {
      classes: { names: ['sandstone', 'sand'] },
      share: (name) => (name === 'sandstone' ? 1 : 0),
      sample: (x, _z, out = [0, 0, 0, 0]) => {
        const h = Math.max(0, Math.min(25, x * 0.45))
        const gx = x > 0 && x < 55 ? 0.45 : 0
        const inv = 1 / Math.hypot(gx, 1)
        out[0] = h; out[1] = -gx * inv; out[2] = inv; out[3] = 0
        return out
      },
    }
    const lifted = createLiftedGround(mockGround)
    const R = await loadEngine({ simd: false })
    const world = createTatooinePhysicsWorld({ ground: lifted.sample, heightFn: lifted.height, surfaceAt: () => PHYSICS_IDS.rock, rapier: R })
    const gy = lifted.height(12, 6)
    const b = world.addBody({ kind: 'boulder', p: [12, gy + 3, 6], size: 1.0 })
    run(world, 3, [12, 6])
    const finalGy = lifted.height(b.p[0], b.p[2])
    expect(b.p[1]).toBeGreaterThan(finalGy + b.radius - 0.35)
    expect(b.p[1]).toBeLessThan(finalGy + b.radius + 0.35)
    world.dispose()
  })
})
