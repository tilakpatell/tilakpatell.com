import { DataUtils, NearestFilter, Object3D, Quaternion, Texture, Vector3 } from 'three'
import {
  BufferAttribute, BufferGeometry, DirectionalLight, Mesh, PerspectiveCamera, Scene, WebGPURenderer,
} from 'three/webgpu'
import { lights } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import { bindTwoHandIk, createArmIkSolver } from './armIk.js'
import { createGpuHeroCloth } from './clothGpu.js'
import { CLOTH_COLUMNS, createHeroCloth, createPcaClothNode, createPcaClothTexture } from './clothSim.js'
import { createMultiLobeMaterial, SKIN_SCATTER } from './multiLobeMaterial.js'

describe('character multi-lobe materials', () => {
  it('uses wet cornea, clearcoat and dusty woven PBR settings', () => {
    const map = new Texture()
    const eyes = createMultiLobeMaterial('eyes')
    const armor = createMultiLobeMaterial('armor', { ormMap: map })
    const robes = createMultiLobeMaterial('robes')
    expect(eyes).toMatchObject({ ior: 1.376, clearcoat: 1, clearcoatRoughness: 0.03 })
    expect(armor).toMatchObject({ clearcoat: 0.95, roughnessMap: map, metalnessMap: map, aoMap: map })
    expect(armor.clearcoatRoughnessNode.isNode).toBe(true)
    expect(robes).toMatchObject({ sheen: 0.8, sheenRoughness: 0.82 })
    expect(() => createMultiLobeMaterial('unknown')).toThrow(RangeError)
  })

  it('holds the specified thickness-driven scatter in its physical lighting model', () => {
    const material = createMultiLobeMaterial('skin', { thicknessMap: new Texture() })
    expect(material.isMeshPhysicalNodeMaterial).toBe(true)
    expect(material.scatterThickness.isNode).toBe(true)
    expect(material.setupLightingModel().direct).toBeTypeOf('function')
    expect(SKIN_SCATTER).toEqual([0.92, 0.28, 0.14])
  })
})

describe('cape cloth', () => {
  it('pins the shoulders, responds to impulses and honors body capsule clearance', () => {
    const cloth = createHeroCloth()
    expect(cloth.positions.length).toBe(12 * 10 * 3)
    expect(cloth.indices.length).toBe(11 * 9 * 6)
    const initialPins = cloth.positions.slice(0, CLOTH_COLUMNS * 3)
    const radius = 0.11
    const collider = { start: new Vector3(0, -0.35, 0.02), end: new Vector3(0, -0.7, 0.02), radius }
    const sample = new Vector3()
    cloth.impulse(new Vector3(0, 0, 2))
    cloth.step(1 / 60, { wind: () => new Vector3(0, 0, 1), capsules: [collider] })
    expect(cloth.positions.slice(0, CLOTH_COLUMNS * 3)).toEqual(initialPins)
    expect(cloth.positions.at(-1)).toBeGreaterThan(0)
    for (let i = initialPins.length; i < cloth.positions.length; i += 3) {
      sample.fromArray(cloth.positions, i)
      const capsulePoint = new Vector3(0, Math.min(-0.35, Math.max(-0.7, sample.y)), 0.02)
      expect(sample.distanceTo(capsulePoint)).toBeGreaterThan(radius - 1e-6)
    }
    const newPins = initialPins.map((value, i) => i % 3 === 2 ? value + 0.04 : value)
    cloth.step(1 / 60, { pins: newPins })
    expect(cloth.positions.slice(0, initialPins.length)).toEqual(newPins)
    expect(() => cloth.step(1 / 60, { capsules: Array(5).fill(collider) })).toThrow(RangeError)
  })

  it('stores eight half-float pose deltas below 64 KiB and returns a vertex node', () => {
    const modes = Array.from({ length: 8 }, (_, i) => Float32Array.of(i + 0.5, 0, -i))
    const texture = createPcaClothTexture(modes)
    expect(texture.image).toMatchObject({ width: 8, height: 1 })
    expect(texture.image.data.byteLength).toBe(64)
    expect(DataUtils.fromHalfFloat(texture.image.data[7 * 4])).toBe(7.5)
    expect(texture.minFilter).toBe(NearestFilter)
    expect(createPcaClothNode(texture).positionNode.isNode).toBe(true)
    expect(() => createPcaClothTexture(Array(8).fill(new Float32Array(1024 * 3)))).toThrow(RangeError)
  })

  it('builds four race-free compute passes and a lit cape shader', () => {
    const cloth = createGpuHeroCloth()
    const canvas = { width: 128, height: 128, style: {}, addEventListener() {} }
    const renderer = new WebGPURenderer({ canvas })
    renderer.hasFeature = () => false
    // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
    renderer._bindings = { getSharedBindGroup: (group) => group }
    expect(cloth.computePasses).toHaveLength(4)
    for (const compute of cloth.computePasses) {
      const builder = renderer.backend.createNodeBuilder(null, renderer)
      builder.compute = compute
      builder.build()
      expect(builder.computeShader).toContain('workgroup_size')
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(cloth.positions, 3))
    geometry.setIndex(new BufferAttribute(cloth.indices, 1))
    geometry.computeVertexNormals()
    const skin = createMultiLobeMaterial('skin', { positionNode: cloth.positionNode, normalNode: cloth.normalNode })
    const object = new Mesh(geometry, skin)
    const builder = renderer.backend.createNodeBuilder(object, renderer)
    Object.assign(builder, {
      camera: new PerspectiveCamera(), scene: new Scene(), material: skin, lightsNode: lights([new DirectionalLight()]),
    })
    builder.context.material = skin
    builder.build()
    expect(builder.vertexShader).toContain('vertex_index')
    expect(builder.fragmentShader).toContain('0.92')
    cloth.dispose()
  })
})

