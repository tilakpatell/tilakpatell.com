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
