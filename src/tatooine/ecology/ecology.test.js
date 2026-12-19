import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { resolveFixedAsset } from '../cast/fixedModels.js'
import {
  classifyGeologyBand, DEFAULT_ROADS, DEFAULT_SETTLEMENTS, distanceToPolyline2D, planDesertEcology, roadSdf,
  ROCK_ASPECT, sampleTerrainFeatures, settlementSdf, WIND_DIR,
} from './desertGeology.js'
import {
  createBrazierGeometry, createDesertScrubGeometry, createHoodooOutcropGeometry, createMarketAwningGeometry,
  createMoistureVaporatorGeometry, createRibcageGeometry, createStratifiedBoulderGeometry,
  createTalusScreeGeometry, createWadiCobbleGeometry,
} from './rockGeometry.js'
import {
  createSandstoneRockMaterial, createWindAwningMaterial,
} from './ecologyMaterials.js'
import { ACTOR_ASSETS, createLivingDesertEcology } from './livingTownDressing.js'

const DEG = Math.PI / 180
const flat = () => 0
// ridges and troughs every 80 m: slopes to 32 degrees, both signs of curvature
const waves = (x, z) => 8 * Math.sin((x * Math.PI * 2) / 80) + 0.6 * Math.sin(z / 23)
// a gentle apron under a steeper one
const aprons = (x) => (x < 0 ? Math.tan(18 * DEG) * x : Math.tan(30 * DEG) * x)
const bare = { roads: [], settlements: [] }

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const wavy = planDesertEcology({ heightFn: waves })
const level = planDesertEcology({ heightFn: flat })
const ramp = planDesertEcology({ heightFn: aprons, ...bare })
const of = (plan, type) => plan.rocks.filter((r) => r.type === type)

describe('terrain features', () => {
  it('measures slope and normal of a plane', () => {
    const f = sampleTerrainFeatures((x) => Math.tan(30 * DEG) * x, 5, 5)
    expect(f.slopeDeg).toBeCloseTo(30, 4)
    expect(f.curvature).toBeCloseTo(0, 6)
    expect(f.nx).toBeLessThan(0)
    expect(Math.hypot(f.nx, f.ny, f.nz)).toBeCloseTo(1)
  })

  it('counts ridges as positive curvature and troughs as negative', () => {
    expect(sampleTerrainFeatures((x) => -0.05 * x * x, 0, 0).curvature).toBeCloseTo(0.1)
    expect(sampleTerrainFeatures((x) => 0.05 * x * x, 0, 0).curvature).toBeCloseTo(-0.1)
  })

  it('classifies every band, with roads and pads first', () => {
    const band = (slopeDeg, curvature, extra) => classifyGeologyBand({ slopeDeg, curvature, ...extra })
    expect(band(18, 0)).toBe('talus_lower')
    expect(band(30, 0)).toBe('talus_upper')
    expect(band(20, 0.02)).toBe('ridge_outcrop')
    expect(band(4, -0.02)).toBe('wadi_wash')
    expect(band(3, 0)).toBe('desert_flat')
    expect(band(20, 0, { roadDist: 4 })).toBe('road_clear')
    expect(band(20, 0, { settlementDist: 2 })).toBe('settlement_clear')
  })

  it('measures distance to roads and pads', () => {
    expect(distanceToPolyline2D(5, 3, [[0, 0], [10, 0]])).toBeCloseTo(3)
    expect(distanceToPolyline2D(13, 4, [[0, 0], [10, 0]])).toBeCloseTo(5)
    expect(roadSdf(0, 0, [])).toBe(Infinity)
    const p = DEFAULT_SETTLEMENTS[0].pads[0]
    expect(settlementSdf(p.x, p.z)).toBeCloseTo(-p.r)
  })
})

