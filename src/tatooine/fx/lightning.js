import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh,
  MeshBasicNodeMaterial, PointLight, Vector3,
} from 'three/webgpu'
import {
  attribute, cameraProjectionMatrix, floor, hash, max, modelViewMatrix, normalize,
  positionLocal, screenSize, smoothstep, time, varying, vec2, vec3, vec4,
} from 'three/tsl'

export const LIGHTNING = Object.freeze({
  vertices: Object.freeze([104, 156]),
  kinkDegrees: Object.freeze([30, 75]),
  spacingM: Object.freeze([0.01, 0.02]),
  forks: Object.freeze([15, 25]),
  radiusM: Object.freeze([
    Object.freeze([0.00035, 0.00105]), Object.freeze([0.00018, 0.00045]), Object.freeze([0.00008, 0.00024]),
  ]),
  colors: Object.freeze(['#c2dcff', '#3898ff', '#5b38ff']),
  intensity: Object.freeze([55, 24, 10]),
  corona: Object.freeze([0.24, 0.34, 1]),
  minPixels: 1.1,
  flickerHz: 18,
})

export function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function between(random, [lo, hi]) {
  return lo + random() * (hi - lo)
}

function pointsBetween(start, end, segments, random) {
  const axis = new Vector3().subVectors(end, start).normalize()
  const side = new Vector3(0, Math.abs(axis.y) > 0.9 ? 0 : 1, Math.abs(axis.y) > 0.9 ? 1 : 0)
    .cross(axis).normalize().applyAxisAngle(axis, random() * Math.PI * 2)
  const spacing = start.distanceTo(end) / segments
  const points = [start.clone()]
  for (let i = 1; i < segments; i++) {
    const point = start.clone().lerp(end, i / segments)
    if (i % 2) {
      side.applyAxisAngle(axis, (random() - 0.5) * 0.6)
      point.addScaledVector(side, Math.tan((17 + random() * 18) * Math.PI / 180) * spacing)
    }
    points.push(point)
  }
  points.push(end.clone())
  return points
}

/** All positions and radii use metres. One call generates the attachments for one hand. */
export function generateLightning(start, end, { seed = 17 } = {}) {
  const distance = start.distanceTo(end)
  if (distance < 0.001 || !Number.isFinite(distance)) throw new RangeError('Lightning needs distinct finite endpoints')
  const sampled = seededRandom(seed)
  const count = 2 * Math.round((distance / 0.015) / 2) + 1
  const primaryCount = Math.min(155, Math.max(105, count))
  const primary = pointsBetween(start, end, primaryCount - 1, sampled)
  const ribbons = [{ points: primary, level: 0, radius: between(sampled, LIGHTNING.radiusM[0]) }]
  const forks = Math.floor(between(sampled, [15, 26]))
  const axis = new Vector3().subVectors(end, start).normalize()
  const reference = new Vector3(0, Math.abs(axis.y) > 0.9 ? 0 : 1, Math.abs(axis.y) > 0.9 ? 1 : 0)
  const side = reference.cross(axis).normalize()
  for (let i = 0; i < forks; i++) {
    const root = primary[Math.floor((i + 0.4 + sampled() * 0.45) / forks * (primaryCount - 1))]
    const forkDir = side.clone().applyAxisAngle(axis, sampled() * Math.PI * 2)
      .addScaledVector(axis, 0.25 + sampled()).normalize()
    const forkLength = distance * (0.05 + sampled() * 0.19)
    const tip = root.clone().addScaledVector(forkDir, forkLength)
    const vertices = Math.min(22, Math.max(4, 2 * Math.round(forkLength / 0.03)))
    const points = pointsBetween(root, tip, vertices, sampled)
    ribbons.push({ points, level: 1, radius: between(sampled, LIGHTNING.radiusM[1]) })
    if (i % 2 === 0) {
      const twigRoot = points[Math.floor(vertices * 0.55)]
      const twigTip = twigRoot.clone().addScaledVector(forkDir, forkLength * 0.38)
        .addScaledVector(axis, forkLength * (sampled() - 0.5))
      ribbons.push({ points: pointsBetween(twigRoot, twigTip, 4, sampled), level: 2, radius: between(sampled, LIGHTNING.radiusM[2]) })
    }
  }
  return ribbons
}

