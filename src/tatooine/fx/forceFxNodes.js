import { Color, MeshBasicNodeMaterial } from 'three/webgpu'
import {
  abs, cameraFar, cameraNear, cameraPosition, cameraViewMatrix, clamp, cos, dot, exp,
  float, Fn, length, Loop, max, min, mix, modelWorldMatrix, modelWorldMatrixInverse,
  normalize, positionLocal, screenUV, select, sin, smoothstep, step, time, uv, vec2, vec3, vec4,
  viewZToPerspectiveDepth, viewportSharedTexture,
} from 'three/tsl'
import { forceSimplex3d } from './forceNoise.js'

export {
  buildLightningGeometry, createLightningLight, createLightningMaterial, createLightningMesh,
  generateLightning, LIGHTNING, lightningPixelWidth, updateLightningLight, updateLightningMesh,
} from './lightning.js'
export { createForceGrainMesh, createFrozenBolt } from './forceParticles.js'

export const FORBIDDEN_ARTIFACTS = Object.freeze([
  'visible_glass_spheres',
  'specular_fresnel_push_circles',
  'glossy_choke_rings',
  'white_stasis_wires',
  'solid_geometry_green_magick_spikes',
  'thick_smooth_white_lightning_rods',
])

export function assertForceArtifacts(artifacts = []) {
  const forbidden = artifacts.find((artifact) => FORBIDDEN_ARTIFACTS.includes(artifact))
  if (forbidden) throw new RangeError(`Forbidden Force FX artifact: ${forbidden}`)
}

export const HEAT_SHIMMER = Object.freeze({ ior: 1.008, distortion: 0.0085, specular: 0, fresnel: 0, feather: 3.2 })

/** Apply to a UV plane over the affected air. Sample the opaque scene or the viewport copy. */
export function createHeatShimmerMaterial(sceneColorNode = viewportSharedTexture(), {
  strength = 1, wind = [1, 0.2, 0.04], artifacts,
} = {}) {
  assertForceArtifacts(artifacts)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false })
  const centered = uv().mul(2).sub(1)
  const radius = length(centered)
  const viewFacing = max(0, float(1).sub(dot(centered, centered))).sqrt()
  const edgeFeather = viewFacing.abs().oneMinus().pow(HEAT_SHIMMER.feather)
  const proxyCoverage = smoothstep(0.75, 1.0, radius).oneMinus()
  const windShift = vec3(...wind).mul(time)
  const field = vec3(centered.x.mul(2.3), centered.y.mul(7.0), time.mul(0.7)).sub(windShift)
  const turbulence = vec2(forceSimplex3d(field), forceSimplex3d(field.add(vec3(15.1, 7.2, 3.9))))
  const distortion = turbulence.mul(HEAT_SHIMMER.distortion * strength * (HEAT_SHIMMER.ior - 1) / 0.008)
    .mul(proxyCoverage).mul(edgeFeather.mul(0.65).add(0.35))
  const safeUV = clamp(screenUV.add(distortion), 0, 1)
  material.colorNode = vec4(sceneColorNode.sample(safeUV).rgb, proxyCoverage)
  material.name = 'invisible_wind_heat_shimmer'
  return material
}

export const SAND = Object.freeze({
  albedo: Object.freeze([0.62, 0.44, 0.28]),
  anisotropy: 0.45,
  stretch: 3.5,
  streakAspect: Object.freeze([8, 22]),
  grains: 380,
  suspendedMotes: 140,
})

const preset = (value) => Object.freeze(value)
export const FORCE_VOLUME_PRESETS = Object.freeze({
  sand: preset({ id: 'wind_sheared_sand_volume', density: 2.6 }),
  yoda: preset({ id: 'yoda_volumetric_unleash', gradient: Object.freeze(['#08c8ff', '#20ffe8']), wispRadiusMm: Object.freeze([0.15, 0.38]), density: 6.3 }),
  nightsister: preset({
    id: 'merrin_volumetric_nightsister_fire', gradient: Object.freeze(['#006828', '#08f052', '#d8ff9a']),
    smoke: Object.freeze([0.014, 0.052, 0.022]), windTilt: 15, emberRadiusMm: Object.freeze([0.8, 2.4]), density: 8.5,
  }),
  dagan: preset({ id: 'dagan_spectral_vapor_arm', gold: Object.freeze([1, 0.72, 0.18]), cyan: Object.freeze([0.14, 0.8, 1]), density: 4.4 }),
})

function hgPhase(facing) {
  const g = SAND.anisotropy
  return float(1 - g * g).div(float(1 + g * g).sub(facing.mul(2 * g)).pow(1.5))
}

