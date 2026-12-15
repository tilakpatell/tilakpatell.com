// How bare rock in a vacuum takes light: the numbers and the sums, with no drawing in them (rock.js writes the same
// sums into its shader; rockNodes.js hands them on).
//
// AIRLESS: { limb, b0, h, specular }
// airless(μ0, μ, α) → the light sent to the eye over what Lambert's surface sends
// surge(α) → the opposition surge, 1 + B0 at α = 0, falling to 1

// (docs/superpowers/specs/2026-12-14-asteroids-design.md) A dark, rough,
// airless surface is not Lambert's: lit from behind the eye its disc is evenly bright to the edge, with no limb
// darkening, and it brightens in the last few degrees as each grain hides its own shadow. The surface law is the
// Lunar-Lambert one (McEwen 1991): a share L of Lommel and Seeliger's term, 2 μ0 / (μ0 + μ), and the rest Lambert's
// μ0, with L = exp(−α / limb) falling as the phase angle α opens; over it the opposition surge of Hapke's model,
// 1 + B0 / (1 + tan(α / 2) / h), with the mean S-type's numbers (Li et al. 2015, Asteroids IV, table 6).
// `specular`: regolith has no sheen; three's 4 % for a dielectric is as much light as a dark rock's whole albedo.
// `norm`: the phase angle, in degrees, at which the surge is 1: a rock's colour is the colour it shows lit from
// about there, as most are seen, brighter toward opposition and dimmer side on.
export const AIRLESS = Object.freeze({ limb: 60, b0: 1.6, h: 0.08, specular: 0.004, norm: 20 });

// airless(μ0, μ, α) → the light sent to the eye over what Lambert's surface sends (μ0 and μ the cosines of the sun's
// and the eye's angles to the face, α the angle between them, radians); what the shader multiplies its diffuse by
export function airless(mu0, mu, alpha, A = AIRLESS) {
  const L = Math.exp(-(alpha * 180) / Math.PI / A.limb);
  const surface = (2 * L) / Math.max(mu0 + mu, 1e-4) + (1 - L);
  return surface * surge(alpha, A);
}
const rawSurge = (alpha, A) => 1 + A.b0 / (1 + Math.tan(Math.min(alpha, Math.PI - 1e-4) / 2) / A.h);
export const surge = (alpha, A = AIRLESS) => rawSurge(alpha, A) / rawSurge((A.norm * Math.PI) / 180, A);
