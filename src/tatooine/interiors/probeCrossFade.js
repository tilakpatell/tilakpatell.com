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
