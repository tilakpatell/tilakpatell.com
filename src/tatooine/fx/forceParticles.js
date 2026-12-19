import {
  AdditiveBlending, BufferGeometry, CapsuleGeometry, DoubleSide, Float32BufferAttribute,
  Group, Mesh, MeshBasicNodeMaterial,
} from 'three/webgpu'
import {
  attribute, cameraProjectionMatrix, fract, length, max, modelViewMatrix, normalize,
  positionLocal, screenSize, smoothstep, time, vec2, vec3, vec4,
} from 'three/tsl'
import { seededRandom } from './lightning.js'

const grainPresets = {
  wind: { count: 380, aspect: [8, 22], thickness: [0.0006, 0.002], color: [0.62, 0.44, 0.28], speed: [1.5, 0.11, 0.1] },
  stasis: { count: 140, aspect: [1, 1], thickness: [0.0005, 0.0019], color: [0.62, 0.44, 0.28], speed: [0, 0, 0] },
  embers: { count: 90, aspect: [2, 5], thickness: [0.0016, 0.0048], color: [0.58, 2.4, 0.15], speed: [0.12, 0.45, 0.08] },
}

/** A single draw call of motion-aligned billboards inside a local metre-scale volume. */
export function createForceGrainMesh(kind = 'wind', { seed = 17, size = [3, 0.8, 1.4] } = {}) {
  if (!Object.hasOwn(grainPresets, kind)) throw new RangeError(`Unknown Force grains: ${kind}`)
  const { count, aspect, thickness, color, speed } = grainPresets[kind]
  const random = seededRandom(seed)
  const positions = [], corners = [], shapes = [], indices = []
  for (let i = 0; i < count; i++) {
    const center = [random(), random(), random()]
    const width = thickness[0] + random() * (thickness[1] - thickness[0])
    const ratio = aspect[0] + random() * (aspect[1] - aspect[0])
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      positions.push(...center)
      corners.push(u, v)
      shapes.push(width, ratio)
    }
    const a = i * 4
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('grainCorner', new Float32BufferAttribute(corners, 2))
  geometry.setAttribute('grainShape', new Float32BufferAttribute(shapes, 2))
  geometry.setIndex(indices)

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
  if (kind === 'embers') material.blending = AdditiveBlending
  const corner = attribute('grainCorner', 'vec2')
  const shape = attribute('grainShape', 'vec2')
  const velocity = vec3(...speed)
  const center = fract(positionLocal.add(velocity.mul(time).div(vec3(...size)))).sub(0.5).mul(vec3(...size))
  const view = modelViewMatrix.mul(vec4(center, 1))
  const tip = view.add(modelViewMatrix.mul(vec4(velocity.mul(0.02), 0)))
  const clip = cameraProjectionMatrix.mul(view)
  const clipTip = cameraProjectionMatrix.mul(tip)
  const motion = clipTip.xy.div(max(0.001, clipTip.w)).sub(clip.xy.div(max(0.001, clip.w))).mul(screenSize)
  const along = normalize(motion.add(vec2(1e-6, 0)))
  const perpendicular = vec2(along.y.negate(), along.x)
  const thicknessPx = shape.x.mul(cameraProjectionMatrix.element(1).y.abs()).mul(screenSize.y).div(max(0.001, clip.w))
  const px = along.mul(corner.x).mul(shape.y).add(perpendicular.mul(corner.y)).mul(max(0.75, thicknessPx))
  material.vertexNode = vec4(clip.xy.add(px.div(screenSize).mul(clip.w)), clip.zw)
  const edge = smoothstep(0, 1, length(corner)).oneMinus()
  material.colorNode = vec4(vec3(...color), edge)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = `force-grains-${kind}`
  return mesh
}

/** Visual-only frozen bolt core and suspended sand. Supply the air shimmer separately. */
export function createFrozenBolt({ trailLength = 0.18, seed = 17 } = {}) {
  const group = new Group()
  group.name = 'cal_frozen_blaster_bolt'
  const coreMaterial = new MeshBasicNodeMaterial({ toneMapped: false })
  coreMaterial.colorNode = vec3(7, 0.7, 0.19)
  const haloMaterial = new MeshBasicNodeMaterial({
    toneMapped: false, transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false,
  })
  haloMaterial.colorNode = vec3(1, 0.035, 0.01)
  const core = new Mesh(new CapsuleGeometry(0.0045, trailLength, 4, 8), coreMaterial)
  const halo = new Mesh(new CapsuleGeometry(0.0068, trailLength, 4, 8), haloMaterial)
  core.rotation.z = halo.rotation.z = Math.PI * 0.5
  group.add(core, halo, createForceGrainMesh('stasis', { seed, size: [0.64, 0.4, 0.4] }))
  return group
}
