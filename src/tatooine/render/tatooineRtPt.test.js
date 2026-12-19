import { describe, expect, it, vi } from 'vitest'
import { Bone, BoxGeometry, Color, Data3DTexture, DataUtils, DirectionalLight, Float32BufferAttribute, FloatType, Group, HalfFloatType, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, PerspectiveCamera, PlaneGeometry, PointLight, Scene, Skeleton, SkinnedMesh, SRGBColorSpace, Texture, Uint16BufferAttribute, Vector3 } from 'three'
import { texture, uniform, vec3, vec4 } from 'three/tsl'
import { sunPositions } from '../sky/suns.js'
import {
  AGX_LOG2,
  DEFAULT_AGX_LUT_URL,
  DEFAULT_OIDN_WEIGHTS_URL,
  DYNAMIC_BVH_PATTERN,
  GAL119_ASSET_GROUPS,
  TATOOINE_EMITTER_PRESETS,
  TATOOINE_PT_MODES,
  TATOOINE_PT_QUALITY,
  TATOOINE_REFLECTION_CATEGORIES,
  TATOOINE_RENDER_TIERS,
  TATOOINE_SSGI_PRESETS,
  agxShape,
  applyTatooineAnisotropy,
  auditGal119RtPtCoverage,
  buildHybridReflectionConfig,
  buildLivePtConfig,
  classifyBvhRoots,
  collectAlphaTestedHaircards,
  collectReflectiveTargets,
  collectTatooineRestirEmitters,
  createCameraRestDetector,
  createTatooineAgxNode,
  createTatooineRtPt,
  createTatooineSsgiNode,
  loadTatooineAgxLut,
  prepareGal119Assets,
  resolveTatooineRenderMode,
} from './tatooineRtPt.js'

const { TIER1, TIER2, TIER3 } = TATOOINE_RENDER_TIERS
const box = new BoxGeometry(1, 1, 1)
const named = (o, name, at) => {
  o.name = name
  if (at) o.position.set(...at)
  return o
}
const mesh = (name, mat = new MeshStandardMaterial(), at) => named(new Mesh(box, mat), name, at)
const group = (name, at, ...kids) => named(new Group(), name, at).add(...kids)
const glow = (name, hex, k = 4) => mesh(name, new MeshStandardMaterial({ emissive: new Color(hex), emissiveIntensity: k }))
const lamp = (name, hex = 0xffffff, k = 2) => named(new PointLight(hex, k), name)
const NOON = { dayFraction: 0.5, day: 0, yearFraction: 0 }
const MIDNIGHT = { dayFraction: 0, day: 0, yearFraction: 0 }

// a slice of Mos Espa: a parked X-34, an N-1, the cantina, a vaporator, a tank, a helmet, a cliff
function heroScene() {
  const scene = new Scene()
  scene.add(
    group('landspeeder_X34', [10, 0, 0], mesh('chrome_trim', new MeshStandardMaterial({ roughness: 0.8 })), mesh('windshield'), lamp('repulsor_glow', 0x88aaff, 3), glow('turbine_exhaust', 0x99bbff, 6)),
    group('N1_starfighter', [-30, 2, 0], mesh('hull', new MeshStandardMaterial({ name: 'chrome' }))),
    group('mos_eisley_cantina', [0, 0, -40], mesh('bar_top'), lamp('cantina_lantern_01', 0xffaa55, 2), glow('table_lamp_shade', 0xff9a40, 3), mesh('lantern1')),
    mesh('chrome_dispenser'),
    group('moisture_vaporator_07', [50, 0, 50], mesh('condenser_vanes'), glow('beacon', 0xff1a08, 5)),
    mesh('water_tank', new MeshStandardMaterial({ metalness: 0.9, roughness: 0.2 })),
    mesh('helmet', new MeshPhysicalMaterial({ clearcoat: 0.8 })),
    mesh('sandstone_cliff'),
    lamp('campfire', 0xff8844, 1),
    new DirectionalLight(0xffffff, 3),
  )
  return scene
}

const webgpu = () => ({ backend: { isWebGPUBackend: true }, getMaxAnisotropy: () => 16 })
const mockPt = (extra = {}) => ({ available: true, enabled: true, mode: 'off', updateCamera: vi.fn(), notifyInput: vi.fn(), refreshScene: vi.fn(), setMode: vi.fn(), setExposure: vi.fn(), renderFrame: vi.fn(() => true), getState: vi.fn(() => ({})), dispose: vi.fn(), ...extra })
const mockReflections = () => ({ available: true, mode: 'hybrid', hasRayTracing: true, bake: vi.fn(), refit: vi.fn(), render: vi.fn(() => true), getState: vi.fn(() => ({})), dispose: vi.fn() })
function wave1(pt = mockPt(), refl = mockReflections()) {
  const core = {
    livePathTracer: { PATH_TRACER_MODES: { OFF: 'off', SETTLE: 'settle', LIVE: 'live', ON: 'on' }, createLivePathTracer: vi.fn(async () => pt) },
    hybridReflections: { REFLECTION_TIERS: { ULTRA: 'rt-ultra' }, createHybridReflections: vi.fn(async () => refl) },
    webgpuParity: { applyAnisotropy: vi.fn(() => 3) },
  }
  return { core, pt, refl }
}
async function controller(search, extra = {}) {
  const w = wave1(extra.pt, extra.refl)
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 5000)
  const scene = heroScene()
  const onYield = vi.fn()
  const onTierChange = vi.fn()
  const rt = createTatooineRtPt({ renderer: webgpu(), scene, camera, core: w.core, search, onYield, onTierChange, ...extra.opts })
  await rt.init()
  const raster = vi.fn()
  const frame = (nowMs) => rt.renderFrame({ width: 1280, height: 720, nowMs, rasterFallback: raster })
  return { ...w, rt, camera, scene, onYield, onTierChange, raster, frame }
}
const RASTER_YIELD = { tier: TIER1, pathTraced: false, yielded: true }
const REFINED = { tier: TIER3, pathTraced: true, yielded: false }

describe('tier resolution', () => {
  it.each([
    ['?pt=live', 'live', TIER2, { interactivePt: true, restRefine: false }],
    ['?pt=1', 'on', TIER3, { interactivePt: false, restRefine: true }],
    ['?pt=on', 'on', TIER3, { restRefine: true }],
    ['?pt=settle', 'settle', TIER3, { restRefine: true }],
    ['?pt=off', 'off', TIER1, { requiresPathTracer: false }],
    ['?pt=0', 'off', TIER1, { requiresPathTracer: false }],
    ['', 'off', TIER1, { requiresPathTracer: false }],
    ['?pt=warp', 'off', TIER1, {}],
  ])('%s is %s on %s', (search, mode, tier, more) => {
    expect(resolveTatooineRenderMode({ search })).toMatchObject({ mode, tier, requiresPathTracer: mode !== 'off', ...more })
  })

  it('falls back to Tier 1 without WebGPU, saying why', () => {
    expect(resolveTatooineRenderMode({ search: '?pt=live', hasWebGPU: false })).toMatchObject({ mode: 'off', tier: TIER1, requestedMode: 'live', requiresPathTracer: false, fallbackReason: 'no-webgpu' })
  })

  it('prefers an explicit mode, and Wave 1’s reader over both', () => {
    expect(resolveTatooineRenderMode({ search: '?pt=live', mode: 'settle' }).mode).toBe('settle')
    const readPathTracerMode = vi.fn(() => 'on')
    const r = resolveTatooineRenderMode({ search: '?pt=live', mode: null, core: { livePathTracer: { readPathTracerMode } } })
    expect(readPathTracerMode).toHaveBeenCalledWith({ search: '?pt=live', mode: null })
    expect(r).toMatchObject({ mode: 'on', tier: TIER3 })
    expect(Object.values(TATOOINE_PT_MODES)).toEqual(['off', 'settle', 'live', 'on'])
  })
})

