import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import {
  cellCoordsFor, cellOriginFor, createCameraRebaseHook, createFloatingOrigin, createRapierRebaseHook, createShadowCascadeRebaseHook,
  createTileRootRebaseHook, DEFAULT_HYSTERESIS_RATIO, float32UlpAt, FLOATING_ORIGIN_CELL, localToWorld, snapShadowLight, snapShadowTexel, worldToLocal,
} from './floatingOrigin.js'

const TATOOINE_RADIUS = 5232500
const v3 = (v) => [v.x, v.y, v.z]
const isPositiveZero = (v) => Object.is(v, 0)

describe('floating-origin cell math', () => {
  it('snaps to exact 4096 m cells, negative coordinates and Vector3s alike, -0 read as 0', () => {
    expect(FLOATING_ORIGIN_CELL).toBe(4096)
    expect(Math.fround(FLOATING_ORIGIN_CELL)).toBe(FLOATING_ORIGIN_CELL)
    expect(DEFAULT_HYSTERESIS_RATIO).toBe(0.25)
    expect(cellCoordsFor([3 * 4096 + 100, -2 * 4096 - 100, 2047])).toEqual([3, -2, 0])
    expect(cellOriginFor([3 * 4096 + 100, -2 * 4096 - 100, 2047])).toEqual([12288, -8192, 0])
    expect(cellCoordsFor(new THREE.Vector3(-6000, 6200, -2049))).toEqual([-1, 2, -1])
    expect(cellOriginFor(new THREE.Vector3(-6000, 6200, -2049))).toEqual([-4096, 8192, -4096])
    // Math.round's ties go up: +2048 is cell 1, -2048 is cell 0 (and never -0)
    expect(cellCoordsFor([2048, -2048, 0])).toEqual([1, 0, 0])
    for (const v of [...cellCoordsFor([-0, -1, -2047]), ...cellOriginFor([-0, -1, -2048])]) expect(isPositiveZero(v)).toBe(true)
    expect(cellOriginFor([TATOOINE_RADIUS, 0, 0])).toEqual([1277 * 4096, 0, 0])
    expect(cellOriginFor([10, 10, 10], 1024)).toEqual([0, 0, 0])
    expect(() => cellCoordsFor([0, 0, 0], 0)).toThrow(RangeError)
  })

  it('round-trips world and local in float64, arrays and Vector3s, at the planet’s own distances', () => {
    const world = [TATOOINE_RADIUS + 0.123, -3001.5, 7000000.25]
    const origin = cellOriginFor(world)
    const local = worldToLocal(world, origin)
    for (const v of local) expect(Math.abs(v)).toBeLessThanOrEqual(2048)
    expect(localToWorld(local, origin)).toEqual(world)
    const out = new THREE.Vector3()
    expect(worldToLocal(new THREE.Vector3(...world), new THREE.Vector3(...origin), out)).toBe(out)
    expect(v3(out)).toEqual(local)
    const back = localToWorld(out, origin, new THREE.Vector3())
    expect(v3(back)).toEqual(world)
    const typed = worldToLocal(world, origin, new Float64Array(3))
    expect([...typed]).toEqual(local)
    for (const v of worldToLocal([-0, 0, -0], [0, -0, 0])) expect(isPositiveZero(v)).toBe(true)
    for (const v of localToWorld([-0, -0, 0], [-0, -0, -0])) expect(isPositiveZero(v)).toBe(true)
  })

  it('knows the float32 spacing exactly', () => {
    expect(float32UlpAt(TATOOINE_RADIUS)).toBe(0.5)
    expect(float32UlpAt(-TATOOINE_RADIUS)).toBe(0.5)
    expect(float32UlpAt(2048)).toBe(2 ** -12)
    expect(float32UlpAt(3072)).toBe(2 ** -12)
    expect(float32UlpAt(4095.9)).toBe(2 ** -12)
    expect(float32UlpAt(4096)).toBe(2 ** -11)
    expect(float32UlpAt(1)).toBe(2 ** -23)
    expect(float32UlpAt(0)).toBe(2 ** -149)
    expect(float32UlpAt(Infinity)).toBe(Infinity)
    expect(float32UlpAt(NaN)).toBeNaN()
    // the spacing is the gap to the next float32 up
    for (const v of [1.5, 777.25, 3000, TATOOINE_RADIUS, 1e20]) {
      const f = Math.fround(v)
      expect(Math.fround(f + float32UlpAt(v))).toBe(f + float32UlpAt(v))
      expect(Math.fround(f + float32UlpAt(v) / 2)).toBe(f)
    }
  })
})

