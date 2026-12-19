import { add, clamp01, dot, scale, subtract, unit } from './portalGeometry.js'

export const DOORWAY_RAMP_M = 2.5
export const SH_COEFFICIENTS = 9

// centerXYZ defines the aperture threshold, normal points from exterior into the room.
export function doorwayBlendWeight(eye, { centerXYZ, normal }, rampM = DOORWAY_RAMP_M) {
  if (!(rampM > 0)) throw new RangeError('Doorway ramp must be positive')
  const fraction = clamp01(0.5 + dot(subtract(eye, centerXYZ), unit(normal)) / rampM)
  return fraction * fraction * (3 - 2 * fraction)
}

// All nine real SH coefficients are linear RGB triples. Blend in linear light.
export function crossFadeSH9(outdoor, indoor, weight, out = Array.from({ length: SH_COEFFICIENTS }, () => [0, 0, 0])) {
  if (outdoor.length !== SH_COEFFICIENTS || indoor.length !== SH_COEFFICIENTS) throw new RangeError('Expected nine SH coefficients')
  const t = clamp01(weight)
  for (let i = 0; i < SH_COEFFICIENTS; i++) {
    for (let j = 0; j < 3; j++) out[i][j] = outdoor[i][j] + (indoor[i][j] - outdoor[i][j]) * t
  }
  return out
}

// Real SH diffuse irradiance in the same basis as Three's LightProbe.
export function evaluateSH9(coefficients, [x, y, z]) {
  const basis = [
    0.886227, 1.023328 * y, 1.023328 * z, 1.023328 * x,
    0.858086 * x * y, 0.858086 * y * z, 0.743125 * z * z - 0.247708,
    0.858086 * x * z, 0.429043 * (x * x - y * y),
  ]
  return basis.reduce((rgb, weight, i) => add(rgb, scale(coefficients[i], weight)), [0, 0, 0])
}

export function updateDoorwayProbe(eye, door, outdoor, indoor, probe, scratch) {
  const weight = doorwayBlendWeight(eye, door)
  const sh = crossFadeSH9(outdoor, indoor, weight, scratch)
  for (let i = 0; i < SH_COEFFICIENTS; i++) probe.sh.coefficients[i].fromArray(sh[i])
  return weight
}

// Physically-plausible linear-light SH9 profiles (L0 ambient + L1 warm bounce / sky gradient + L2 directional wrap)
export const EXTERIOR_BINARY_SUN_SH9 = Object.freeze([
  Object.freeze([0.86, 0.78, 0.64]),
  Object.freeze([0.24, 0.22, 0.28]),
  Object.freeze([0.12, 0.09, 0.05]),
  Object.freeze([0.18, 0.14, 0.08]),
  Object.freeze([0.04, 0.03, 0.02]),
  Object.freeze([0.03, 0.02, 0.02]),
  Object.freeze([0.06, 0.05, 0.03]),
  Object.freeze([0.04, 0.03, 0.02]),
  Object.freeze([0.05, 0.04, 0.02]),
])

const makeInteriorProfile = (id, l0, l1y, l1z, l1x, exposure, bounceHex, fogHex) => Object.freeze({
  id,
  targetExposure: exposure,
  bounceColor: bounceHex,
  fogTint: fogHex,
  sh9: Object.freeze([
    Object.freeze(l0),
    Object.freeze(l1y),
    Object.freeze(l1z),
    Object.freeze(l1x),
    Object.freeze([0.02, 0.014, 0.008]),
    Object.freeze([0.018, 0.012, 0.007]),
    Object.freeze([0.03, 0.02, 0.01]),
    Object.freeze([0.015, 0.01, 0.006]),
    Object.freeze([0.02, 0.014, 0.008]),
  ]),
})