export function lightningPixelWidth(physicalPixels) {
  const width = Math.max(LIGHTNING.minPixels, physicalPixels)
  return { width, flux: physicalPixels / width }
}

export function buildLightningGeometry(ribbons) {
  const positions = [], tangents = [], colors = [], sides = [], radius = [], indices = []
  const tangent = new Vector3()
  for (const { points, level, radius: radiusM } of ribbons) {
    const color = new Color(LIGHTNING.colors[level]).multiplyScalar(LIGHTNING.intensity[level])
    const start = positions.length / 3
    points.forEach((point, i) => {
      tangent.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize()
      for (const sign of [-1, 1]) {
        positions.push(point.x, point.y, point.z)
        tangents.push(tangent.x, tangent.y, tangent.z)
        colors.push(color.r, color.g, color.b)
        sides.push(sign)
        radius.push(radiusM)
      }
      if (i < points.length - 1) {
        const a = start + i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('arcTangent', new Float32BufferAttribute(tangents, 3))
  geometry.setAttribute('arcColor', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('arcSide', new Float32BufferAttribute(sides, 1))
  geometry.setAttribute('arcRadius', new Float32BufferAttribute(radius, 1))
  geometry.setIndex(indices)
  return geometry
}

export function createLightningMaterial(seed = 17) {
  const material = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, side: DoubleSide,
    toneMapped: false, forceSinglePass: true,
  })
  const arcColor = attribute('arcColor', 'vec3')
  const arcSide = attribute('arcSide', 'float')
  const arcRadius = attribute('arcRadius', 'float')
  const view = modelViewMatrix.mul(vec4(positionLocal, 1))
  const tangent = modelViewMatrix.mul(vec4(attribute('arcTangent', 'vec3'), 0))
  const clip = cameraProjectionMatrix.mul(view)
  const tip = cameraProjectionMatrix.mul(view.add(tangent.mul(0.01)))
  const resolution = screenSize
  const motion = tip.xy.div(max(0.001, tip.w)).sub(clip.xy.div(max(0.001, clip.w))).mul(resolution)
  const across = normalize(vec2(motion.y.negate().add(1e-7), motion.x))
  const physicalWidth = arcRadius.mul(cameraProjectionMatrix.element(1).y.abs())
    .mul(resolution.y).div(max(0.001, clip.w))
  const width = max(LIGHTNING.minPixels, physicalWidth)
  const flux = varying(physicalWidth.div(width))
  const coronaWidth = 2.6
  const offset = across.mul(width).mul(coronaWidth).mul(arcSide).div(resolution).mul(clip.w)
  material.vertexNode = vec4(clip.xy.add(offset), clip.zw)
  const flicker = hash(floor(time.mul(LIGHTNING.flickerHz)).add(seed)).mul(0.65).add(0.35)
  const acrossRibbon = varying(arcSide).abs()
  const core = smoothstep(0.8, 1.2, acrossRibbon.mul(coronaWidth)).oneMinus()
  const glow = smoothstep(0, 1, acrossRibbon).oneMinus().pow(2)
  const emission = varying(arcColor).mul(core).add(vec3(...LIGHTNING.corona).mul(glow))
  material.colorNode = vec4(emission.mul(flicker).mul(flux), 1)
  return material
}

export function createLightningMesh(start, end, { seed = 17 } = {}) {
  const mesh = new Mesh(buildLightningGeometry(generateLightning(start, end, { seed })), createLightningMaterial(seed))
  mesh.frustumCulled = false
  mesh.name = 'fractal_sith_lightning'
  return mesh
}

/** Retarget the live ribbon to hand/victim sockets. Keep the material and its clock. */
export function updateLightningMesh(mesh, start, end, { seed = 17 } = {}) {
  const geometry = buildLightningGeometry(generateLightning(start, end, { seed }))
  mesh.geometry.dispose()
  mesh.geometry = geometry
}

export function createLightningLight() {
  return new PointLight(0x3898ff, 0, 2, 2)
}

export function updateLightningLight(light, position, seconds, seed = 17) {
  light.position.copy(position)
  const flicker = seededRandom(seed + Math.floor(seconds * LIGHTNING.flickerHz))()
  light.intensity = 6 + 14 * flicker
}