describe('Tier 1: hybrid reflection targets', () => {
  it('sorts the hero chrome into speeders, ships, the cantina, vaporators and other gloss', () => {
    const { byCategory, totalCount, targets } = collectReflectiveTargets(heroScene())
    const names = (k) => byCategory[k].map((m) => m.name).sort()
    expect(names('speeders')).toEqual(['chrome_trim', 'turbine_exhaust', 'windshield'])
    expect(names('ships')).toEqual(['hull'])
    expect(names('cantina')).toEqual(['bar_top', 'chrome_dispenser', 'lantern1', 'table_lamp_shade'])
    expect(names('vaporators')).toEqual(['beacon', 'condenser_vanes'])
    expect(names('other')).toEqual(['helmet', 'water_tank'])
    expect(totalCount).toBe(12)
    expect(targets.some((m) => m.name === 'sandstone_cliff')).toBe(false)
  })

  it('keeps `tie` and `n-1` to whole words, so a lantern1 or properties is no ship', () => {
    const ships = TATOOINE_REFLECTION_CATEGORIES.ships.owner
    for (const yes of ['N1_hull', 'naboo n-1', 'TIE_fighter', 'freighter', 'Nubian_yacht', 'shuttle']) expect(ships.test(yes)).toBe(true)
    for (const no of ['lantern1', 'properties', 'untied_rope']) expect(ships.test(no)).toBe(false)
  })

  it('places one probe per hero at its bounds and builds Wave 1’s config', () => {
    const scene = heroScene()
    const { probeCenters } = collectReflectiveTargets(scene)
    const speeder = probeCenters.find((p) => p.name === 'landspeeder_X34')
    expect(speeder).toMatchObject({ category: 'speeders', targetCount: 3 })
    expect(speeder.center[0]).toBeCloseTo(10, 5)
    expect(probeCenters[0].category).toBe('speeders')
    const cfg = buildHybridReflectionConfig(scene, { quality: 'ultra', tiers: { ULTRA: 'rt-ultra' } })
    expect(cfg).toMatchObject({ package: '@pmndrs/reflections@0.1.0', mode: 'hybrid', quality: 'ultra', tier: 'rt-ultra', maxAnisotropy: 16, temporal: true })
    expect(cfg.targets).toHaveLength(12)
    expect(cfg.categories).toEqual({ speeders: 3, ships: 1, cantina: 4, vaporators: 2, other: 2 })
    expect(cfg.ssr).toMatchObject({ enabled: true, maxSteps: 64 })
    expect(cfg.rayTracing).toMatchObject({ enabled: true, fallback: true })
    expect(cfg.probes.every((p) => p.resolution === 256 && p.boxProjection)).toBe(true)
    expect(buildHybridReflectionConfig(scene, { quality: 'low', maxAnisotropy: 99 })).toMatchObject({ quality: 'low', maxAnisotropy: 16, rayTracing: { enabled: true } })
  })

  it('raises anisotropy to 16 on mipmapped maps only', () => {
    const mipped = new Texture()
    const flat = Object.assign(new Texture(), { generateMipmaps: false })
    const scene = new Scene().add(mesh('a', new MeshStandardMaterial({ map: mipped, normalMap: flat })), mesh('b', new MeshStandardMaterial({ map: mipped })))
    expect(applyTatooineAnisotropy(scene, 16)).toBe(1)
    expect(mipped.anisotropy).toBe(16)
    expect(flat.anisotropy).toBe(1)
    const parity = { applyAnisotropy: vi.fn(() => 7) }
    expect(applyTatooineAnisotropy(scene, 16, { webgpuParity: parity })).toBe(7)
    expect(parity.applyAnisotropy).toHaveBeenCalledWith(scene, 16)
  })
})

describe('Tier 1: warm ochre SSGI', () => {
  const fakeSsgi = () => ({ sliceCount: uniform(1, 'uint'), stepCount: uniform(12, 'uint'), radius: uniform(12), aoIntensity: uniform(1), giIntensity: uniform(10), useTemporalFiltering: false, getAONode: () => vec4(0.5), getGINode: () => vec4(0.2, 0.2, 0.2, 1), dispose: vi.fn() })

  it('sets SSGINode from the ultra preset and tints the bounce ochre', () => {
    const ssgiFactory = vi.fn(fakeSsgi)
    const [beautyNode, depthNode, normalNode] = [vec4(1), vec4(0.5), vec3(0, 0, 1)]
    const camera = new PerspectiveCamera()
    const g = createTatooineSsgiNode({ beautyNode, depthNode, normalNode, camera, ssgiFactory })
    expect(ssgiFactory).toHaveBeenCalledWith(beautyNode, depthNode, normalNode, camera)
    expect(g.node.sliceCount.value).toBe(3)
    expect(g.node.stepCount.value).toBe(16)
    expect(g.node.radius.value).toBe(14)
    expect(g.node.aoIntensity.value).toBe(1)
    expect(g.node.giIntensity.value).toBeCloseTo(0.92)
    expect(g.node.useTemporalFiltering).toBe(true)
    expect(g.preset).toEqual(TATOOINE_SSGI_PRESETS.ultra)
    expect(g.tintUniform.value).toBeInstanceOf(Color)
    expect([g.tintUniform.value.r, g.tintUniform.value.g, g.tintUniform.value.b]).toEqual([1, 0.84, 0.62])
    expect(g.intensityUniform.value).toBeCloseTo(0.85)
    expect(g.giNode.isNode).toBe(true)
    expect(g.apply(vec4(0.4, 0.3, 0.2, 1)).isNode).toBe(true)
    g.setTint([1, 0.8, 0.6])
    expect(g.tintUniform.value.g).toBeCloseTo(0.8)
    g.dispose()
    expect(g.node.dispose).toHaveBeenCalledTimes(1)
  })

  it('lower levels cut samples, never the look', () => {
    const g = createTatooineSsgiNode({ quality: 'low', ssgiFactory: fakeSsgi })
    expect([g.node.sliceCount.value, g.node.stepCount.value]).toEqual([1, 12])
    expect(new Set(Object.values(TATOOINE_SSGI_PRESETS).map((p) => p.giIntensity)).size).toBe(1)
    expect(createTatooineSsgiNode({ quality: 'nope', ssgiFactory: fakeSsgi }).preset).toBe(TATOOINE_SSGI_PRESETS.ultra)
  })

  it('wraps three’s own SSGINode by default', () => {
    const g = createTatooineSsgiNode({ beautyNode: texture(new Texture()), depthNode: texture(new Texture()), normalNode: texture(new Texture()), camera: new PerspectiveCamera() })
    expect(typeof g.node.getGINode).toBe('function')
    expect(g.node.stepCount.value).toBe(16)
    expect(g.apply(texture(new Texture())).isNode).toBe(true)
    g.dispose()
  })
})