function palette(hex) {
  const color = new Color(hex)
  return vec3(color.r, color.g, color.b)
}

function curlField(p) {
  return vec3(
    sin(p.y.mul(4.1)).sub(cos(p.z.mul(3.9))),
    sin(p.z.mul(3.9)).sub(cos(p.x.mul(4.3))),
    sin(p.x.mul(4.3)).sub(cos(p.y.mul(4.1))),
  )
}

function localExitDistance(point, direction) {
  const boundary = step(vec3(0), direction).sub(0.5)
  const distance = abs(boundary.sub(point)).div(max(abs(direction), vec3(1e-6)))
  return min(distance.x, min(distance.y, distance.z))
}

/** Heterogeneous volume on a unit box. Supply local directions to the two suns. */
export function createForceVolumeMaterial(kind, {
  stages = 12, key = [0.43, 0.3, 0.85], fill = [-0.52, 0.39, 0.41],
  sceneDepth = null, artifacts,
} = {}) {
  assertForceArtifacts(artifacts)
  const config = FORCE_VOLUME_PRESETS[kind]
  if (!Object.hasOwn(FORCE_VOLUME_PRESETS, kind)) throw new RangeError(`Unknown Force volume: ${kind}`)
  if (!Number.isInteger(stages) || stages < 4 || stages > 48) throw new RangeError('Force volume needs 4–48 steps')
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false })
  material.name = config.id
  material.colorNode = Fn(() => {
    const entry = positionLocal.toVar()
    const cameraLocal = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz
    const direction = normalize(entry.sub(cameraLocal)).toVar()
    const stepLength = localExitDistance(entry, direction).div(stages).toVar()
    const transmission = float(1).toVar()
    const radiance = vec3(0).toVar()
    Loop(stages, ({ i }) => {
      const p = entry.add(direction.mul(float(i).add(0.5)).mul(stepLength)).toVar()
      const withWind = p.add(vec3(time.mul(-0.32), time.mul(-0.12), 0)).toVar()
      const sample = kind === 'sand'
        ? vec3(withWind.x.div(SAND.stretch), withWind.y, withWind.z).mul(15)
        : withWind.add(curlField(withWind).mul(0.16)).mul(9)
      const tilt = kind === 'nightsister' ? Math.tan(config.windTilt * Math.PI / 180) : 0
      const shape = vec3(p.x.sub(p.y.mul(tilt)), p.y, p.z).mul(kind === 'sand' ? vec3(1.6, 4.1, 2.1) : vec3(2.6, 1.95, 2.6))
      const envelope = smoothstep(0.28, 1, length(shape)).oneMinus()
      const noise = forceSimplex3d(sample).mul(0.5).add(0.5).toVar()
      const density = smoothstep(0.26, 0.78, noise).mul(envelope).mul(config.density)
      let coverage = float(1)
      if (sceneDepth) {
        const view = cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(p, 1)))
        const sampleDepth = viewZToPerspectiveDepth(view.z, cameraNear, cameraFar)
        coverage = select(sampleDepth.lessThanEqual(sceneDepth.sample(screenUV).r), float(1), float(0))
      }
      const absorb = exp(density.mul(stepLength).mul(coverage).negate()).toVar()
      let light
      if (kind === 'sand') {
        const sunOne = hgPhase(dot(direction, normalize(vec3(...key))))
        const sunTwo = hgPhase(dot(direction, normalize(vec3(...fill))))
        light = vec3(...SAND.albedo).mul(sunOne.mul(0.64).add(sunTwo.mul(0.26)).add(0.1))
      } else if (kind === 'nightsister') {
        const base = mix(palette(config.gradient[0]), palette(config.gradient[1]), smoothstep(0.36, 0.7, noise))
        const flame = mix(base, palette(config.gradient[2]), smoothstep(0.68, 0.95, noise)).mul(2.3)
        light = mix(vec3(...config.smoke), flame, smoothstep(0.42, 0.72, noise))
      } else if (kind === 'yoda') {
        light = mix(palette(config.gradient[0]), palette(config.gradient[1]), noise).mul(noise.mul(2.3))
      } else {
        const vapor = smoothstep(0.2, 0.94, length(shape)).mul(0.65).add(0.35)
        light = mix(vec3(...config.gold), vec3(...config.cyan), noise).mul(vapor)
      }
      radiance.addAssign(light.mul(transmission).mul(absorb.oneMinus()))
      transmission.mulAssign(absorb)
    })
    const alpha = transmission.oneMinus()
    return vec4(radiance.div(max(alpha, 1e-5)), alpha)
  })()
  return material
}
