import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  assertForceArtifacts, createForceGrainMesh, createForceVolumeMaterial, createFrozenBolt, createHeatShimmerMaterial,
  createLightningMesh, FORBIDDEN_ARTIFACTS, FORCE_VOLUME_PRESETS, generateLightning, HEAT_SHIMMER,
  LIGHTNING, lightningPixelWidth, SAND, updateLightningMesh,
} from './forceFxNodes.js'

const start = new Vector3(0.1, 0.3, 0.5)
const end = new Vector3(1.9, 0.1, -0.1)

describe('Force 2.0.0-ilm', () => {
  it('rejects every forbidden artifact at the factory boundary', () => {
    expect(FORBIDDEN_ARTIFACTS).toHaveLength(6)
    for (const artifact of FORBIDDEN_ARTIFACTS) {
      expect(() => assertForceArtifacts([artifact])).toThrow(artifact)
      expect(() => createHeatShimmerMaterial(undefined, { artifacts: [artifact] })).toThrow(artifact)
      expect(() => createForceVolumeMaterial('nightsister', { artifacts: [artifact] })).toThrow(artifact)
    }
  })

  it('keeps refraction, scatter and preset parameters', () => {
    expect(HEAT_SHIMMER).toEqual({ ior: 1.008, distortion: 0.0085, specular: 0, fresnel: 0, feather: 3.2 })
    expect(createHeatShimmerMaterial()).toMatchObject({ depthWrite: false, transparent: true })
    expect(SAND).toMatchObject({ albedo: [0.62, 0.44, 0.28], anisotropy: 0.45, stretch: 3.5, grains: 380, streakAspect: [8, 22] })
    expect(FORCE_VOLUME_PRESETS.nightsister).toMatchObject({ windTilt: 15, smoke: [0.014, 0.052, 0.022] })
    expect(FORCE_VOLUME_PRESETS.yoda.gradient).toEqual(['#08c8ff', '#20ffe8'])
    expect(FORCE_VOLUME_PRESETS.dagan.cyan).toEqual([0.14, 0.8, 1])
    expect(createForceGrainMesh().geometry.index.count).toBe(380 * 6)
    expect(createFrozenBolt().children[2].geometry.index.count).toBe(140 * 6)
  })

  it('creates deterministic kinked, branched arcs within the geometry budget', () => {
    const ribbons = generateLightning(start, end, { seed: 19 })
    const [primary] = ribbons
    expect(ribbons).toEqual(generateLightning(start, end, { seed: 19 }))
    expect(primary.points[0]).toEqual(start)
    expect(primary.points.at(-1)).toEqual(end)
    expect(primary.points.length).toBeGreaterThanOrEqual(104)
    expect(primary.points.length).toBeLessThanOrEqual(156)
    expect(ribbons.filter(({ level }) => level === 1).length).toBeGreaterThanOrEqual(15)
    expect(ribbons.filter(({ level }) => level === 1).length).toBeLessThanOrEqual(25)
    expect(ribbons.some(({ level }) => level === 2)).toBe(true)
    for (let i = 1; i < primary.points.length - 1; i++) {
      const incoming = primary.points[i].clone().sub(primary.points[i - 1])
      const outgoing = primary.points[i + 1].clone().sub(primary.points[i])
      const degrees = incoming.angleTo(outgoing) * 180 / Math.PI
      expect(degrees).toBeGreaterThanOrEqual(30)
      expect(degrees).toBeLessThanOrEqual(75)
      expect(incoming.length()).toBeGreaterThanOrEqual(0.01)
      expect(incoming.length()).toBeLessThanOrEqual(0.02)
    }
    for (const { level, radius } of ribbons) {
      expect(radius).toBeGreaterThanOrEqual(LIGHTNING.radiusM[level][0])
      expect(radius).toBeLessThanOrEqual(LIGHTNING.radiusM[level][1])
    }
  })

  it('conserves flux while clamping and re-anchors the geometry independently of the material', () => {
    expect(lightningPixelWidth(0.24).width).toBe(1.1)
    expect(lightningPixelWidth(0.24).flux * 1.1).toBeCloseTo(0.24)
    expect(lightningPixelWidth(3)).toEqual({ width: 3, flux: 1 })
    expect(LIGHTNING).toMatchObject({ flickerHz: 18, colors: ['#c2dcff', '#3898ff', '#5b38ff'] })
    const arc = createLightningMesh(start, end)
    const { geometry, material } = arc
    updateLightningMesh(arc, end, start)
    expect(arc.geometry).not.toBe(geometry)
    expect(arc.material).toBe(material)
    expect(arc.geometry.attributes.position.getX(0)).toBeCloseTo(end.x)
  })

  it.each([false, true])('generates TSL shaders for both backends (WebGL fallback %s)', (forceWebGL) => {
    const canvas = { width: 128, height: 128, style: {}, addEventListener() {} }
    const renderer = new WebGPURenderer({ canvas, forceWebGL })
    renderer.hasFeature = () => false
    // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
    renderer._bindings = { getSharedBindGroup: (group) => group }
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    const meshes = [
      ...Object.keys(FORCE_VOLUME_PRESETS).map((kind) => new Mesh(new BoxGeometry(), createForceVolumeMaterial(kind))),
      new Mesh(new BoxGeometry(), createHeatShimmerMaterial()),
      createLightningMesh(start, end),
      createForceGrainMesh(),
    ]
    for (const object of meshes) {
      const builder = renderer.backend.createNodeBuilder(object, renderer)
      Object.assign(builder, { camera, scene, material: object.material })
      builder.context.material = object.material
      builder.build()
      expect(builder.fragmentShader.length).toBeGreaterThan(100)
      expect(builder.vertexShader.length).toBeGreaterThan(100)
    }
  })
})