describe('Tier 1: single-pass AgX - Punchy', () => {
  const look = () => ({ texture: new Data3DTexture(new Uint16Array(2 * 2 * 2 * 4), 2, 2, 2), size: 2 })

  it('shares webgpuParity’s constants and places mid grey at 0.4 of the shaper', () => {
    expect(AGX_LOG2).toEqual([-12.47393, 12.5260688117])
    expect(DEFAULT_AGX_LUT_URL).toBe('/luts/agx_punchy_33.cube')
    expect(agxShape(0.18)).toBeCloseTo(0.4, 5)
    expect(agxShape(0.18, 1)).toBeCloseTo(0.44, 5)
    expect(agxShape(0)).toBe(0)
    expect(agxShape(1e9)).toBe(1)
  })

  it('delegates to webgpuParity.agxLutNode with a live exposure uniform', () => {
    const sentinel = vec4(1)
    const agxLutNode = vi.fn(() => sentinel)
    const hdr = vec4(2, 1, 0.5, 1)
    const lut = { texture: new Data3DTexture(), size: 33 }
    const a = createTatooineAgxNode(hdr, lut, { exposure: 0.5, webgpuParity: { agxLutNode } })
    const [tsl, lut3DFn, hdrArg, lookArg, exposureArg] = agxLutNode.mock.calls[0]
    expect(Object.keys(tsl).sort()).toEqual(['clamp', 'exp', 'float', 'log2', 'max', 'texture3D', 'vec3', 'vec4'])
    expect(typeof lut3DFn).toBe('function')
    expect([hdrArg, lookArg, exposureArg]).toEqual([hdr, lut, a.exposureNode])
    expect(a).toMatchObject({ node: sentinel, outputColorTransform: false, lutSize: 33, delegated: true })
    expect(a.exposureNode.value).toBe(0.5)
  })

  it('builds the TSL lut3D chain itself without the core', () => {
    const a = createTatooineAgxNode(vec4(1, 0.5, 0.25, 1), look(), { exposure: 1 })
    expect(a).toMatchObject({ outputColorTransform: false, lutSize: 2, delegated: false })
    expect(a.node.isNode).toBe(true)
    a.setExposure(-2)
    expect(a.exposureNode.value).toBe(-2)
    expect(() => createTatooineAgxNode(vec4(1), null)).toThrow(TypeError)
  })

  it('loads the .cube as real IEEE-754 half floats', async () => {
    const src = new Float32Array([0, 0.25, 0.5, 1, 0.125, 0.75, 0.99, 1])
    const tex = Object.assign(new Data3DTexture(src, 2, 1, 1), { colorSpace: SRGBColorSpace })
    const setType = vi.fn().mockReturnThis()
    const loadAsync = vi.fn(async () => ({ texture3D: tex, size: 2 }))
    class Loader {
      constructor() {
        Object.assign(this, { setType, loadAsync })
      }
    }
    const lut = await loadTatooineAgxLut('/luts/test.cube', { Loader })
    expect(setType).toHaveBeenCalledWith(FloatType)
    expect(loadAsync).toHaveBeenCalledWith('/luts/test.cube')
    expect(lut).toMatchObject({ size: 2, url: '/luts/test.cube', delegated: false })
    expect(lut.texture.image.data).toBeInstanceOf(Uint16Array)
    expect(lut.texture.type).toBe(HalfFloatType)
    expect(lut.texture.colorSpace).toBe(NoColorSpace)
    src.forEach((v, i) => expect(DataUtils.fromHalfFloat(lut.texture.image.data[i])).toBeCloseTo(v, 3))
    class Broken {
      setType() {
        return this
      }
      loadAsync = async () => ({ texture3D: { image: {} } })
    }
    await expect(loadTatooineAgxLut('/bad.cube', { Loader: Broken })).rejects.toThrow(/Invalid LUT/)
  })

  it('hands loading to webgpuParity.loadAgxLut when given', async () => {
    const loadAgxLut = vi.fn(async (url) => ({ texture: 'tex', size: 33, url }))
    const Loader = class {}
    expect(await loadTatooineAgxLut(undefined, { webgpuParity: { loadAgxLut }, Loader })).toMatchObject({ texture: 'tex', size: 33, url: DEFAULT_AGX_LUT_URL, delegated: true })
    expect(loadAgxLut).toHaveBeenCalledWith(DEFAULT_AGX_LUT_URL, { Loader })
  })
})

describe('Tier 2: ReSTIR DI emitters, BVH and config', () => {
  it('collects the twin suns, lanterns, turbines and beacons in priority order', () => {
    const { emitters, countsByKind, total, byKind } = collectTatooineRestirEmitters(heroScene(), { time: NOON })
    expect(countsByKind).toEqual({ twin_sun: 2, cantina_lantern: 2, speeder_turbine: 2, vaporator_beacon: 1, local_light: 1 })
    expect(total).toBe(8)
    expect(emitters.map((e) => e.kind)).toEqual(['twin_sun', 'twin_sun', 'cantina_lantern', 'cantina_lantern', 'speeder_turbine', 'speeder_turbine', 'vaporator_beacon', 'local_light'])
    const [one, two] = byKind.twin_sun
    expect(one).toMatchObject({ name: 'Tatoo I', temperatureK: 5900, angularRadiusDeg: 0.33, illuminance: 118000, type: 'directional', importance: 1 })
    expect(two).toMatchObject({ name: 'Tatoo II', temperatureK: 4600, angularRadiusDeg: 0.24, illuminance: 36000 })
    expect(one.elevationRad).toBeGreaterThan(-0.05)
    expect(two.color[0] / two.color[2]).toBeGreaterThan(one.color[0] / one.color[2])
    expect(byKind.cantina_lantern.map((e) => e.name).sort()).toEqual(['cantina_lantern_01', 'table_lamp_shade'])
    expect(byKind.speeder_turbine.map((e) => e.type).sort()).toEqual(['emissive_mesh', 'point'])
    expect(byKind.vaporator_beacon[0]).toMatchObject({ name: 'beacon', type: 'emissive_mesh' })
    expect(byKind.vaporator_beacon[0].position[0]).toBeCloseTo(50, 5)
    expect(byKind.cantina_lantern.every((e) => e.temperatureK === 2600)).toBe(true)
    expect(TATOOINE_EMITTER_PRESETS.speeder_turbine.pattern.test('engine_glow_L')).toBe(true)
  })

  it('drops suns below the -0.05 rad horizon and follows a sky state’s suns', () => {
    expect(collectTatooineRestirEmitters(null, { time: MIDNIGHT }).countsByKind.twin_sun).toBe(0)
    const sky = { suns: [{ name: 'Tatoo I', direction: [0, 0.03, -1], illuminance: 9000, color: [1, 0.7, 0.4] }, { name: 'Tatoo II', direction: [0.1, -0.2, -1] }] }
    const { byKind } = collectTatooineRestirEmitters(null, { skyState: sky })
    expect(byKind.twin_sun).toHaveLength(1)
    expect(byKind.twin_sun[0]).toMatchObject({ illuminance: 9000, color: [1, 0.7, 0.4], angularRadiusDeg: 0.33 })
  })

  it('refits only what moves: vehicles, ships, creatures, cloth, loose rock', () => {
    const hut = mesh('hut')
    hut.add(mesh('banner_cloth'))
    const scene = new Scene().add(
      group('town', null, hut, group('dewback_creature', null, mesh('body'))),
      mesh('mesa'),
      Object.assign(mesh('parked_ship'), { userData: { bvh: 'static' } }),
      Object.assign(mesh('crate'), { userData: { dynamic: true } }),
      mesh('loose_rock_12'),
      lamp('lamp'),
    )
    const { staticRoots, dynamicRoots } = classifyBvhRoots(scene)
    expect(staticRoots.map((o) => o.name).sort()).toEqual(['hut', 'mesa', 'parked_ship'])
    expect(dynamicRoots.map((o) => o.name).sort()).toEqual(['banner_cloth', 'crate', 'dewback_creature', 'loose_rock_12'])
    const hero = classifyBvhRoots(heroScene())
    expect(hero.dynamicRoots.map((o) => o.name).sort()).toEqual(['N1_starfighter', 'landspeeder_X34'])
    expect(hero.staticCount).toBe(6)
  })

  it('builds the @pmndrs/pathtracer + upscaler options: live upscales, refine is 1:1', () => {
    const emitters = collectTatooineRestirEmitters(heroScene(), { time: NOON })
    const live = buildLivePtConfig({ emitters, bvh: { staticRoots: [1], dynamicRoots: [2, 3] }, exposure: 0.5 })
    expect(live).toMatchObject({
      packages: { pathtracer: '@pmndrs/pathtracer@0.3.0', upscaler: '@pmndrs/upscaler@0.6.2' },
      restirDI: true, twoLevelBvh: true, gpuRefit: true, interactive: true, exposure: 0.5, maxBounces: 8,
      upscaler: { enabled: true, mode: 'fsr', scale: 0.67, temporal: true },
      oidnWeightsUrl: DEFAULT_OIDN_WEIGHTS_URL,
      agxLut: { url: DEFAULT_AGX_LUT_URL, outputColorTransform: false },
    })
    expect(live.emitters).toHaveLength(8)
    expect(live.bvh.dynamicRoots).toEqual([2, 3])
    expect(buildLivePtConfig({ mode: 'settle' })).toMatchObject({ restRefine: true, interactive: false, upscaler: { enabled: false, scale: 1 }, denoiser: { kind: 'oidn', enabled: true } })
    expect(buildLivePtConfig({ upscaler: false }).upscaler.enabled).toBe(false)
    expect(buildLivePtConfig({ quality: 'low' }).maxBounces).toBe(4)
  })

  it('?pt=live hands the config to Wave 1’s createLivePathTracer and path traces each frame', async () => {
    const c = await controller('?pt=live')
    const [renderer, scene, camera, opts] = c.core.livePathTracer.createLivePathTracer.mock.calls[0]
    expect(renderer.backend.isWebGPUBackend).toBe(true)
    expect([scene, camera]).toEqual([c.scene, c.camera])
    expect(opts).toMatchObject({ mode: 'live', restirDI: true, twoLevelBvh: true, gpuRefit: true, upscaler: { enabled: true, mode: 'fsr', temporal: true } })
    expect(opts.emitters.map((e) => e.kind)).toContain('vaporator_beacon')
    expect(opts.bvh.dynamicRoots).toHaveLength(2)
    expect(c.rt.getState()).toMatchObject({ tier: TIER2, mode: 'live', hasPathTracer: true, emitterCount: 8, bvhDynamicCount: 2, bvhStaticCount: 6 })
    expect(c.frame(0)).toEqual({ tier: TIER2, pathTraced: true, yielded: false })
    expect(c.pt.renderFrame).toHaveBeenCalledWith(1280, 720)
    expect(c.raster).not.toHaveBeenCalled()
    c.pt.renderFrame.mockReturnValueOnce(false)
    expect(c.frame(16)).toEqual({ tier: TIER2, pathTraced: false, yielded: false })
    expect(c.raster).toHaveBeenCalledTimes(1)
  })
})