/** Warm bounced interior SH9 & exposure adaptation profiles for all 7 canonical Tatooine interiors. */
export const INTERIOR_LIGHTING_PROFILES = Object.freeze({
  cantina: makeInteriorProfile('cantina', [0.46, 0.31, 0.17], [0.14, 0.09, 0.04], [0.08, 0.05, 0.02], [0.06, 0.04, 0.02], 1.48, 0xffaa52, 0x3b2514),
  lars: makeInteriorProfile('lars', [0.54, 0.42, 0.29], [0.22, 0.17, 0.11], [0.05, 0.04, 0.03], [0.04, 0.03, 0.02], 1.32, 0xffc88a, 0x5c3e26),
  palace: makeInteriorProfile('palace', [0.34, 0.21, 0.11], [0.11, 0.06, 0.02], [0.09, 0.05, 0.02], [0.05, 0.03, 0.01], 1.62, 0xff8a36, 0x2b180d),
  bay94: makeInteriorProfile('bay94', [0.68, 0.58, 0.45], [0.26, 0.22, 0.18], [0.08, 0.06, 0.04], [0.07, 0.05, 0.03], 1.16, 0xffd59e, 0x705840),
  sandcrawler: makeInteriorProfile('sandcrawler', [0.32, 0.20, 0.10], [0.08, 0.05, 0.02], [0.07, 0.04, 0.02], [0.06, 0.03, 0.01], 1.56, 0xff8c3a, 0x29190e),
  barge: makeInteriorProfile('barge', [0.42, 0.27, 0.15], [0.12, 0.08, 0.04], [0.06, 0.04, 0.02], [0.05, 0.03, 0.02], 1.42, 0xff9e44, 0x382112),
  kenobi: makeInteriorProfile('kenobi', [0.48, 0.37, 0.24], [0.15, 0.11, 0.07], [0.05, 0.04, 0.02], [0.05, 0.03, 0.02], 1.35, 0xffbe76, 0x4b3422),
})

/**
 * Combines multiple doorway/cutout ramps (e.g., sunken pit + stairwell aperture) smoothly
 * without sudden jumps or double-blending overshoot.
 */
export function evaluateMultiDoorwayBlend(eye, doors = [], rampM = DOORWAY_RAMP_M) {
  let maxWeight = 0
  let primaryDoor = null
  for (const door of doors) {
    if (!door?.centerXYZ || !door?.normal) continue
    const w = doorwayBlendWeight(eye, door, door.rampM ?? rampM)
    if (w > maxWeight) {
      maxWeight = w
      primaryDoor = door
    }
  }
  return { weight: maxWeight, door: primaryDoor }
}

/**
 * Physically-motivated asymmetric eye exposure adapter: slower dark adaptation entering
 * a shaded interior (tauDark), faster bright adaptation stepping back into twin-sun glare (tauLight).
 */
export function createExposureAdapter({
  exteriorExposure = 1.0,
  interiorExposure = 1.48,
  tauDark = 0.65,
  tauLight = 0.35,
  minExposure = 0.7,
  maxExposure = 1.85,
} = {}) {
  let current = exteriorExposure
  let target = exteriorExposure
  let lastBlend = 0

  function update(blendWeight, dt, { overrideInteriorExposure = interiorExposure, overrideExteriorExposure = exteriorExposure } = {}) {
    const w = clamp01(blendWeight)
    lastBlend = w
    target = Math.min(maxExposure, Math.max(minExposure,
      overrideExteriorExposure + (overrideInteriorExposure - overrideExteriorExposure) * w))
    if (!Number.isFinite(dt) || dt <= 0) return current
    const tau = target > current ? tauDark : tauLight
    const alpha = 1 - Math.exp(-dt / Math.max(1e-3, tau))
    current += (target - current) * alpha
    return current
  }

  function reset(value = exteriorExposure) {
    current = value
    target = value
    lastBlend = 0
    return current
  }

  return {
    update,
    reset,
    get value() { return current },
    get target() { return target },
    get blendWeight() { return lastBlend },
  }
}