describe('the floating-origin controller', () => {
  it('holds every float32 position under 0.25 mm of spacing across 1:1 planetary distances', () => {
    // un-rebased: a float32 at Tatooine's radius is 0.5 m apart
    expect(float32UlpAt(TATOOINE_RADIUS)).toBe(0.5)
    const fo = createFloatingOrigin({ initialWorld: [0, TATOOINE_RADIUS, 0] })
    expect(fo.origin).toEqual([0, 1277 * 4096, 0])
    // a 60 km walk over the surface, a step of 7.3 m and a rise of 0.37 m a frame
    let worstUlp = 0, worstLocal = 0, worstRaw = 0, worstRebased = 0
    for (let i = 0; i < 8200; i++) {
      const camera = [i * 7.3, TATOOINE_RADIUS + i * 0.37, -i * 1.1]
      const { localCamera } = fo.update(camera)
      for (const v of localCamera) {
        worstLocal = Math.max(worstLocal, Math.abs(v))
        worstUlp = Math.max(worstUlp, float32UlpAt(v))
      }
      // a vertex 1.234 m from the eye, the difference a shader takes in float32
      const vertex = camera.map((c) => c + 1.234)
      const raw = vertex.map((p, k) => Math.abs(Math.fround(p) - Math.fround(camera[k]) - 1.234))
      const local = fo.worldToLocal(vertex)
      const rebased = local.map((p, k) => Math.abs(Math.fround(p) - Math.fround(localCamera[k]) - 1.234))
      worstRaw = Math.max(worstRaw, ...raw)
      worstRebased = Math.max(worstRebased, ...rebased)
    }
    expect(fo.rebaseCount).toBeGreaterThan(10)
    expect(worstLocal).toBeLessThanOrEqual(3072)
    expect(worstUlp).toBeLessThanOrEqual(0.00025)
    expect(worstRaw).toBeGreaterThan(0.2)
    expect(worstRebased).toBeLessThan(0.00025)
    // with no margin the camera stays within half a cell
    const tight = createFloatingOrigin({ hysteresis: 0, initialWorld: [0, TATOOINE_RADIUS, 0] })
    for (let i = 0; i < 2000; i++) {
      const { localCamera } = tight.update([i * 31.7, TATOOINE_RADIUS - i * 3.1, i * 11.9])
      for (const v of localCamera) expect(Math.abs(v)).toBeLessThanOrEqual(2048)
    }
    // the origin a shader reads is exact in float32 at this distance: a whole number of cells
    expect(Math.fround(fo.origin[1])).toBe(fo.origin[1])
    expect(v3(fo.uniform.value)).toEqual(fo.origin)
  })

  it('does not thrash at a cell edge, rebases once past 3072 m and snaps at once on a teleport', () => {
    const fo = createFloatingOrigin()
    const events = []
    fo.registerHook('log', (e) => events.push(e))
    for (let i = 0; i < 200; i++) fo.update([2048 + (i % 2 ? 10 : -10), 0, 0])
    expect(fo.rebaseCount).toBe(0)
    expect(fo.origin).toEqual([0, 0, 0])
    // without a margin the same jitter rebases every frame
    const thrash = createFloatingOrigin({ hysteresis: 0 })
    for (let i = 0; i < 200; i++) thrash.update([2048 + (i % 2 ? 10 : -10), 0, 0])
    expect(thrash.rebaseCount).toBe(199)
    // 3062 holds; 3082 is past 4096 * 0.75 and moves once, and jitter there holds after
    expect(fo.update([3062, 0, 0]).rebased).toBe(false)
    const moved = fo.update([3082, 0, 0])
    expect(moved).toMatchObject({ rebased: true, delta: [4096, 0, 0], origin: [4096, 0, 0], cell: [1, 0, 0], localCamera: [-1014, 0, 0], rebaseCount: 1 })
    for (let i = 0; i < 200; i++) fo.update([3072 + (i % 2 ? 10 : -10), 0, 0])
    expect(fo.rebaseCount).toBe(1)
    // a teleport snaps straight to its own cell, one rebase, whatever the distance
    const jump = fo.update([100000, -50000, 3])
    expect(jump.origin).toEqual([24 * 4096, -12 * 4096, 0])
    expect(jump.delta).toEqual([24 * 4096 - 4096, -12 * 4096, 0])
    expect(jump.localCamera).toEqual([100000 - 98304, -50000 + 49152, 3])
    expect(fo.rebaseCount).toBe(2)
    expect(events).toHaveLength(2)
    expect(events[1]).toMatchObject({ prevOrigin: [4096, 0, 0], nextOrigin: [98304, -49152, 0], prevCell: [1, 0, 0], cell: [24, -12, 0], rebaseCount: 2, cellSize: 4096 })
    expect(Object.isFrozen(events[1]) && Object.isFrozen(events[1].delta)).toBe(true)
    // a margin of half a cell or more is capped at one whole cell
    const wide = createFloatingOrigin({ hysteresis: 0.75 })
    expect(wide.update([4000, 0, 0]).rebased).toBe(false)
    expect(wide.update([4097, 0, 0]).origin).toEqual([4096, 0, 0])
  })

  it('setOrigin snaps past the margin, fires only on a change, and keeps the uniform in step', () => {
    const node = { value: new THREE.Vector3(9, 9, 9) }
    const fo = createFloatingOrigin({ initialWorld: new THREE.Vector3(5000, 0, -5000), uniformNode: node })
    expect(fo.uniform).toBe(node)
    expect(v3(node.value)).toEqual([4096, 0, -4096])
    const hook = vi.fn()
    fo.registerHook('h', hook)
    expect(fo.setOrigin([4200, 10, -4000]).rebased).toBe(false)
    expect(hook).not.toHaveBeenCalled()
    const r = fo.setOrigin([2100, 0, 0])
    expect(r).toMatchObject({ rebased: true, delta: [-4096 + 4096, 0, 4096], origin: [4096, 0, 0], localCamera: [-1996, 0, 0] })
    expect(hook).toHaveBeenCalledTimes(1)
    expect(v3(node.value)).toEqual([4096, 0, 0])
    expect(fo.worldToLocal([4100, 1, 2])).toEqual([4, 1, 2])
    expect(fo.localToWorld([4, 1, 2])).toEqual([4100, 1, 2])
    expect(v3(fo.worldToLocal(new THREE.Vector3(4100, 1, 2), new THREE.Vector3()))).toEqual([4, 1, 2])
    expect(() => fo.update([NaN, 0, 0])).toThrow(RangeError)
    // the default uniform is a TSL node holding the origin
    const own = createFloatingOrigin({ initialWorld: [0, 0, 9000] })
    expect(own.uniform.isNode).toBe(true)
    expect(v3(own.uniform.value)).toEqual([0, 0, 8192])
  })

  it('calls hooks in registration order; unsubscribe, unregisterHook and dispose remove them', () => {
    const fo = createFloatingOrigin()
    const order = []
    const offA = fo.registerHook('a', () => order.push('a'))
    fo.registerHook('b', () => order.push('b'))
    fo.registerHook('c', () => order.push('c'))
    expect(fo.getState().hookNames).toEqual(['a', 'b', 'c'])
    fo.update([5000, 0, 0])
    expect(order).toEqual(['a', 'b', 'c'])
    offA()
    expect(fo.unregisterHook('b')).toBe(true)
    expect(fo.unregisterHook('b')).toBe(false)
    order.length = 0
    fo.update([0, 0, 0])
    expect(order).toEqual(['c'])
    // re-registering a name puts it last
    fo.registerHook('a', () => order.push('a2'))
    fo.registerHook('c', () => order.push('c2'))
    expect(fo.getState().hookNames).toEqual(['a', 'c'])
    const state = fo.getState()
    expect(state).toMatchObject({ cellSize: 4096, hysteresis: 0.25, origin: [0, 0, 0], cell: [0, 0, 0], rebaseCount: 2 })
    expect(Object.isFrozen(state) && Object.isFrozen(state.origin) && Object.isFrozen(state.hookNames)).toBe(true)
    fo.dispose()
    expect(fo.getState().hookNames).toEqual([])
    order.length = 0
    fo.update([9000, 0, 0])
    expect(order).toEqual([])
  })

  it('tells every hook of a move even if one throws, then passes the throw on', () => {
    const fo = createFloatingOrigin()
    const seen = []
    fo.registerHook('bad', () => { throw new Error('bad hook') })
    fo.registerHook('good', (e) => seen.push(e.nextOrigin))
    expect(() => fo.update([5000, 0, 0])).toThrow('bad hook')
    expect(seen).toEqual([[4096, 0, 0]])
    expect(fo.origin).toEqual([4096, 0, 0])
    fo.registerHook('worse', () => { throw new Error('worse') })
    expect(() => fo.update([0, 0, 0])).toThrow(AggregateError)
  })

  it('withRebasedFrame draws about the origin and puts root and camera back, even when the draw throws', () => {
    const fo = createFloatingOrigin({ initialWorld: [TATOOINE_RADIUS, 0, 0] })
    const root = new THREE.Group()
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(TATOOINE_RADIUS + 0.75, 2, -3)
    const seen = fo.withRebasedFrame(root, camera, () => {
      expect(v3(root.position)).toEqual([-1277 * 4096, 0, 0])
      expect(v3(camera.position)).toEqual([TATOOINE_RADIUS + 0.75 - 1277 * 4096, 2, -3])
      expect(camera.matrixWorld.elements[12]).toBe(camera.position.x)
      return 'drawn'
    })
    expect(seen).toBe('drawn')
    expect(v3(root.position)).toEqual([0, 0, 0])
    expect(v3(camera.position)).toEqual([TATOOINE_RADIUS + 0.75, 2, -3])
    expect(() => fo.withRebasedFrame(root, camera, () => { throw new Error('draw failed') })).toThrow('draw failed')
    expect(v3(root.position)).toEqual([0, 0, 0])
    expect(v3(camera.position)).toEqual([TATOOINE_RADIUS + 0.75, 2, -3])
    expect(camera.matrixWorld.elements[12]).toBe(TATOOINE_RADIUS + 0.75)
    expect(root.matrixWorld.elements[12]).toBe(0)
  })
})