describe('Tier 3: camera rest', () => {
  it('yields on the motion frame and rests only after settleDelayMs of stillness', () => {
    const d = createCameraRestDetector({ settleDelayMs: 180 })
    const cam = new PerspectiveCamera(50)
    expect(d.sample(cam, 0)).toMatchObject({ moved: true, resting: false, yielded: true })
    expect(d.sample(cam, 100)).toMatchObject({ moved: false, resting: false, restDurationMs: 100, yielded: false })
    expect(d.sample(cam, 180)).toMatchObject({ moved: false, resting: true })
    cam.position.x += 5e-5
    expect(d.sample(cam, 200).moved).toBe(false)
    cam.position.x += 5e-5 + 1e-6
    expect(d.sample(cam, 216)).toMatchObject({ moved: true, resting: false })
    cam.rotation.y += 0.01
    cam.updateMatrixWorld()
    expect(d.sample(cam, 232).moved).toBe(true)
    cam.fov = 40
    expect(d.sample(cam, 248).moved).toBe(true)
    d.notifyInput(250)
    expect(d.sample(cam, 260).moved).toBe(true)
    expect(d.sample(cam, 400)).toMatchObject({ resting: false, restDurationMs: 140 })
  })

  it('takes a floating-origin rebase as a new baseline, not as motion after it', () => {
    const d = createCameraRestDetector()
    const cam = new PerspectiveCamera()
    d.sample(cam, 0)
    d.notifyRebase(10)
    cam.position.x -= 4096
    expect(d.sample(cam, 20)).toMatchObject({ moved: true, rebased: true })
    expect(d.sample(cam, 40)).toMatchObject({ moved: false, rebased: false })
    expect(d.sample(cam, 200).resting).toBe(true)
  })

  it('?pt=settle yields to the raster on motion and refines again once settled', async () => {
    const c = await controller('?pt=settle')
    expect(c.rt.getState()).toMatchObject({ tier: TIER3, mode: 'settle', hasPathTracer: true })
    expect(c.frame(0)).toEqual(RASTER_YIELD)
    expect(c.frame(100)).toEqual(RASTER_YIELD)
    expect(c.pt.renderFrame).not.toHaveBeenCalled()
    expect(c.frame(200)).toEqual(REFINED)
    expect(c.pt.renderFrame).toHaveBeenCalledWith(1280, 720)
    expect(c.onYield).not.toHaveBeenCalled()
    c.pt.updateCamera.mockClear()
    c.pt.notifyInput.mockClear()
    c.camera.position.z -= 0.5
    expect(c.frame(216)).toEqual(RASTER_YIELD)
    expect(c.raster).toHaveBeenCalledTimes(3)
    expect(c.pt.updateCamera).toHaveBeenCalledTimes(1)
    expect(c.pt.notifyInput).toHaveBeenCalledTimes(1)
    expect(c.onYield).toHaveBeenCalledTimes(1)
    expect(c.onYield.mock.calls[0][0]).toMatchObject({ reason: 'motion', mode: 'settle' })
    expect(c.frame(300)).toEqual(RASTER_YIELD)
    expect(c.frame(400)).toEqual(REFINED)
    expect(c.onYield).toHaveBeenCalledTimes(1)
    expect(c.rt.getState()).toMatchObject({ resting: true, yielded: false, frameTier: TIER3 })
  })

  it('?pt=on refines on the first still frame, and notifyInput yields at once', async () => {
    const c = await controller('?pt=on')
    expect(c.frame(0)).toEqual(RASTER_YIELD)
    expect(c.frame(16)).toEqual(REFINED)
    c.rt.notifyInput(20)
    expect(c.pt.notifyInput).toHaveBeenCalled()
    expect(c.onYield).toHaveBeenCalledWith(expect.objectContaining({ reason: 'input' }))
    expect(c.rt.getState().yielded).toBe(true)
    expect(c.frame(32)).toEqual(RASTER_YIELD)
    expect(c.frame(48)).toEqual(REFINED)
    expect(c.onYield).toHaveBeenCalledTimes(1)
  })

  it('notifyOriginRebase restarts the path tracer, refits and rebakes the reflections, and never ghosts', async () => {
    const c = await controller('?pt=settle')
    c.frame(0)
    expect(c.frame(200)).toEqual(REFINED)
    c.refl.bake.mockClear()
    c.camera.position.x -= 4096
    c.rt.notifyOriginRebase(new Vector3(4096, 0, 0), 210)
    expect(c.pt.refreshScene).toHaveBeenCalledTimes(1)
    expect(c.pt.updateCamera).toHaveBeenCalled()
    expect(c.refl.refit).toHaveBeenCalled()
    expect(c.refl.bake).toHaveBeenCalledTimes(1)
    expect(c.onYield).toHaveBeenCalledWith(expect.objectContaining({ reason: 'rebase' }))
    expect(c.rt.getState().rebaseCount).toBe(1)
    expect(c.frame(220)).toEqual(RASTER_YIELD)
    expect(c.frame(300)).toEqual(RASTER_YIELD)
    expect(c.frame(400)).toEqual(REFINED)
  })
})