describe('analytic arm IK', () => {
  it('preserves segment lengths, follows a pole and clamps unreachable targets', () => {
    const solve = createArmIkSolver()
    const origin = new Vector3()
    const pole = new Vector3(0, 1, 0)
    const target = new Vector3(1, 0, 0)
    const { elbow, wrist, reached } = solve(origin, target, pole, 0.7, 0.6)
    expect(reached).toBe(true)
    expect(wrist.distanceTo(target)).toBeCloseTo(0)
    expect(elbow.length()).toBeCloseTo(0.7)
    expect(elbow.distanceTo(wrist)).toBeCloseTo(0.6)
    expect(elbow.y).toBeGreaterThan(0)
    expect(solve(origin, new Vector3(3, 0, 0), pole, 0.7, 0.6).wrist.length()).toBeCloseTo(1.3)
    expect(solve(origin, origin, pole, 0.7, 0.6).wrist.length()).toBeCloseTo(0.1)
    expect(solve(origin, origin, pole, 0.7, 0.7).elbow.length()).toBeCloseTo(0.7)
  })

  it('matches both animated hand socket positions and orientations', () => {
    const arm = (x) => {
      const upper = new Object3D(), lower = new Object3D(), hand = new Object3D()
      upper.position.x = x
      lower.position.y = hand.position.y = -0.6
      upper.add(lower)
      lower.add(hand)
      return { upper, lower, hand }
    }
    const right = arm(0.32), left = arm(-0.32)
    const rifle = new Object3D(), grip = new Object3D(), foregrip = new Object3D()
    rifle.position.set(0.1, -0.45, 0.5)
    rifle.rotation.y = 0.33
    grip.position.x = 0.1
    foregrip.position.set(-0.1, 0, 0.16)
    rifle.add(grip, foregrip)
    const lock = bindTwoHandIk(right, left)
    const pole = new Vector3(0, -1, 0)
    expect(lock(grip, foregrip, pole, pole)).toEqual({ primary: true, offhand: true })
    for (const [hand, socket] of [[right.hand, grip], [left.hand, foregrip]]) {
      expect(hand.getWorldPosition(new Vector3()).distanceTo(socket.getWorldPosition(new Vector3()))).toBeCloseTo(0)
      expect(hand.getWorldQuaternion(new Quaternion()).angleTo(socket.getWorldQuaternion(new Quaternion()))).toBeCloseTo(0)
    }
  })
})