describe('rebase hooks', () => {
  it('moves a local-frame camera and its controls’ target, and resets temporal history', () => {
    const fo = createFloatingOrigin()
    const camera = new THREE.PerspectiveCamera()
    const controls = { target: new THREE.Vector3(10, 0, 10) }
    const resets = []
    const onResetTemporal = (e) => {
      // the hook brought the matrix up to date before telling
      expect(camera.matrixWorld.elements[12]).toBe(camera.position.x)
      resets.push(e.rebaseCount)
    }
    fo.registerHook('camera', createCameraRebaseHook(camera, { target: controls, onResetTemporal }))
    // the camera flies in the local frame; its world position is local + origin
    for (let i = 0; i < 400; i++) {
      camera.position.x += 25
      camera.position.z -= 7
      const world = fo.localToWorld(camera.position)
      fo.update(world)
      expect(fo.localToWorld(camera.position)).toEqual(world)
    }
    expect(fo.rebaseCount).toBeGreaterThan(0)
    expect(resets).toEqual(Array.from({ length: fo.rebaseCount }, (_, i) => i + 1))
    expect(v3(controls.target)).toEqual(fo.worldToLocal([10, 0, 10]))
    for (const v of v3(camera.position)) expect(Math.abs(v)).toBeLessThanOrEqual(3072)
    // a bare Vector3 target is moved as well
    const target = new THREE.Vector3(1, 2, 3)
    createCameraRebaseHook(new THREE.Object3D(), { target })({ delta: [4096, 0, -4096] })
    expect(v3(target)).toEqual([1 - 4096, 2, 3 + 4096])
  })

  it('puts a tile root at -origin, and each anchored tile at its anchor less the origin', () => {
    const fo = createFloatingOrigin()
    const root = new THREE.Group()
    fo.registerHook('root', createTileRootRebaseHook(root))
    const tiles = new Map([
      ['a', { object: new THREE.Mesh(), worldOrigin: [TATOOINE_RADIUS, 12.5, -4096 * 3] }],
      ['b', { object: new THREE.Object3D(), worldOrigin: new THREE.Vector3(TATOOINE_RADIUS + 512, 0, 0) }],
    ])
    fo.registerHook('tiles', createTileRootRebaseHook(tiles))
    const list = [{ object: new THREE.Object3D(), worldOrigin: [-8192, 0, 100] }, null]
    fo.registerHook('list', createTileRootRebaseHook(list))
    fo.setOrigin([TATOOINE_RADIUS, 0, 0])
    expect(v3(root.position)).toEqual([-1277 * 4096, 0, 0])
    expect(root.matrixWorld.elements[12]).toBe(-1277 * 4096)
    expect(v3(tiles.get('a').object.position)).toEqual([TATOOINE_RADIUS - 1277 * 4096, 12.5, -4096 * 3])
    expect(v3(tiles.get('b').object.position)).toEqual([TATOOINE_RADIUS + 512 - 1277 * 4096, 0, 0])
    expect(tiles.get('a').object.matrixWorld.elements[12]).toBe(TATOOINE_RADIUS - 1277 * 4096)
    expect(v3(list[0].object.position)).toEqual([-8192 - 1277 * 4096, 0, 100])
    // a tile added later is read on the next move
    tiles.set('c', { object: new THREE.Object3D(), worldOrigin: [TATOOINE_RADIUS + 9000, 0, 0] })
    fo.update([TATOOINE_RADIUS + 9000, 0, 0])
    expect(v3(tiles.get('c').object.position)).toEqual([TATOOINE_RADIUS + 9000 - fo.origin[0], 0, 0])
    expect(() => createTileRootRebaseHook(null)).toThrow(TypeError)
  })

  it('shifts Rapier bodies and body records without waking them or touching their velocities', () => {
    const rapierBody = (x, y, z) => ({
      t: { x, y, z }, sleeping: true, vel: { x: 1, y: 0, z: -2 }, wakes: [],
      translation() { return { ...this.t } },
      setTranslation(t, wakeUp) { this.t = { ...t }; this.wakes.push(wakeUp); if (wakeUp) this.sleeping = false },
      linvel() { return this.vel },
    })
    const a = rapierBody(100, 5, -30)
    const record = { p: [2000, 1, 1], v: [0.5, 0, 0], sleeping: true }
    const shifts = []
    const fo = createFloatingOrigin()
    const sync = createRapierRebaseHook({ bodies: new Map([[1, a], [2, record]]), onShift: (s) => shifts.push(s) })
    fo.registerHook('physics', sync)
    fo.update([5000, 0, -9000])
    expect(a.t).toEqual({ x: 100 - 4096, y: 5, z: -30 + 8192 })
    expect(a.wakes).toEqual([false])
    expect(a.sleeping).toBe(true)
    expect(a.linvel()).toEqual({ x: 1, y: 0, z: -2 })
    expect(record).toEqual({ p: [2000 - 4096, 1, 8192 + 1], v: [0.5, 0, 0], sleeping: true })
    expect(sync.physicsOrigin).toEqual([4096, 0, -8192])
    expect(sync.offset).toEqual([0, 0, 0])
    expect(shifts).toEqual([{ delta: [4096, 0, -8192], nextOrigin: [4096, 0, -8192], physicsOrigin: [4096, 0, -8192] }])
    // physics follows render: a render-frame position is the physics position
    expect(sync.renderToPhysics([1, 2, 3])).toEqual([1, 2, 3])
    // bodies may be handed in as a function returning the live list
    const live = [{ p: [0, 0, 0] }]
    const lazy = createRapierRebaseHook({ bodies: () => live })
    lazy({ delta: [4096, 0, 0], nextOrigin: [4096, 0, 0] })
    expect(live[0].p).toEqual([-4096, 0, 0])
  })

  it('keeps a still physics world’s offset to the render frame in float64', () => {
    // physics anchored at the surface; the render frame moves on without it
    const anchor = [0, 1277 * 4096, 0]
    const fo = createFloatingOrigin({ initialWorld: anchor })
    const sync = createRapierRebaseHook({ physicsOrigin: anchor, renderOrigin: fo.origin })
    fo.registerHook('physics', sync)
    expect(sync.renderToPhysics([10, 20, 30])).toEqual([10, 20, 30])
    fo.update([9000, 1277 * 4096, -100])
    expect(sync.physicsOrigin).toEqual(anchor)
    expect(sync.renderOrigin).toEqual([8192, 1277 * 4096, 0])
    expect(sync.offset).toEqual([8192, 0, 0])
    const local = [808.25, 1.5, -100]
    const phys = sync.renderToPhysics(local)
    expect(phys).toEqual([9000.25, 1.5, -100])
    expect(sync.physicsToRender(phys)).toEqual(local)
    expect(v3(sync.physicsToRender(phys, new THREE.Vector3()))).toEqual(local)
  })

  it('snaps shadow texels and holds each cascade’s light direction across a move', () => {
    expect(snapShadowTexel(1.3, 0.5)).toBe(1.5)
    expect(snapShadowTexel(-0.3, 0.5)).toBe(-0.5)
    expect(isPositiveZero(snapShadowTexel(-0.2, 0.5))).toBe(true)
    expect(snapShadowTexel(-12.9, 8)).toBe(-16)
    expect(snapShadowTexel(3.3, 0)).toBe(3.3)
    const sun = new THREE.Vector3(0.31, 0.82, -0.48).normalize()
    const texels = [0.125, 0.5, 2.0, 8.0]
    const lights = texels.map((_, i) => {
      const light = new THREE.DirectionalLight()
      light.target.position.set(1500 + i * 3.7, 12.3, -2200.1)
      light.position.copy(light.target.position).addScaledVector(sun, 400 + i * 100)
      return light
    })
    const before = lights.map((l) => ({ p: l.position.clone(), t: l.target.position.clone() }))
    const fo = createFloatingOrigin()
    fo.registerHook('shadows', createShadowCascadeRebaseHook(lights))
    fo.update([3500, 0, -3500])
    const delta = [4096, 0, -4096]
    lights.forEach((light, i) => {
      const texel = texels[i]
      const shifted = before[i].p.clone().sub(new THREE.Vector3(...delta))
      // the snap moves less than a texel across the light's view, never along it
      const fix = light.position.clone().sub(shifted)
      const dir = light.target.position.clone().sub(light.position).normalize()
      expect(fix.length()).toBeLessThanOrEqual(texel * Math.SQRT1_2 + 1e-9)
      expect(Math.abs(fix.dot(dir))).toBeLessThan(1e-9)
      // the direction is the light's own
      expect(dir.dot(sun)).toBeCloseTo(-1, 12)
      expect(light.target.position.clone().sub(light.position).length()).toBeCloseTo(400 + i * 100, 9)
      // the eye sits on a whole texel in the shadow camera's frame
      const m = new THREE.Matrix4().lookAt(light.position, light.target.position, light.shadow.camera.up)
      const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3()
      m.extractBasis(x, y, z)
      for (const axis of [x, y]) {
        const u = light.position.dot(axis) / texel
        expect(Math.abs(u - Math.round(u))).toBeLessThan(1e-6)
      }
      expect(light.matrixWorld.elements[12]).toBe(light.position.x)
    })
    // snapping again changes nothing
    for (const [i, light] of lights.entries()) {
      for (const v of snapShadowLight(light, texels[i])) expect(Math.abs(v)).toBeLessThan(1e-6)
    }
  })

  it('moves a target two lights share once, and a single light alone', () => {
    const shared = new THREE.Object3D()
    shared.position.set(100, 0, 100)
    const a = new THREE.DirectionalLight(), b = new THREE.DirectionalLight()
    a.target = shared
    b.target = shared
    a.position.set(300, 500, 100)
    b.position.set(100, 500, 300)
    createShadowCascadeRebaseHook([a, b], { texelSizes: [0.5] })({ delta: [4096, 0, 0] })
    expect(Math.abs(shared.position.x - (100 - 4096))).toBeLessThan(0.5)
    // b shares a's already-snapped target: it is shifted, not snapped, and keeps its own place
    expect(v3(b.position)).toEqual([100 - 4096, 500, 300])
    const solo = new THREE.DirectionalLight()
    solo.position.set(10, 50, 10)
    solo.target.position.set(0, 0, 0)
    createShadowCascadeRebaseHook(solo)({ delta: [0, 0, 4096] })
    expect(solo.target.position.z).toBeCloseTo(-4096, 0)
    expect(solo.position.clone().sub(solo.target.position).toArray().map((v) => Math.round(v * 1e9) / 1e9)).toEqual([10, 50, 10])
  })
})