describe('the controller', () => {
  it('Tier 1 renders the hybrid reflections and the raster, with anisotropy 16 on ultra', async () => {
    const c = await controller('')
    const [renderer, scene, camera, cfg] = c.core.hybridReflections.createHybridReflections.mock.calls[0]
    expect([renderer.backend.isWebGPUBackend, scene, camera]).toEqual([true, c.scene, c.camera])
    expect(cfg).toMatchObject({ tier: 'rt-ultra', maxAnisotropy: 16, quality: 'ultra' })
    expect(cfg.targets).toHaveLength(12)
    expect(c.refl.bake).toHaveBeenCalledTimes(1)
    expect(c.core.livePathTracer.createLivePathTracer).not.toHaveBeenCalled()
    expect(c.core.webgpuParity.applyAnisotropy).toHaveBeenCalledWith(c.scene, 16)
    expect(c.frame(0)).toEqual({ tier: TIER1, pathTraced: false, yielded: false })
    expect(c.refl.refit).toHaveBeenCalledTimes(1)
    expect(c.refl.render).toHaveBeenCalledWith(c.camera, { width: 1280, height: 720 })
    expect(c.raster).toHaveBeenCalledTimes(1)
    expect(c.onTierChange).toHaveBeenCalledWith(expect.objectContaining({ tier: TIER1, mode: 'off', reason: 'init' }))
    expect(c.rt.getState()).toMatchObject({ hasHybridReflections: true, hasPathTracer: false, reflectiveTargetCount: 12, anisotropyUpdated: 3 })
    const high = await controller('', { opts: { quality: 'high' } })
    expect(high.core.webgpuParity.applyAnisotropy).not.toHaveBeenCalled()
  })

  it('prefers gfx attachers over core', async () => {
    const pt = mockPt()
    const refl = mockReflections()
    const gfx = { attachPathTracer: vi.fn(async () => pt), attachHybridReflections: vi.fn(async () => refl) }
    const w = wave1()
    const scene = heroScene()
    const camera = new PerspectiveCamera()
    const rt = createTatooineRtPt({ renderer: webgpu(), scene, camera, core: w.core, gfx, search: '?pt=live' })
    await rt.init()
    expect(gfx.attachPathTracer).toHaveBeenCalledWith(scene, camera, expect.objectContaining({ mode: 'live', restirDI: true }))
    expect(gfx.attachHybridReflections).toHaveBeenCalledWith(scene, camera, expect.objectContaining({ mode: 'hybrid' }))
    expect(w.core.livePathTracer.createLivePathTracer).not.toHaveBeenCalled()
    rt.renderFrame({ width: 10, height: 10, nowMs: 0 })
    expect(pt.renderFrame).toHaveBeenCalledWith(10, 10)
  })

  it('falls back to webgpuParity.createOptionalPathTracer, wrapped in the live API', async () => {
    const inner = { renderSample: vi.fn(), updateCamera: vi.fn(), reset: vi.fn(), samples: 4 }
    const handle = { available: true, pathTracer: inner, setScene: vi.fn(async () => {}), dispose: vi.fn() }
    const createOptionalPathTracer = vi.fn(async () => handle)
    const rt = createTatooineRtPt({ renderer: webgpu(), scene: heroScene(), camera: new PerspectiveCamera(), core: { webgpuParity: { createOptionalPathTracer } }, search: '?pt=on' })
    await rt.init()
    expect(createOptionalPathTracer.mock.calls[0][3]).toMatchObject({ maxBounces: 8, maxSamples: 1024, oidnWeightsUrl: DEFAULT_OIDN_WEIGHTS_URL })
    expect(handle.setScene).toHaveBeenCalled()
    expect(rt.renderFrame({ width: 4, height: 4, nowMs: 0 }).yielded).toBe(true)
    expect(inner.reset).toHaveBeenCalled()
    expect(rt.renderFrame({ width: 4, height: 4, nowMs: 16 })).toEqual(REFINED)
    expect(inner.renderSample).toHaveBeenCalledTimes(1)
    rt.dispose()
    expect(handle.dispose).toHaveBeenCalled()
  })

  it('stays on Tier 1 without WebGPU or when the path tracer is unavailable', async () => {
    const w = wave1()
    const rt = createTatooineRtPt({ renderer: { backend: { isWebGPUBackend: false } }, scene: heroScene(), camera: new PerspectiveCamera(), core: w.core, search: '?pt=live' })
    expect(await rt.init()).toMatchObject({ tier: TIER1, mode: 'off', requestedMode: 'live', hasWebGPU: false, fallbackReason: 'no-webgpu' })
    expect(w.core.livePathTracer.createLivePathTracer).not.toHaveBeenCalled()
    const raster = vi.fn()
    expect(rt.renderFrame({ width: 1, height: 1, nowMs: 0, rasterFallback: raster })).toEqual({ tier: TIER1, pathTraced: false, yielded: false })
    expect(raster).toHaveBeenCalled()
    const c = await controller('?pt=settle', { pt: { available: false, reason: 'no adapter', dispose: vi.fn() } })
    expect(c.rt.getState()).toMatchObject({ tier: TIER1, mode: 'off', hasPathTracer: false, fallbackReason: 'no adapter' })
    const bare = createTatooineRtPt({ renderer: webgpu(), scene: heroScene(), camera: new PerspectiveCamera(), search: '?pt=live' })
    expect(await bare.init()).toMatchObject({ tier: TIER1, hasHybridReflections: false, fallbackReason: 'no-path-tracer' })
  })

  it('setMode switches tiers cleanly, attaching the path tracer on first need', async () => {
    const c = await controller('?pt=off')
    expect(c.core.livePathTracer.createLivePathTracer).not.toHaveBeenCalled()
    expect(await c.rt.setMode('live')).toMatchObject({ tier: TIER2, mode: 'live', hasPathTracer: true })
    expect(c.core.livePathTracer.createLivePathTracer.mock.calls[0][3].mode).toBe('live')
    expect(c.pt.setMode).toHaveBeenLastCalledWith('live')
    expect(c.onTierChange).toHaveBeenLastCalledWith({ tier: TIER2, mode: 'live', previousTier: TIER1, previousMode: 'off', reason: 'setMode' })
    expect((await c.rt.setMode('settle')).tier).toBe(TIER3)
    expect(c.pt.setMode).toHaveBeenLastCalledWith('settle')
    expect((await c.rt.setMode('1')).mode).toBe('on')
    expect((await c.rt.setMode('off')).tier).toBe(TIER1)
    expect(c.pt.setMode).toHaveBeenLastCalledWith('off')
    expect(c.onTierChange).toHaveBeenCalledTimes(5)
    expect(c.core.livePathTracer.createLivePathTracer).toHaveBeenCalledTimes(1)
  })

  it('setExposure drives the AgX node and the path tracer', async () => {
    const c = await controller('?pt=live', { opts: { exposure: 0.25 } })
    const agx = c.rt.attachAgx(vec4(1), look2())
    expect(agx.exposureNode.value).toBe(0.25)
    expect(c.rt.setExposure(1.5)).toBe(1.5)
    expect(agx.exposureNode.value).toBe(1.5)
    expect(c.pt.setExposure).toHaveBeenCalledWith(1.5)
    expect(c.rt.setExposure(Number.NaN)).toBe(1.5)
    expect(c.rt.getState()).toMatchObject({ exposure: 1.5, hasAgx: true })
  })

  it('syncEmitters tells the path tracer only when the suns have moved', async () => {
    const c = await controller('?pt=live', { opts: { skyState: { suns: sunPositions(NOON) } } })
    expect(c.rt.syncEmitters({ suns: sunPositions(NOON) })).toMatchObject({ dirty: false, emitterCount: 8 })
    expect(c.pt.refreshScene).not.toHaveBeenCalled()
    const later = c.rt.syncEmitters({ suns: sunPositions({ ...NOON, dayFraction: 0.6 }) })
    expect(later).toMatchObject({ dirty: true, emitterCountsByKind: { twin_sun: 2 } })
    expect(c.pt.refreshScene).toHaveBeenCalledTimes(1)
    const withSet = await controller('?pt=live', { pt: mockPt({ setEmitters: vi.fn() }) })
    withSet.rt.syncEmitters({ suns: sunPositions(MIDNIGHT) })
    expect(withSet.pt.setEmitters).toHaveBeenCalledWith(expect.any(Array))
    expect(withSet.rt.getState().emitterCountsByKind.twin_sun).toBe(0)
  })

  it('dispose releases reflections, the path tracer and SSGI, and silences listeners', async () => {
    const c = await controller('?pt=settle')
    const ssgiNode = { dispose: vi.fn(), getGINode: () => vec4(0), getAONode: () => vec4(1) }
    const ssgiHandle = c.rt.attachSsgi({ ssgiFactory: () => ssgiNode })
    expect(ssgiHandle.preset).toBe(TATOOINE_SSGI_PRESETS.ultra)
    c.onTierChange.mockClear()
    c.rt.dispose()
    c.rt.dispose()
    expect(c.refl.dispose).toHaveBeenCalledTimes(1)
    expect(c.pt.dispose).toHaveBeenCalledTimes(1)
    expect(ssgiNode.dispose).toHaveBeenCalledTimes(1)
    await c.rt.setMode('live')
    expect(c.onTierChange).not.toHaveBeenCalled()
    expect(c.frame(500)).toEqual({ tier: TIER1, pathTraced: false, yielded: false })
    expect(c.rt.getState()).toMatchObject({ disposed: true, hasPathTracer: false, hasHybridReflections: false, hasSsgi: false })
  })
})

// ---------------------------------------------------------------- gal_119
// a skinned mesh with real skin attributes (bounds are skinned), bound to its own bone or to a shared skeleton
function rig(name, mat = new MeshStandardMaterial(), skeleton = null) {
  const geo = box.clone()
  const n = geo.attributes.position.count
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(n * 4), 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
  const m = named(new SkinnedMesh(geo, mat), name)
  const sk = skeleton ?? new Skeleton([new Bone()])
  if (!skeleton) m.add(sk.bones[0])
  m.bind(sk)
  return m
}
const metal = (name, roughness = 0.3, extra = {}) => new MeshStandardMaterial({ name, metalness: 1, roughness, ...extra })
const cutout = (name, extra = {}) => new MeshStandardMaterial({ name, alphaMap: new Texture(), ...extra })
const namesOf = (list) => list.map((o) => o.name).sort()
const SKY = { suns: sunPositions(NOON) }

