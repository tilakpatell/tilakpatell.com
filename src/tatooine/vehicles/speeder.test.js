import { describe, expect, it } from 'vitest'
import { createTatooinePhysicsWorld } from '../physics/tatooinePhysicsWorld.js'
import { PHYSICS_IDS } from '../physics/surfacePhysics.js'
import { createSpeederController, readSpeederInput, SPEEDER_ULTRA } from './speederController.js'

const flatGround = (x, z, out = [0, 0, 1, 0]) => {
  out[0] = 0
  out[1] = 0
  out[2] = 1
  out[3] = 0
  return out
}

const makeWorld = (surfaceId = PHYSICS_IDS.sand, ground = flatGround) =>
  createTatooinePhysicsWorld({
    ground,
    surfaceAt: () => surfaceId,
    wind: null,
  })

describe('hover-speeder controller (wired to tatooinePhysicsWorld.speeder)', () => {
  it('reads keyboard inputs cleanly for throttle, steer, boost, and drift', () => {
    const keys = new Set(['KeyW', 'KeyD', 'ShiftLeft', 'Space'])
    expect(readSpeederInput(keys)).toEqual({ throttle: 1, steer: 1, boost: true, drift: true })
    expect(readSpeederInput(new Set(['KeyS', 'KeyA']))).toEqual({ throttle: -0.75, steer: -1, boost: false, drift: false })
  })

  it('accelerates faster on hardpan than loose dune sand, and kicks up thicker wake on dune sand', () => {
    const hardWorld = makeWorld(PHYSICS_IDS.hardpan)
    const duneWorld = makeWorld(PHYSICS_IDS.dune_sand)
    const hard = createSpeederController({ physicsWorld: hardWorld, sampleGround: flatGround, surfaceAt: () => PHYSICS_IDS.hardpan })
    const dune = createSpeederController({ physicsWorld: duneWorld, sampleGround: flatGround, surfaceAt: () => PHYSICS_IDS.dune_sand })
    hard.mount()
    dune.mount()
    hard.setScriptedInput({ throttle: 1, steer: 0, boost: false, drift: false })
    dune.setScriptedInput({ throttle: 1, steer: 0, boost: false, drift: false })

    for (let i = 0; i < 180; i++) {
      hard.update(1 / 60)
      dune.update(1 / 60)
    }

    expect(hard.state.speed).toBeGreaterThan(dune.state.speed)
    expect(hard.state.speed).toBeGreaterThan(15)
    expect(dune.state.wakeIntensity).toBeGreaterThan(hard.state.wakeIntensity)
    expect(dune.state.dust).toBeGreaterThan(hard.state.dust)
  })

  it('boost raises thrust, speed, heat shimmer, and dynamic chase FOV', () => {
    const world = makeWorld(PHYSICS_IDS.hardpan)
    const ctrl = createSpeederController({ physicsWorld: world, sampleGround: flatGround, surfaceAt: () => PHYSICS_IDS.hardpan })
    ctrl.mount()
    ctrl.setScriptedInput({ throttle: 1, steer: 0, boost: false, drift: false })
    for (let i = 0; i < 90; i++) ctrl.update(1 / 60)
    const cruiseSpeed = ctrl.state.speed
    const cruiseFov = ctrl.state.camFov
    const cruiseHeat = ctrl.state.heatShimmer

    ctrl.setScriptedInput({ throttle: 1, steer: 0, boost: true, drift: false })
    for (let i = 0; i < 90; i++) ctrl.update(1 / 60)

    expect(ctrl.state.speed).toBeGreaterThan(cruiseSpeed)
    expect(ctrl.state.camFov).toBeGreaterThan(cruiseFov)
    expect(ctrl.state.camFov).toBeLessThanOrEqual(SPEEDER_ULTRA.maxFov)
    expect(ctrl.state.heatShimmer).toBeGreaterThan(cruiseHeat)
  })

  it('banks smoothly into high-speed turns and stays above ground over dune crests', () => {
    const duneGround = (x, z, out = [0, 0, 1, 0]) => {
      const h = 4 * Math.sin(x * 0.08)
      const dh = 4 * 0.08 * Math.cos(x * 0.08)
      const inv = 1 / Math.hypot(-dh, 1)
      out[0] = h
      out[1] = -dh * inv
      out[2] = inv
      out[3] = 0
      return out
    }
    const world = makeWorld(PHYSICS_IDS.dune_sand, duneGround)
    const ctrl = createSpeederController({
      physicsWorld: world,
      sampleGround: duneGround,
      surfaceAt: () => PHYSICS_IDS.dune_sand,
      initial: { x: 0, z: 0, yaw: 90 },
    })
    ctrl.mount()
    ctrl.setScriptedInput({ throttle: 1, steer: 1, boost: true, drift: false })

    let sawBank = false
    for (let i = 0; i < 120; i++) {
      ctrl.update(1 / 60)
      const g = duneGround(ctrl.state.x, ctrl.state.z)
      expect(ctrl.state.y).toBeGreaterThanOrEqual(g[0] + 0.3)
      const cg = duneGround(ctrl.state.camX, ctrl.state.camZ)
      expect(ctrl.state.camY).toBeGreaterThanOrEqual(cg[0] + 0.85)
      if (Math.abs(ctrl.state.bankRad) > 0.15) sawBank = true
    }
    expect(sawBank).toBe(true)
    expect(ctrl.state.bankRad).toBeLessThan(0) // steering right banks right (-Z roll)
  })

  it('scales dust wake across surfacePhysics.js classes (dune_sand > sand > hardpan > rock > mud)', () => {
    const measure = (id) => {
      const w = makeWorld(id)
      const c = createSpeederController({ physicsWorld: w, sampleGround: flatGround, surfaceAt: () => id })
      c.mount()
      c.setScriptedInput({ throttle: 1, steer: 0, boost: false, drift: false })
      for (let i = 0; i < 60; i++) c.update(1 / 60)
      return c.state.wakeIntensity
    }
    const wDune = measure(PHYSICS_IDS.dune_sand)
    const wSand = measure(PHYSICS_IDS.sand)
    const wHard = measure(PHYSICS_IDS.hardpan)
    const wRock = measure(PHYSICS_IDS.rock)
    const wMud = measure(PHYSICS_IDS.mud)

    expect(wDune).toBeGreaterThan(wSand)
    expect(wSand).toBeGreaterThan(wHard)
    expect(wHard).toBeGreaterThan(wRock)
    expect(wRock).toBeGreaterThan(wMud)
  })

  it('mounts and dismounts cleanly without breaking walk or fly modes', () => {
    const world = makeWorld(PHYSICS_IDS.sand)
    const ctrl = createSpeederController({
      physicsWorld: world,
      sampleGround: flatGround,
      initial: { x: 10, z: 10, yaw: 0 },
    })
    const player = { x: 12, z: 12, yaw: 45, pitch: 0, eye: 1.7, mode: 'walk', onShot: true }

    ctrl.toggleMount(player)
    expect(ctrl.state.mounted).toBe(true)
    expect(player.mode).toBe('speeder')
    expect(player.onShot).toBe(false)

    // Dismount to walk
    ctrl.toggleMount(player)
    expect(ctrl.state.mounted).toBe(false)
    expect(player.mode).toBe('walk')
    expect(Math.hypot(player.x - ctrl.state.x, player.z - ctrl.state.z)).toBeGreaterThan(2)

    // Mount again, then dismount directly into fly mode (KeyF handoff)
    ctrl.mount(player)
    expect(player.mode).toBe('speeder')
    ctrl.dismount(player, 'fly')
    expect(ctrl.state.mounted).toBe(false)
    expect(player.mode).toBe('fly')
    expect(player.eye).toBeGreaterThanOrEqual(8)
  })
})