describe('placement', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    expect(planDesertEcology({ heightFn: waves })).toEqual(wavy)
    expect(planDesertEcology({ heightFn: waves, seed: 7 }).rocks).not.toEqual(wavy.rocks)
  })

  it('keeps talus in the 14-36 degree breaks', () => {
    const talus = [...of(wavy, 'boulder'), ...of(wavy, 'scree'), ...of(ramp, 'boulder'), ...of(ramp, 'scree')]
    expect(talus.length).toBeGreaterThan(100)
    for (const r of talus) {
      expect(r.slopeDeg).toBeGreaterThanOrEqual(14)
      expect(r.slopeDeg).toBeLessThanOrEqual(36)
    }
  })

  it('sorts talus by size: big on the lower apron, scree above', () => {
    const lower = of(ramp, 'boulder'), upper = of(ramp, 'scree')
    expect(lower.length).toBeGreaterThan(20)
    expect(upper.length).toBeGreaterThan(lower.length)
    expect(mean(lower.map((r) => r.scale))).toBeGreaterThan(mean(upper.map((r) => r.scale)) + 1)
    for (const r of lower) expect(r.scale >= 1.8 && r.scale <= 4.2 && r.slopeDeg < 23).toBe(true)
    for (const r of upper) expect(r.scale >= 0.55 && r.scale <= 1.65 && r.slopeDeg >= 23).toBe(true)
  })

  it('stands outcrops on convex ridges and lays cobbles in concave troughs', () => {
    const hoodoos = of(wavy, 'hoodoo'), cobbles = of(wavy, 'cobble')
    expect(hoodoos.length).toBeGreaterThan(10)
    expect(cobbles.length).toBeGreaterThan(30)
    for (const r of hoodoos) expect(r.curvature).toBeGreaterThan(0.004)
    for (const r of cobbles) {
      expect(r.curvature).toBeLessThan(-0.006)
      expect(r.slopeDeg).toBeLessThan(12)
    }
  })

  it('seats every rock so no part of its footing floats', () => {
    for (const [plan, height] of [[wavy, waves], [ramp, aprons]]) {
      for (const r of plan.rocks) {
        expect(r.embed).toBeGreaterThanOrEqual(0.18)
        expect(r.embed).toBeLessThanOrEqual(0.32)
        expect(r.baseY).toBeLessThanOrEqual(r.groundY - r.embed * r.height + 1e-9)
        for (let k = 0; k < 8; k++) {
          const dx = Math.cos((k / 4) * Math.PI) * r.scale * 0.35, dz = Math.sin((k / 4) * Math.PI) * r.scale * 0.35
          const under = r.baseY - (r.up[0] * dx + r.up[2] * dz) / r.up[1]
          expect(under).toBeLessThanOrEqual(height(r.x + dx, r.z + dz) + 1e-9)
        }
      }
    }
  })

  it('leaves roads and building pads clear of rock and scrub', () => {
    for (const plan of [wavy, level]) {
      for (const r of [...plan.rocks, ...plan.scrub]) {
        expect(roadSdf(r.x, r.z)).toBeGreaterThanOrEqual(4.5)
        expect(settlementSdf(r.x, r.z)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('honours the rock cap without stripping a side of the map', () => {
    const few = planDesertEcology({ heightFn: waves, maxRocks: 100 })
    expect(few.rocks).toHaveLength(100)
    expect(few.rocks.some((r) => r.x < -60)).toBe(true)
    expect(few.rocks.some((r) => r.x > 60)).toBe(true)
  })

  it('shelters scrub in wadis and downwind of boulders', () => {
    const lee = wavy.scrub.filter((s) => s.habitat === 'lee'), wadi = wavy.scrub.filter((s) => s.habitat === 'wadi')
    expect(lee.length).toBeGreaterThan(5)
    expect(wadi.length).toBeGreaterThan(5)
    for (const s of lee) {
      const rock = wavy.rocks[s.anchor]
      expect(rock.type).toBe('boulder')
      expect((s.x - rock.x) * WIND_DIR[0] + (s.z - rock.z) * WIND_DIR[1]).toBeGreaterThan(rock.scale * 0.5)
    }
    for (const s of wadi) expect(sampleTerrainFeatures(waves, s.x, s.z).curvature).toBeLessThan(-0.002)
  })

  it('keeps ribcages rare, spaced > 55 m apart, on open flats far from town', () => {
    expect(level.ribcages.length).toBeGreaterThanOrEqual(2)
    expect(level.ribcages.length).toBeLessThanOrEqual(6)
    for (const c of level.ribcages) {
      expect(settlementSdf(c.x, c.z)).toBeGreaterThan(42)
      expect(sampleTerrainFeatures(flat, c.x, c.z).slopeDeg).toBeLessThan(9)
    }
    for (let i = 0; i < level.ribcages.length; i++) {
      for (let j = i + 1; j < level.ribcages.length; j++) {
        const a = level.ribcages[i], b = level.ribcages[j]
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(55)
      }
    }
  })

  it('lines vaporators 32-125 m out from settlements', () => {
    expect(level.vaporators.length).toBeGreaterThan(10)
    for (const v of level.vaporators) {
      expect(settlementSdf(v.x, v.z)).toBeGreaterThanOrEqual(32)
      expect(settlementSdf(v.x, v.z)).toBeLessThanOrEqual(125)
      expect(roadSdf(v.x, v.z)).toBeGreaterThanOrEqual(6)
    }
  })

  it('dresses the settlements and roads including strolling Jawas', () => {
    for (const key of ['awnings', 'crates', 'braziers', 'banthas', 'dewbacks', 'droids', 'jawas', 'speeders']) {
      expect(level[key].length, key).toBeGreaterThan(0)
    }
    expect(new Set(level.droids.map((d) => d.kind))).toEqual(new Set(['r2d2', 'c3po', 'gonk_droid', 'mouse_droid']))
    expect(level.jawas.every((j) => j.kind === 'jawa')).toBe(true)
    expect(new Set(level.speeders.map((s) => s.kind))).toEqual(new Set(['x34_landspeeder', 'speeder_bike_74z']))
    for (const a of [...level.awnings, ...level.braziers]) expect(roadSdf(a.x, a.z)).toBeGreaterThanOrEqual(3.6)
    expect(planDesertEcology({ heightFn: flat, ...bare }).speeders).toEqual([])
  })

  it('refuses to plan without ground', () => {
    expect(() => planDesertEcology()).toThrow(/heightFn/)
  })
})

describe('geometry', () => {
  const rocks = {
    boulder: createStratifiedBoulderGeometry, scree: createTalusScreeGeometry,
    hoodoo: createHoodooOutcropGeometry, cobble: createWadiCobbleGeometry,
  }

  it('welds rocks into smooth indexed meshes one metre wide', () => {
    for (const [type, make] of Object.entries(rocks)) {
      const g = make()
      expect(g.index, type).toBeTruthy()
      expect(g.attributes.color.count).toBe(g.attributes.position.count)
      // welded: far fewer vertices than triangle corners
      expect(g.attributes.position.count).toBeLessThan(g.index.count / 3)
      const size = g.boundingBox.getSize(new THREE.Vector3())
      expect(Math.max(size.x, size.z)).toBeCloseTo(1)
      expect(size.y).toBeCloseTo(ROCK_ASPECT[type])
      expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true)
    }
  })

  it('pins the awning at its poles and frees it at the middle', () => {
    const g = createMarketAwningGeometry()
    const pin = g.attributes.aWindPin, p = g.attributes.position
    let most = 0
    for (let i = 0; i < pin.count; i++) {
      most = Math.max(most, pin.getX(i))
      if (Math.abs(p.getX(i)) > 1.79 && Math.abs(p.getZ(i)) > 1.29) expect(pin.getX(i)).toBeCloseTo(0)
    }
    expect(most).toBeCloseTo(1)
  })

  it('builds the standing things with their feet on the ground', () => {
    for (const g of [createDesertScrubGeometry(), createMoistureVaporatorGeometry(), createRibcageGeometry(), createBrazierGeometry().bowl]) {
      expect(g.boundingBox.min.y).toBeGreaterThan(-0.08)
      expect(g.boundingBox.min.y).toBeLessThan(0.05)
    }
  })
})

describe('the living desert', () => {
  const build = (extra) => createLivingDesertEcology({ heightFn: waves, ...extra })
  const eco = build()

  it('packs the four archetypes into one BatchedMesh', () => {
    expect(eco.rockBatch).toBeInstanceOf(THREE.BatchedMesh)
    expect(eco.rockBatch.instanceCount).toBe(eco.plan.rocks.length)
    const used = new Set(eco.plan.rocks.map((_, i) => eco.rockBatch.getGeometryIdAt(i)))
    expect(used.size).toBe(4)
    expect(eco.group.children.filter((c) => c.isBatchedMesh)).toHaveLength(1)
    expect(eco.group.children.filter((c) => c.isInstancedMesh)).toHaveLength(9)
  })

  it('draws only with node materials and names no GLSL hooks', () => {
    eco.group.traverse((o) => {
      if (o.isMesh) expect(o.material.isNodeMaterial, o.name).toBe(true)
    })
    const dir = dirname(fileURLToPath(import.meta.url))
    // spelled apart so that this list is not itself a mention
    const banned = new RegExp(['Shader' + 'Material', 'onBefore' + 'Compile', 'Effect' + 'Composer', 'Shader' + 'Pass', 'flatShading\\s*:\\s*true'].join('|'))
    for (const name of readdirSync(dir)) {
      const code = readFileSync(join(dir, name), 'utf8')
      expect(code, name).not.toMatch(banned)
      expect(code.split('\n').length, name).toBeLessThan(580)
    }
  })

  it('drives the wind, embers and haze from the clock and the weather', () => {
    eco.update(12.5, 0.016)
    for (const u of Object.values(eco.uniforms)) expect(u.uTime.value).toBeCloseTo(12.5)
    const calm = eco.uniforms.awning.uWindStrength.value
    eco.update(13, 0.016, undefined, { haboobIntensity: 1 })
    expect(eco.uniforms.awning.uWindStrength.value).toBeGreaterThan(calm)
    expect(eco.materials.awning.positionNode).toBeTruthy()
    expect(eco.materials.ember.emissiveNode).toBeTruthy()
    expect(eco.materials.haze.opacityNode).toBeTruthy()
  })

  it('walks the banthas, dewbacks, droids and speeders', () => {
    eco.update(100, 0.05)
    const before = eco.actors.map((a) => a.object.position.clone())
    eco.update(104, 0.05)
    eco.actors.forEach((a, i) => expect(a.object.position.distanceTo(before[i]), a.kind).toBeGreaterThan(0.05))
    for (const a of eco.actors.filter((x) => x.kind === 'x34_landspeeder')) {
      const lift = a.object.position.y - waves(a.object.position.x, a.object.position.z)
      expect(lift).toBeGreaterThan(0.4)
      expect(lift).toBeLessThan(0.9)
    }
  })

  it('sends the droids in during a sandstorm', () => {
    eco.update(200, 0.05, undefined, { haboobIntensity: 0.9 })
    expect(eco.actors.filter((a) => a.kind === 'r2d2').every((a) => !a.object.visible)).toBe(true)
    eco.update(201, 0.05)
    expect(eco.actors.filter((a) => a.kind === 'r2d2').every((a) => a.object.visible)).toBe(true)
  })

  it('throws dust behind cruising speeders', () => {
    const before = eco.stats.dustEmitted
    for (let i = 0; i < 20; i++) eco.update(300 + i * 0.05, 0.05)
    expect(eco.stats.dustEmitted).toBeGreaterThan(before + eco.plan.speeders.length * 5)
    const wake = eco.group.getObjectByName('tatooine_dust_wake')
    expect(wake.count).toBe(320)
    expect(wake.instanceMatrix.count).toBe(320)
    expect([...wake.geometry.attributes.aAlpha.array].some((a) => a > 0)).toBe(true)
  })

  it('culls small rocks by distance from the camera', () => {
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(-170, 20, -170)
    eco.update(400, 0.016, camera)
    expect(eco.stats.rocksInRange).toBeGreaterThan(0)
    expect(eco.stats.rocksInRange).toBeLessThan(eco.plan.rocks.length)
  })

  it('binds every actor to the fixed packs, or to none', () => {
    for (const a of eco.actors) {
      expect(a.assetId).toBe(ACTOR_ASSETS[a.kind])
      if (a.assetId) expect(a.url).toBe(resolveFixedAsset(a.assetId).url)
      else expect(a.url).toBeNull()
      expect(a.silhouette.isMesh).toBe(true)
    }
    const unbound = Object.keys(ACTOR_ASSETS).filter((k) => !ACTOR_ASSETS[k])
    expect(unbound.sort()).toEqual(['mouse_droid', 'speeder_bike_74z'])
  })

  it('swaps in loaded models, once per URL, at registry size', async () => {
    const loadAsync = vi.fn(async () => {
      const scene = new THREE.Group()
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshStandardNodeMaterial()))
      return { scene, animations: [] }
    })
    const live = build({ loader: { loadAsync } })
    await live.ready
    const urls = new Set(live.actors.map((a) => a.url).filter(Boolean))
    expect(loadAsync).toHaveBeenCalledTimes(urls.size)
    const bantha = live.actors.find((a) => a.kind === 'bantha')
    expect(bantha.silhouette.visible).toBe(false)
    expect(new THREE.Box3().setFromObject(bantha.model).getSize(new THREE.Vector3()).y).toBeCloseTo(3.2)
    live.dispose()
  })

  it('strips .scale and cm-scale .position tracks from imported walk clips', async () => {
    const loadAsync = vi.fn(async () => {
      const scene = new THREE.Group()
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardNodeMaterial())
      mesh.name = 'Root'
      scene.add(mesh)
      const clip = new THREE.AnimationClip('walk', 1, [
        new THREE.VectorKeyframeTrack('Root.scale', [0, 1], [100, 100, 100, 100, 100, 100]),
        new THREE.VectorKeyframeTrack('Root.position', [0, 1], [0, 120, 0, 0, 125, 0]),
        new THREE.QuaternionKeyframeTrack('Root.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.1, 0, 0.995]),
      ])
      return { scene, animations: [clip] }
    })
    const live = build({ loader: { loadAsync } })
    await live.ready
    live.update(1, 0.05)
    live.update(2, 0.05)
    const c3po = live.actors.find((a) => a.kind === 'c3po')
    const root = c3po.model.getObjectByName('Root')
    expect(root.scale.x).toBe(1)
    expect(root.position.y).toBe(0)
    live.dispose()
  })

  it('keeps the silhouette when a model cannot be fetched', async () => {
    const offline = build({ loader: { loadAsync: async () => Promise.reject(new Error('offline')) } })
    await offline.ready
    expect(offline.failures.length).toBeGreaterThan(0)
    expect(offline.actors.every((a) => a.silhouette.visible && !a.model)).toBe(true)
    offline.dispose()
  })

  it('supports optional PBR texture maps via triplanar/UV nodes and setTextures hot-swap', () => {
    const tex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
    const maps = { colorMap: tex, normalMap: tex, armMap: tex }
    const rock = createSandstoneRockMaterial({ maps })
    expect(rock.isNodeMaterial).toBe(true)
    expect(rock.normalNode).toBeTruthy()
    expect(rock.roughnessNode).toBeTruthy()
    expect(rock.aoNode).toBeTruthy()
    const awning = createWindAwningMaterial({ maps })
    expect(awning.material.normalNode).toBeTruthy()
    const live = build({ fixedAssetBase: 'https://example.invalid/fixed', showSilhouettes: false })
    expect(live.actors.find((a) => a.kind === 'jawa').url).toBe('https://example.invalid/fixed/cast/verified-aaa/jawa_pbr_aaa.glb')
    expect(live.actors.every((a) => !a.silhouette.visible)).toBe(true)
    const oldRock = live.materials.rock
    live.setTextures({ rock: maps, awning: maps })
    expect(live.materials.rock).not.toBe(oldRock)
    expect(live.rockBatch.material).toBe(live.materials.rock)
    live.dispose()
    rock.dispose()
    awning.material.dispose()
    tex.dispose()
  })

  it('stands on the default roads and disposes cleanly', () => {
    expect(DEFAULT_ROADS.length).toBeGreaterThan(3)
    const gone = build()
    const parent = new THREE.Group()
    parent.add(gone.group)
    const freed = vi.fn()
    gone.rockBatch.material.addEventListener('dispose', freed)
    gone.dispose()
    gone.dispose()
    gone.update(1, 0.016)
    expect(freed).toHaveBeenCalledTimes(1)
    expect(gone.group.children).toHaveLength(0)
    expect(parent.children).toHaveLength(0)
  })
})