// gal_119, the Star Wars capture, on one stretch of Mos Eisley: the street and its droids; a Bantha herd, a dewback, a
// Tusken and a vaporator; the 80k-triangle sandcrawler and the scrapyard; the cantina; the Lambda, the AT-ST, the TIE/ln,
// the Falcon and the X-34; and one cliff that is none of them
function gal119Scene() {
  const banthaBody = rig('bantha_body', new MeshStandardMaterial({ name: 'bantha_hide', map: new Texture() }))
  // the solid-card bug: an alpha map, blended, alphaTest 0
  const banthaFur = rig('bantha_fur_haircards', cutout('bantha_fur_cards', { transparent: true }), banthaBody.skeleton)
  const hull = named(new Mesh(new PlaneGeometry(30, 20, 200, 200), metal('rusted_durasteel', 0.55, { map: new Texture() })), 'sandcrawler_hull')
  const engineBar = mesh('engine_bar', Object.assign(new MeshStandardMaterial(), { emissiveNode: vec3(0.35, 0.85, 1) }))
  return new Scene().add(
    group('mos_eisley_street', null, mesh('adobe_dome_house'), mesh('market_stall_03'), mesh('watchtower'), mesh('stone_archway'), mesh('cargo_net', cutout('net', { alphaTest: 0.5 })),
      group('C-3PO', [2, 0, 1], mesh('protocol_plating', metal('gold_plating', 0.15))), group('R2-D2', [3, 0, 1], mesh('dome', metal('brushed_aluminium')), mesh('body'))),
    group('bantha_herd', [40, 0, 0], banthaBody, banthaFur),
    group('dewback_01', [50, 0, 0], rig('dewback_body')),
    group('tusken_raider', [55, 0, 0], mesh('tusken_wraps'), mesh('tusken_tassels', cutout('tassel_cards', { alphaTest: 0.5 }))),
    group('moisture_vaporator_12', [60, 0, 0], mesh('condenser_vanes', metal('vaporator_steel')), glow('beacon', 0xff1a08, 5)),
    group('Jawa_Sandcrawler', [-80, 0, 0], hull, mesh('tread_L'), mesh('tread_R')),
    group('jawa_scrapyard', [-60, 0, 20], mesh('scrap_pile_04'), mesh('jawa_hulk_02')),
    group('mos_eisley_cantina', [0, 0, -40], mesh('bar_top', metal('brushed_steel')), mesh('IG88_dispenser', metal('brushed_steel')), lamp('doorway_lantern', 0xffa64d, 3),
      glow('amber_bar_glow', 0xff9a40, 3), glow('bar_backlight_01', 0xffb060, 2), glow('alcove_light_02', 0xff8a30, 2), mesh('booth_table')),
    group('Lambda_Shuttle_Tydirium', [-20, 0, 60], mesh('durasteel_hull', metal('durasteel')), engineBar),
    group('AT-ST_walker', [20, 0, 60], rig('atst_legs', metal('durasteel')), mesh('atst_cockpit', metal('durasteel'))),
    group('TIE_ln_fighter', [0, 10, 80], mesh('tie_wings', metal('durasteel')), glow('twin_ion_engine', 0xff6a3d, 4)),
    group('Millennium_Falcon_YT1300', [-40, 0, 90], mesh('falcon_hull', metal('durasteel')), lamp('sublight_bar_light', 0x66ccff, 6)),
    group('X34_landspeeder', [10, 0, 20], mesh('chrome_cowling', metal('chrome', 0.1)), mesh('windscreen', new MeshPhysicalMaterial({ transparent: true, opacity: 0.3 })),
      glow('plasma_turbine_L', 0x99bbff, 6), glow('plasma_turbine_R', 0x99bbff, 6)),
    mesh('sandstone_cliff'),
  )
}
const GROUP_KEYS = ['mosEisleyDroids', 'creaturesAndFur', 'sandcrawlerScrapyard', 'cantinaInterior', 'heroCraftAndWalkers']

