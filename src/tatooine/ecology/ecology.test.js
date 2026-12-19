import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { WIND_TOWARD } from '../air/wind.js'
import { resolveFixedAsset } from '../cast/fixedModels.js'
import {
  classifyGeologyBand, DEFAULT_ROADS, DEFAULT_SETTLEMENTS, distanceToPolyline2D, DOWNWIND_YAW, planDesertEcology, roadSdf,
  ROCK_ASPECT, ROCK_VARIANTS, sampleTerrainFeatures, settlementSdf, WIND_DIR,
} from './desertGeology.js'
import {
  createBrazierGeometry, createCaprockGeometry, createCliffOutcropGeometry, createDesertScrubGeometry, createMarketAwningGeometry,
  createMoistureVaporatorGeometry, createRibcageGeometry, createSandstoneCragGeometry, createSandTailGeometry, createStratifiedBoulderGeometry,
  createTalusBlockGeometry, createTalusScreeGeometry, createWadiCobbleGeometry, createYardangGeometry, FAR_DETAIL, ROCK_BUILDERS,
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
// a mesa: a 45 degree face 30 m high between a flat floor and a flat top
const mesa = (x) => Math.min(30, Math.max(0, x * Math.tan(45 * DEG)))
const bare = { roads: [], settlements: [] }

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const wavy = planDesertEcology({ heightFn: waves })
const level = planDesertEcology({ heightFn: flat })
const ramp = planDesertEcology({ heightFn: aprons, ...bare })
const cliff = planDesertEcology({ heightFn: mesa, ...bare })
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
    expect(band(45, 0)).toBe('cliff_face')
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

  it('stands crags on convex ridges and lays cobbles in concave troughs', () => {
    const crags = of(wavy, 'crag'), cobbles = of(wavy, 'cobble')
    expect(crags.length).toBeGreaterThan(10)
    expect(cobbles.length).toBeGreaterThan(30)
    for (const r of crags) expect(r.curvature).toBeGreaterThan(0.004)
    // three shapes of crag, so a ridge is never a row of one rock
    expect(new Set(crags.map((r) => r.variant)).size).toBe(3)
    for (const r of cobbles) {
      expect(r.curvature).toBeLessThan(-0.006)
      expect(r.slopeDeg).toBeLessThan(12)
    }
  })

  it('stands outcrops out of a cliff face and sheds fractured blocks to its foot', () => {
    const outcrops = of(cliff, 'outcrop'), blocks = of(cliff, 'block')
    expect(outcrops.length).toBeGreaterThan(15)
    for (const r of outcrops) {
      expect(r.slopeDeg).toBeGreaterThan(36)
      // leaning with the face, into it
      expect(r.up[1]).toBeLessThan(0.95)
    }
    expect(blocks.length).toBeGreaterThan(20)
    for (const r of blocks) expect(r.slopeDeg).toBeLessThanOrEqual(36)
    // the foot carries more blocks than the flat far from it
    const nearFoot = blocks.filter((r) => r.x > -25 && r.x < 2).length
    const farOut = blocks.filter((r) => r.x < -60).length
    expect(nearFoot).toBeGreaterThan(farOut * 3)
  })

  it('packs a dense apron of fragments round the talus boulders', () => {
    const boulders = of(ramp, 'boulder'), blocks = of(ramp, 'block')
    expect(blocks.length).toBeGreaterThan(boulders.length)
    const near = blocks.filter((b) => boulders.some((r) => Math.hypot(r.x - b.x, r.z - b.z) < r.scale * 2))
    expect(near.length / blocks.length).toBeGreaterThan(0.8)
  })

  it('seats every rock so no part of its footing floats', () => {
    for (const [plan, height] of [[wavy, waves], [ramp, aprons], [cliff, mesa]]) {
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

  it('keeps a cliff’s outcrops and crags under a cap before the cobbles of a wash', () => {
    const all = planDesertEcology({ heightFn: waves })
    const big = all.rocks.filter((r) => r.type === 'crag' || r.type === 'outcrop').length
    const few = planDesertEcology({ heightFn: waves, maxRocks: big + 10 })
    expect(few.rocks.filter((r) => r.type === 'crag' || r.type === 'outcrop')).toHaveLength(big)
    expect(few.rocks.filter((r) => r.type === 'cobble').length).toBeLessThan(10)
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

describe('the wind-shaped and cliff kitbash rock', () => {
  const plain = planDesertEcology({ heightFn: flat, bounds: 640, ...bare })
  const downwind = (yaw) => Math.cos(yaw) * WIND_DIR[0] - Math.sin(yaw) * WIND_DIR[1]

  it('blows the region’s wind toward the east-north-east', () => {
    expect(WIND_DIR).toEqual(WIND_TOWARD)
    expect(WIND_DIR[0] > 0 && WIND_DIR[1] < 0).toBe(true)
    expect((Math.atan2(WIND_DIR[0], -WIND_DIR[1]) * 180) / Math.PI).toBeCloseTo(70, 6)
    expect(downwind(DOWNWIND_YAW)).toBeCloseTo(1, 9)
  })

  it('sets slabs of the face into a cliff, larger than its outcrops', () => {
    const slabs = of(cliff, 'slab')
    expect(slabs.length).toBeGreaterThan(30)
    expect(new Set(slabs.map((r) => r.variant)).size).toBe(ROCK_VARIANTS.slab)
    for (const r of slabs) expect(r.slopeDeg > 36 && r.up[1] < 0.9).toBe(true)
    expect(mean(slabs.map((r) => r.scale))).toBeGreaterThan(mean(of(cliff, 'outcrop').map((r) => r.scale)))
  })

  it('lays caprock along the brink, on the flat top with its lip over the face', () => {
    const caps = of(cliff, 'caprock')
    expect(caps.length).toBeGreaterThan(8)
    for (const r of caps) {
      // the mesa's top starts at x = 30: on it, and within the cap's own width of the edge
      expect(r.x).toBeGreaterThan(30)
      expect(r.x - 30).toBeLessThan(r.scale * 0.5)
      expect(r.groundY).toBeCloseTo(30, 6)
    }
    for (const a of caps) for (const b of caps) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual((a.scale + b.scale) * 0.3)
  })

  it('carves yardangs in fields on the open flats, each along the wind', () => {
    const yardangs = of(plain, 'yardang')
    expect(yardangs.length).toBeGreaterThan(20)
    for (const r of yardangs) expect(r.slopeDeg <= 6 && downwind(r.yaw) > Math.cos(9 * DEG)).toBe(true)
    expect(of(level, 'yardang').every((r) => settlementSdf(r.x, r.z) > 40 && roadSdf(r.x, r.z) > 18.5)).toBe(true)
  })

  it('banks a sand tail downwind of its rock, and a cap keeps the tail of a rock before the cobbles of a wash and never leaves one without its rock', () => {
    for (const plan of [wavy, cliff, plain]) {
      const tails = of(plan, 'sandtail')
      expect(tails.length).toBeGreaterThan(10)
      for (const t of tails) {
        const rock = plan.rocks[t.anchor]
        expect(['boulder', 'slab', 'outcrop', 'crag', 'yardang']).toContain(rock.type)
        expect((t.x - rock.x) * WIND_DIR[0] + (t.z - rock.z) * WIND_DIR[1]).toBeGreaterThan(0)
        expect(downwind(t.yaw)).toBeGreaterThan(0.99)
        expect(t.slopeDeg).toBeLessThanOrEqual(25)
      }
    }
    const rocks = wavy.rocks.filter((r) => r.type !== 'sandtail').length
    const few = planDesertEcology({ heightFn: waves, maxRocks: rocks + 20 })
    expect(few.rocks).toHaveLength(rocks + 20)
    expect(of(few, 'sandtail')).toHaveLength(of(wavy, 'sandtail').length)
    expect(of(few, 'cobble').length).toBeLessThan(of(wavy, 'cobble').length)
    for (const t of of(few, 'sandtail')) expect(few.rocks[t.anchor].type).not.toBe('sandtail')
    expect(planDesertEcology({ heightFn: flat, bounds: 640, ...bare })).toEqual(plain)
  })
})

describe('geometry', () => {
  const rocks = {
    boulder: createStratifiedBoulderGeometry, scree: createTalusScreeGeometry, block: createTalusBlockGeometry,
    crag: createSandstoneCragGeometry, outcrop: createCliffOutcropGeometry, cobble: createWadiCobbleGeometry,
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
      // the foot the material's sand skirt reads: 0 at the bottom, 1 at the top
      const base = [...g.attributes.aBase.array]
      expect(Math.min(...base)).toBeCloseTo(0, 5)
      expect(Math.max(...base)).toBeCloseTo(1, 5)
    }
  })

  it('gives every rock in the batch the same attributes: its foot, and whether it is loose sand', () => {
    const names = new Set()
    for (const [type, make] of Object.entries(ROCK_BUILDERS)) {
      for (let v = 0; v < ROCK_VARIANTS[type]; v++) {
        for (const detail of [undefined, FAR_DETAIL[type]].filter((d, i) => i === 0 || d)) {
          const g = make(11, v, detail)
          names.add(Object.keys(g.attributes).sort().join())
          const size = g.boundingBox.getSize(new THREE.Vector3())
          expect(Math.max(size.x, size.z), type).toBeCloseTo(1)
          expect(size.y, type).toBeCloseTo(ROCK_ASPECT[type])
          expect([...g.attributes.position.array, ...g.attributes.normal.array].every(Number.isFinite), type).toBe(true)
          expect(new Set(g.attributes.aSand.array), type).toEqual(new Set([type === 'sandtail' ? 1 : 0]))
          expect([Math.min(...g.attributes.aBase.array), Math.max(...g.attributes.aBase.array)].map((b) => +b.toFixed(5))).toEqual([0, 1])
        }
      }
    }
    expect([...names]).toEqual(['aBase,aSand,color,normal,position'])
  })

  it('overhangs a caprock’s hard top past its soft foot, and runs a yardang and a tail along local x', () => {
    const across = (g, lo, hi, axis = 'y') => {
      const p = g.attributes.position, half = g.boundingBox.max[axis]
      let w = 0
      for (let i = 0; i < p.count; i++) {
        const t = (p['get' + axis.toUpperCase()](i) + half) / (2 * half)
        if (t >= lo && t < hi) w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i)))
      }
      return w
    }
    for (let v = 0; v < 2; v++) expect(across(createCaprockGeometry(9, v), 0.75, 0.9)).toBeGreaterThan(across(createCaprockGeometry(9, v), 0.1, 0.3) * 1.15)
    for (const g of [createYardangGeometry(7, 0), createYardangGeometry(7, 1), createSandTailGeometry(10, 0)]) {
      const size = g.boundingBox.getSize(new THREE.Vector3())
      expect(size.x).toBeCloseTo(1)
      expect(size.z).toBeLessThan(0.5)
      // highest toward the head (-x), thin at the tail (+x)
      const p = g.attributes.position
      let top = 0, tail = 0
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > p.getY(top)) top = i
        if (p.getX(i) > 0.4) tail = Math.max(tail, p.getY(i) - g.boundingBox.min.y)
      }
      expect(p.getX(top)).toBeLessThan(0.05)
      expect(tail).toBeLessThan(size.y * 0.6)
    }
  })

  it('cuts crags that taper as they rise, never a mushroom pinched at the waist under a cap', () => {
    for (let v = 0; v < 3; v++) {
      const g = createSandstoneCragGeometry(3, v)
      const p = g.attributes.position
      const half = ROCK_ASPECT.crag / 2
      const width = (lo, hi) => {
        let w = 0
        for (let i = 0; i < p.count; i++) {
          const t = (p.getY(i) + half) / (2 * half)
          if (t >= lo && t < hi) w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i)))
        }
        return w
      }
      const waist = width(0.45, 0.6), cap = width(0.75, 0.9)
      // a ledge may stand a little proud; a hoodoo's cap stood twice its waist
      expect(cap, `crag ${v}`).toBeLessThanOrEqual(waist * 1.1)
    }
  })

  it('makes a rock’s shapes differ between its variants', () => {
    const a = createSandstoneCragGeometry(3, 0), b = createSandstoneCragGeometry(3, 1)
    expect(a.attributes.position.count).toBe(b.attributes.position.count)
    let apart = 0
    for (let i = 0; i < a.attributes.position.count; i++) apart += Math.abs(a.attributes.position.getX(i) - b.attributes.position.getX(i))
    expect(apart / a.attributes.position.count).toBeGreaterThan(0.02)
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

  it('packs every archetype and its variants into one BatchedMesh', () => {
    expect(eco.rockBatch).toBeInstanceOf(THREE.BatchedMesh)
    expect(eco.rockBatch.instanceCount).toBe(eco.plan.rocks.length)
    const used = new Set(eco.plan.rocks.map((_, i) => eco.rockBatch.getGeometryIdAt(i)))
    expect(used.size).toBe(new Set(eco.plan.rocks.map((r) => `${r.type}:${r.variant}`)).size)
    expect(used.size).toBeGreaterThanOrEqual(6)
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
