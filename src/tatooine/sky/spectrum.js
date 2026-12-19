// Colour from first principles: Planck's law for each sun, the CIE 1931
// observer (the multi-lobe fit of Wyman, Sloan and Shirley, 2013) and the
// sRGB primaries. A sun's colour at the ground is its spectrum times the
// air's transmittance, integrated: no hand-picked tints. Pure; no three.js.

function lobe(x, mu, s1, s2) {
  const t = (x - mu) / (x < mu ? s1 : s2)
  return Math.exp(-0.5 * t * t)
}

/** The CIE 1931 2° colour matching functions at a wavelength in nm. */
export function cie(nm) {
  return [
    1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
    0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
    1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
  ]
}

/** Planck's spectral radiance, up to a constant, at a wavelength in nm. */
export function planck(nm, temperatureK) {
  const m = nm * 1e-9
  return 1 / (m ** 5 * (Math.exp(1.4388e-2 / (m * temperatureK)) - 1))
}

/** Linear sRGB (D65) from CIE XYZ. */
export function xyzToLinearSrgb([x, y, z]) {
  return [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ]
}

/** Relative luminance of a linear sRGB colour. */
export const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

export const WAVELENGTHS = Object.freeze(Array.from({ length: 81 }, (_, i) => 380 + i * 5))

/**
 * Integrates a spectrum against the observer.
 * @param {(nm: number) => number} spectrum
 * @returns {{ xyz: number[], rgb: number[] }} unnormalised
 */
export function integrate(spectrum) {
  const xyz = [0, 0, 0]
  for (const nm of WAVELENGTHS) {
    const s = spectrum(nm)
    const c = cie(nm)
    xyz[0] += s * c[0]
    xyz[1] += s * c[1]
    xyz[2] += s * c[2]
  }
  return { xyz, rgb: xyzToLinearSrgb(xyz) }
}

/** A colour scaled to unit luminance, with negative lobes clipped. */
export function unitLuminance(rgb) {
  const c = rgb.map((v) => Math.max(0, v))
  const y = luminance(c) || 1
  return c.map((v) => v / y)
}

/** A blackbody's colour in linear sRGB at unit luminance. */
export function blackbodyColor(temperatureK) {
  return unitLuminance(integrate((nm) => planck(nm, temperatureK)).rgb)
}

/**
 * A sun's light after the air: colour at unit luminance, and the fraction of
 * its illuminance (photometric, luminance-weighted) that gets through.
 * @param {number} temperatureK
 * @param {(nm: number) => number} transmittance the air's transmittance by wavelength
 */
export function filteredSun(temperatureK, transmittance) {
  const free = integrate((nm) => planck(nm, temperatureK))
  const through = integrate((nm) => planck(nm, temperatureK) * transmittance(nm))
  return {
    color: unitLuminance(through.rgb),
    fraction: through.xyz[1] / free.xyz[1],
  }
}