describe('gal_119: every group of the Star Wars capture is path traced', () => {
  it('names its things: droids, the sandcrawler, the cantina’s fittings, the hero craft and walkers', () => {
    const { droids, sandcrawler, ships, cantina } = TATOOINE_REFLECTION_CATEGORIES
    for (const yes of ['C-3PO', 'c3po', 'R2-D2', 'r2d2_dome', 'astromech', 'protocol_droid', 'GONK', 'IG-88']) expect(droids.owner.test(yes)).toBe(true)
    for (const yes of ['Jawa_Sandcrawler', 'scrapyard', 'scrap_pile_02', 'jawa_hulk']) expect(sandcrawler.owner.test(yes)).toBe(true)
    for (const yes of ['Lambda_shuttle', 'Tydirium', 'AT-ST', 'atst', 'scout_walker', 'TIE/ln', 'TIE-LN', 'Millennium_Falcon', 'YT-1300']) expect(ships.owner.test(yes)).toBe(true)
    for (const no of ['flatstone', 'greatstaff', 'untied_rope', 'lantern1', 'properties']) expect(ships.owner.test(no)).toBe(false)
    for (const yes of ['IG88_dispenser', 'beer_tap', 'brass_rail', 'back_mirror']) expect(cantina.part.test(yes)).toBe(true)
    expect(cantina.part.test('tapestry')).toBe(false)
    expect(Object.keys(GAL119_ASSET_GROUPS)).toEqual(GROUP_KEYS)
    expect(GAL119_ASSET_GROUPS.heroCraftAndWalkers.emitters).toEqual(['engine_glow', 'speeder_turbine'])
    expect(GAL119_ASSET_GROUPS.cantinaInterior.reflections).toEqual(['cantina'])
  })

  it('Tier 1: the droids, the sandcrawler, the cantina and every hero craft get hybrid reflections and probes', () => {
    const scene = gal119Scene()
    const { byCategory, probeCenters } = collectReflectiveTargets(scene)
    expect(namesOf(byCategory.droids)).toEqual(['body', 'dome', 'protocol_plating'])
    expect(namesOf(byCategory.sandcrawler)).toEqual(['jawa_hulk_02', 'sandcrawler_hull', 'scrap_pile_04', 'tread_L', 'tread_R'])
    expect(namesOf(byCategory.cantina)).toEqual(['IG88_dispenser', 'alcove_light_02', 'amber_bar_glow', 'bar_backlight_01', 'bar_top', 'booth_table'])
    expect(namesOf(byCategory.ships)).toEqual(['atst_cockpit', 'atst_legs', 'durasteel_hull', 'engine_bar', 'falcon_hull', 'tie_wings', 'twin_ion_engine'])
    expect(namesOf(byCategory.speeders)).toEqual(['chrome_cowling', 'plasma_turbine_L', 'plasma_turbine_R', 'windscreen'])
    expect(namesOf(byCategory.vaporators)).toEqual(['beacon', 'condenser_vanes'])
    expect(byCategory.other).toEqual([])
    expect(probeCenters.filter((p) => p.category === 'droids').map((p) => p.name).sort()).toEqual(['C-3PO', 'R2-D2'])
    expect(buildHybridReflectionConfig(scene).categories).toEqual({ speeders: 4, ships: 7, droids: 3, cantina: 6, vaporators: 2, sandcrawler: 5, other: 0 })
    // Low's 12 probes still reach the droids
    expect(buildHybridReflectionConfig(scene, { quality: 'low' }).probes.filter((p) => p.category === 'droids')).toHaveLength(2)
  })

  it('an IG-88 dispenser is the cantina’s; a droid is a droid wherever it stands', () => {
    const scene = new Scene().add(
      group('mos_eisley_cantina', null, mesh('IG88_dispenser'), group('C-3PO', null, mesh('plating'))),
      mesh('IG-88_dispenser_spare'),
      group('IG-88', null, mesh('chassis')),
      group('R2-D2', null, mesh('dome')),
    )
    const { byCategory } = collectReflectiveTargets(scene)
    expect(namesOf(byCategory.cantina)).toEqual(['IG-88_dispenser_spare', 'IG88_dispenser'])
    expect(namesOf(byCategory.droids)).toEqual(['chassis', 'dome', 'plating'])
    prepareGal119Assets(scene)
    const groupOf = (name) => scene.getObjectByName(name).userData.rtPtGroup
    expect(['IG88_dispenser', 'IG-88_dispenser_spare'].map(groupOf)).toEqual(['cantinaInterior', 'cantinaInterior'])
    expect(['plating', 'chassis', 'dome'].map(groupOf)).toEqual(['mosEisleyDroids', 'mosEisleyDroids', 'mosEisleyDroids'])
  })

  it('ReSTIR DI samples the suns, the cantina’s lanterns, the engine bars, the turbines and the vaporator’s beacon', () => {
    const { countsByKind, byKind, emitters, total } = collectTatooineRestirEmitters(gal119Scene(), { time: NOON })
    expect(countsByKind).toEqual({ twin_sun: 2, cantina_lantern: 4, speeder_turbine: 2, vaporator_beacon: 1, local_light: 0, engine_glow: 3 })
    expect(total).toBe(12)
    expect(namesOf(byKind.cantina_lantern)).toEqual(['alcove_light_02', 'amber_bar_glow', 'bar_backlight_01', 'doorway_lantern'])
    expect(namesOf(byKind.engine_glow)).toEqual(['engine_bar', 'sublight_bar_light', 'twin_ion_engine'])
    expect(namesOf(byKind.speeder_turbine)).toEqual(['plasma_turbine_L', 'plasma_turbine_R'])
    expect(byKind.vaporator_beacon.map((e) => e.name)).toEqual(['beacon'])
    // an emissive node with no colour of its own glows the preset's cyan; a light keeps its own
    expect(byKind.engine_glow.find((e) => e.name === 'engine_bar')).toMatchObject({ type: 'emissive_mesh', color: [0.35, 0.85, 1] })
    expect(byKind.engine_glow.find((e) => e.name === 'sublight_bar_light')).toMatchObject({ type: 'point', priority: 3 })
    // the engine bars rank with the turbines: after the lanterns, before the beacon
    expect(emitters.map((e) => e.priority)).toEqual([1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4])
    expect(emitters.slice(6, 11).map((e) => e.kind).sort()).toEqual(['engine_glow', 'engine_glow', 'engine_glow', 'speeder_turbine', 'speeder_turbine'])
  })

  it('keeps the old tally’s shape, and reads a lone engine bar as a craft’s and an X-34’s glow as a speeder’s', () => {
    expect('engine_glow' in collectTatooineRestirEmitters(heroScene(), { time: NOON }).countsByKind).toBe(false)
    const lone = collectTatooineRestirEmitters(new Scene().add(glow('engine_bar_glow', 0x59d9ff, 5), group('X-34', null, glow('exhaust_glow', 0x99bbff, 4))), { time: MIDNIGHT })
    expect(lone.countsByKind).toMatchObject({ twin_sun: 0, engine_glow: 1, speeder_turbine: 1, cantina_lantern: 0 })
    const { cantina_lantern: lantern, engine_glow: engine, speeder_turbine: turbine } = TATOOINE_EMITTER_PRESETS
    for (const yes of ['doorway_lantern', 'amber_bar_glow', 'bar_backlight', 'alcove_light_03', 'table_lamp']) expect(lantern.pattern.test(yes)).toBe(true)
    for (const yes of ['lambda_engine_bar', 'falcon_sublight_bar', 'TIE_ion_engine', 'cyan_engine_strip']) expect(engine.pattern.test(yes)).toBe(true)
    expect(engine).toMatchObject({ priority: turbine.priority, temperatureK: null, color: [0.35, 0.85, 1] })
  })

  it('Tier 2: builds the 80k-tri sandcrawler once and refits the Banthas, the AT-ST, the Lambda and C-3PO', () => {
    const { staticRoots, dynamicRoots } = classifyBvhRoots(gal119Scene())
    expect(namesOf(dynamicRoots)).toEqual(['AT-ST_walker', 'C-3PO', 'Lambda_Shuttle_Tydirium', 'Millennium_Falcon_YT1300', 'R2-D2', 'TIE_ln_fighter', 'X34_landspeeder', 'bantha_herd', 'dewback_01', 'tusken_raider'])
    expect(namesOf(staticRoots)).toEqual(['Jawa_Sandcrawler', 'adobe_dome_house', 'cargo_net', 'jawa_scrapyard', 'market_stall_03', 'moisture_vaporator_12', 'mos_eisley_cantina', 'sandstone_cliff', 'stone_archway', 'watchtower'])
    // marked dynamic or tread-animated it refits; a jawa walking its deck splits out while the hull stays built
    const crawler = (userData, ...kids) => Object.assign(group('Jawa_Sandcrawler', null, mesh('hull'), ...kids), { userData })
    expect(classifyBvhRoots(new Scene().add(crawler({ treadAnimated: true }))).dynamicCount).toBe(1)
    expect(classifyBvhRoots(new Scene().add(crawler({ dynamic: true }))).dynamicCount).toBe(1)
    const walked = classifyBvhRoots(new Scene().add(crawler({}, rig('jawa_trader')), mesh('scrapyard_speeder_wreck')))
    expect(namesOf(walked.staticRoots)).toEqual(['hull', 'scrapyard_speeder_wreck'])
    expect(namesOf(walked.dynamicRoots)).toEqual(['jawa_trader'])
    for (const yes of ['AT-ST', 'atst_walker', 'Lambda_shuttle', 'Millennium_Falcon', 'TIE/ln', 'C-3PO', 'r2d2']) expect(DYNAMIC_BVH_PATTERN.test(yes)).toBe(true)
    for (const no of ['flatstone_path', 'greatstaff', 'untied_rope']) expect(DYNAMIC_BVH_PATTERN.test(no)).toBe(false)
  })

  it('finds the fur cards and the rigs: alpha-tested cutouts and skinned meshes', () => {
    const h = collectAlphaTestedHaircards(gal119Scene())
    expect(namesOf(h.haircards)).toEqual(['bantha_fur_haircards', 'tusken_tassels'])
    expect(h).toMatchObject({ haircardCount: 2, cutoutCount: 3, skinnedRigCount: 3, cutoffDefault: 0.35 })
    expect(h.needsCutoff.map((m) => m.name)).toEqual(['bantha_fur_cards'])
    expect(namesOf(h.rigs)).toEqual(['atst_legs', 'bantha_body', 'bantha_fur_haircards', 'dewback_body'])
    // a wicker chair or the cantina's furniture under an alpha map is no fur card
    const props = new Scene().add(group('mos_eisley_cantina', null, mesh('wicker_chair', cutout('wicker', { transparent: true })), mesh('cantina_furniture', cutout('weave', { transparent: true }))))
    expect(collectAlphaTestedHaircards(props)).toMatchObject({ haircardCount: 0, cutoutCount: 0 })
    expect(collectAlphaTestedHaircards(null)).toMatchObject({ haircardCount: 0, skinnedRigCount: 0, haircards: [] })
  })

  it('hands the path tracer fur cutouts, skinned-rig refits and the cantina’s chiaroscuro bounces', () => {
    const scene = gal119Scene()
    const volumes = [{ name: 'mos_eisley_cantina', center: [0, 0, -40], radius: 6 }]
    const cfg = buildLivePtConfig({ emitters: collectTatooineRestirEmitters(scene, { time: NOON }), bvh: classifyBvhRoots(scene), haircards: collectAlphaTestedHaircards(scene), interior: { volumes } })
    expect(cfg).toMatchObject({
      maxBounces: 8, clampIndirect: 12, skinnedMeshRefit: true, skinnedRigCount: 3,
      alphaTest: { enabled: true, haircardCount: 2, cutoutCount: 3, cutoffDefault: 0.35, shadowRays: true },
      interiorChiaroscuro: { enabled: true, maxBounces: 8, interiorBounces: 10, interiorClampIndirect: 16, lanternCount: 4 },
    })
    expect(cfg.interiorChiaroscuro.volumes).toEqual(volumes)
    expect(cfg.interiorChiaroscuro.volumes).not.toBe(volumes)
    for (const [q, p] of Object.entries(TATOOINE_PT_QUALITY)) expect(buildLivePtConfig({ quality: q }).interiorChiaroscuro.interiorBounces).toBeGreaterThan(p.maxBounces)
    expect(buildLivePtConfig()).toMatchObject({ skinnedMeshRefit: true, alphaTest: { enabled: true, haircardCount: 0, cutoffDefault: 0.35 }, interiorChiaroscuro: { lanternCount: 0, volumes: [] } })
    expect(buildLivePtConfig({ haircards: 5, furAlphaTestCutoff: 0.5 }).alphaTest).toMatchObject({ haircardCount: 5, cutoutCount: 5, cutoffDefault: 0.5 })
    expect(buildLivePtConfig({ furAlphaTestCutoff: 7 }).alphaTest.cutoffDefault).toBe(0.35)
  })

  it('audits all five groups, and prepareGal119Assets closes what the audit finds without replacing a texture', () => {
    const scene = gal119Scene()
    const before = auditGal119RtPtCoverage(scene, { skyState: SKY })
    expect(before).toMatchObject({ furHaircardCount: 2, skinnedRigCount: 3, totalTaggedMeshes: 37, twinSunCount: 2, groupsPresent: 5, covered: false })
    expect(before.mosEisleyDroids).toMatchObject({ present: true, meshCount: 8, droidCount: 3, giReceiverCount: 5, reflectiveCount: 3, dynamicMeshCount: 3, staticMeshCount: 5, bvh: 'mixed' })
    expect(before.creaturesAndFur).toMatchObject({ meshCount: 7, reflectiveCount: 2, furHaircardCount: 2, skinnedRigCount: 2, emitterCountsByKind: { vaporator_beacon: 1 }, bvh: 'mixed' })
    expect(before.sandcrawlerScrapyard).toMatchObject({ meshCount: 5, reflectiveCount: 5, dynamicMeshCount: 0, bvh: 'static', triangleCount: 80048 })
    expect(before.cantinaInterior).toMatchObject({ meshCount: 6, reflectiveCount: 6, emitterCount: 4, emitterCountsByKind: { cantina_lantern: 4 }, bvh: 'static' })
    expect(before.cantinaInterior.volumes.map((v) => v.name)).toEqual(['mos_eisley_cantina'])
    expect(before.cantinaInterior.volumes[0].center[2]).toBeCloseTo(-40, 5)
    expect(before.heroCraftAndWalkers).toMatchObject({ meshCount: 11, reflectiveCount: 11, emitterCount: 5, emitterCountsByKind: { engine_glow: 3, speeder_turbine: 2 }, skinnedRigCount: 1, bvh: 'dynamic' })
    expect(before.creaturesAndFur.issues).toContain('1 fur haircard(s) with an alpha map at alphaTest 0 (solid cards)')
    for (const key of GROUP_KEYS) expect(before[key].issues.some((i) => /castShadow/.test(i))).toBe(true)
    expect(Object.isFrozen(before) && Object.isFrozen(before.cantinaInterior) && Object.isFrozen(before.cantinaInterior.issues)).toBe(true)

    const fur = scene.getObjectByName('bantha_fur_haircards')
    const furMap = fur.material.alphaMap
    const report = prepareGal119Assets(scene)
    expect(report).toMatchObject({ tagged: 37, shadowsEnabled: 36, alphaTestNormalized: 1, anisotropyUpdated: 5, furHaircardCount: 2, skinnedRigCount: 3 })
    expect(report.byGroup).toEqual({ mosEisleyDroids: 8, creaturesAndFur: 7, sandcrawlerScrapyard: 5, cantinaInterior: 6, heroCraftAndWalkers: 11 })
    expect(fur.material).toMatchObject({ alphaTest: 0.35, transparent: true, alphaMap: furMap })
    expect(fur).toMatchObject({ castShadow: true, receiveShadow: true })
    expect(furMap.anisotropy).toBe(16)
    const tag = (name) => scene.getObjectByName(name).userData
    expect(tag('protocol_plating')).toMatchObject({ rtPtGroup: 'mosEisleyDroids', rtPtRole: 'droid' })
    expect(tag('watchtower')).toMatchObject({ rtPtGroup: 'mosEisleyDroids', rtPtRole: 'giReceiver' })
    expect(tag('bantha_fur_haircards')).toMatchObject({ rtPtGroup: 'creaturesAndFur', rtPtRole: 'haircard' })
    expect(tag('bantha_body')).toMatchObject({ rtPtGroup: 'creaturesAndFur', rtPtRole: 'rig' })
    expect(tag('sandcrawler_hull')).toMatchObject({ rtPtGroup: 'sandcrawlerScrapyard', rtPtRole: 'surface' })
    expect(tag('IG88_dispenser').rtPtGroup).toBe('cantinaInterior')
    expect(tag('engine_bar').rtPtGroup).toBe('heroCraftAndWalkers')
    expect(tag('sandstone_cliff').rtPtGroup).toBeUndefined()
    // glass that only blends casts no shadow
    expect(scene.getObjectByName('windscreen').castShadow).toBe(false)

    const after = auditGal119RtPtCoverage(scene, { skyState: SKY })
    expect(after.covered).toBe(true)
    for (const key of GROUP_KEYS) expect(after[key]).toMatchObject({ present: true, covered: true, issues: [] })
    expect(prepareGal119Assets(scene)).toMatchObject({ tagged: 37, shadowsEnabled: 0, alphaTestNormalized: 0, anisotropyUpdated: 0 })
  })

  it('prepareGal119Assets takes a cutoff and webgpuParity’s anisotropy; the audit flags a dark cantina and an empty scene', () => {
    const scene = gal119Scene()
    const applyAnisotropy = vi.fn(() => 9)
    expect(prepareGal119Assets(scene, { furAlphaTestCutoff: 0.5, webgpuParity: { applyAnisotropy }, maxAnisotropy: 8 }).anisotropyUpdated).toBe(9)
    expect(applyAnisotropy).toHaveBeenCalledWith(scene, 8)
    expect(scene.getObjectByName('bantha_fur_haircards').material.alphaTest).toBe(0.5)
    expect(prepareGal119Assets(null)).toMatchObject({ tagged: 0, anisotropyUpdated: 0 })
    const dark = auditGal119RtPtCoverage(new Scene().add(group('mos_eisley_cantina', null, mesh('bar_top'))))
    expect(dark.cantinaInterior.issues).toContain('no lantern for ReSTIR DI: only daylight through the doorway reaches the interior')
    expect(auditGal119RtPtCoverage(null)).toMatchObject({ groupsPresent: 0, totalTaggedMeshes: 0, covered: false, cantinaInterior: { present: false, bvh: 'none', volumes: [] } })
  })

  it('the controller scans gal_119, hands it to the path tracer and surfaces its coverage in getState', async () => {
    const w = wave1()
    const scene = gal119Scene()
    const rt = createTatooineRtPt({ renderer: webgpu(), scene, camera: new PerspectiveCamera(), core: w.core, search: '?pt=live', skyState: SKY })
    await rt.init()
    const opts = w.core.livePathTracer.createLivePathTracer.mock.calls[0][3]
    expect(opts).toMatchObject({ skinnedMeshRefit: true, skinnedRigCount: 3, alphaTest: { enabled: true, haircardCount: 2, cutoffDefault: 0.35 }, interiorChiaroscuro: { interiorBounces: 10, interiorClampIndirect: 16, lanternCount: 4 } })
    expect(opts.interiorChiaroscuro.volumes.map((v) => v.name)).toEqual(['mos_eisley_cantina'])
    expect(namesOf(opts.bvh.dynamicRoots)).toEqual(expect.arrayContaining(['bantha_herd', 'AT-ST_walker', 'Lambda_Shuttle_Tydirium', 'C-3PO']))
    expect(opts.bvh.staticRoots.map((o) => o.name)).toContain('Jawa_Sandcrawler')
    expect(w.core.hybridReflections.createHybridReflections.mock.calls[0][3].categories).toMatchObject({ droids: 3, sandcrawler: 5, cantina: 6, ships: 7 })
    const s = rt.getState()
    expect(s).toMatchObject({ furHaircardCount: 2, skinnedRigCount: 3, emitterCount: 12, emitterCountsByKind: { engine_glow: 3, cantina_lantern: 4 }, reflectiveCountsByCategory: { droids: 3, sandcrawler: 5 }, bvhDynamicCount: 10, bvhStaticCount: 10 })
    expect(s.gal119Coverage).toMatchObject({ groupsPresent: 5, totalTaggedMeshes: 37, twinSunCount: 2, covered: false, sandcrawlerScrapyard: { bvh: 'static' } })
    // readied, then rescanned on the next origin shift
    prepareGal119Assets(scene)
    rt.notifyOriginRebase(null, 10)
    expect(rt.getState().gal119Coverage.covered).toBe(true)
    rt.syncEmitters({ suns: sunPositions(MIDNIGHT) })
    expect(rt.getState().gal119Coverage).toMatchObject({ twinSunCount: 0, covered: true })
  })
})

function look2() {
  return { texture: new Data3DTexture(new Uint16Array(2 * 2 * 2 * 4), 2, 2, 2), size: 2 }
}
