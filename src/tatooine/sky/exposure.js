// The camera's exposure from the light that falls on the scene, as an
// incident-light meter would set it (EV at ISO 100), and the pre-exposure
// every light and the sky are multiplied by before they reach a half-float
// target (Lagarde and de Rousiers, "Moving Frostbite to PBR", 2014). Pure.

/** EV100 for an illuminance on a level surface, in lux (incident meter, C = 250). */
export function ev100FromIlluminance(lux) {
  return Math.log2(Math.max(lux, 1e-6) / 2.5)
}

/** EV100 for a mean scene luminance, in cd/m² (averaging meter, K = 12.5). */
export function ev100FromLuminance(nits) {
  return Math.log2(Math.max(nits, 1e-6) * 8)
}

/** The darkest a night is metered: starlight with the eye's own gain, so stars and sand still read. */
export const NIGHT_EV100 = -2.5

/**
 * The factor every radiance is multiplied by before tone mapping:
 * 1 / (1.2 · 2^EV100), the saturating exposure of a camera at ISO 100.
 * @param {number} ev100
 * @param {number} [compensation] stops brighter (+) or darker (-)
 */
export function preExposure(ev100, compensation = 0) {
  return 1 / (1.2 * 2 ** (Math.max(ev100, NIGHT_EV100) - compensation))
}

/** The eye's adaptation: EV moves toward its target with a time constant, in seconds. */
export function adaptEV(current, target, dt, tau = 1.5) {
  if (!Number.isFinite(current)) return target
  return target + (current - target) * Math.exp(-Math.max(0, dt) / tau)
}

/**
 * How the eye sees in dim light, which the film imitates ("day for night"):
 * it never adapts all the way, so a moonlit desert reads darker than noon,
 * and its rods shift what colour it keeps toward blue (the Purkinje shift).
 * From EV 8 (deep dusk) down to EV −3 (starlight) both come in smoothly.
 * @param {number} ev100 the metered exposure
 * @param {boolean} [sunsUp] a sun is above the horizon: no night vision (a storm's gloom stays brown)
 * @returns {{ stops: number, tint: number[] }} stops darker than metered; a white-balance tint
 */
export function nightVision(ev100, sunsUp = false) {
  // the gloom under a storm by day is not night: the eye keeps its colours
  if (sunsUp) return { stops: 0, tint: [1, 1, 1] }
  const t = Math.min(1, Math.max(0, (8 - ev100) / 11))
  const s = t * t * (3 - 2 * t)
  const night = [0.55, 0.85, 1.45]
  return { stops: 2.2 * s, tint: night.map((c) => 1 + (c - 1) * s) }
}

/**
 * The camera's exposure from both meters: the incident one (the light falling on the scene,
 * which shows sand, rock and snow at their own brightness) unless the view is far brighter than
 * that light makes the ground (looking into a low sun's sky), when it stops down past it, by
 * what the view exceeds that by, so the binary sunset still silhouettes the dunes.
 * @param {number} incident EV100 from the illuminance on level ground
 * @param {number} reflected EV100 from the view's mean luminance (meterView)
 * @param {number} [allowance] stops the view may read over the incident meter before it counts (a pale desert's own excess)
 */
export function cameraEV(incident, reflected, allowance = 1.5) {
  return incident + Math.max(0, reflected - incident - allowance)
}
