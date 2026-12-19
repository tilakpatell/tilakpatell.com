// Exact gal_90 velvet-black Milky Way contrast & saturation grade (pure TSL + CPU twin),
// keeping the real astrophotographic public/astra/galactic16.webp & milky-way-8k.webp
// dust lanes with zero synthetic nebula fog and zero 8-bit shadow banding.
// Matches agy-space-ilm-v002 webgpu_space_look_manifest/1.0 step 4.

import { dot, float, max, mix, pow, smoothstep, vec3 } from 'three/tsl';

export const MILKY_WAY_VELVET_PARAMS = Object.freeze({
  pedestalSrgb: 0.012,
  toeLo: 0.0062,
  toeHi: 0.036,
  floorMult: 0.008,
  contrastGammaExtra: 0.24,
  gainMult: 1.18,
  saturationMult: 1.16,
  exposures: Object.freeze({
    heroSky: 0.92,
    orbitalPlanet: 0.88,
    cassiniRingedGiant: 0.72,
    asteroidBelt: 0.92,
    chromeEnv: 0.95,
    insideRingMist: 0.78,
  }),
});

/** Pure-TSL velvet-black toe & contrast grade for a linear RGB Milky Way sample. */
export function velvetMilkyWayGradeNode(linearRgb, exposure = 0.88) {
  const p = MILKY_WAY_VELVET_PARAMS;
  const expNode = exposure?.isNode ? exposure : float(exposure);
  const col = max(linearRgb.mul(expNode), vec3(0.0));
  const lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  const toe = smoothstep(float(p.toeLo), float(p.toeHi), lum);
  const lumC = lum.mul(mix(float(p.floorMult), float(1.0), toe));
  const gain = pow(lumC.add(1e-6), p.contrastGammaExtra).div(lum.add(1e-6)).mul(lumC).mul(p.gainMult);
  const graded = max(col.mul(gain), vec3(0.0));
  const lf = dot(graded, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(lf), graded, p.saturationMult), vec3(0.0));
}

/** CPU twin of velvetMilkyWayGradeNode for deterministic unit testing. */
export function velvetMilkyWayGradeCpu([r, g, b], exposure = 0.88) {
  const p = MILKY_WAY_VELVET_PARAMS;
  const cr = Math.max(0, r * exposure);
  const cg = Math.max(0, g * exposure);
  const cb = Math.max(0, b * exposure);
  const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
  const t = Math.min(1, Math.max(0, (lum - p.toeLo) / (p.toeHi - p.toeLo)));
  const toe = t * t * (3 - 2 * t);
  const lumC = lum * (p.floorMult + (1 - p.floorMult) * toe);
  const gain = ((lumC + 1e-6) ** p.contrastGammaExtra / (lum + 1e-6)) * lumC * p.gainMult;
  const gr = Math.max(0, cr * gain);
  const gg = Math.max(0, cg * gain);
  const gb = Math.max(0, cb * gain);
  const lf = 0.2126 * gr + 0.7152 * gg + 0.0722 * gb;
  return [
    Math.max(0, lf + (gr - lf) * p.saturationMult),
    Math.max(0, lf + (gg - lf) * p.saturationMult),
    Math.max(0, lf + (gb - lf) * p.saturationMult),
  ];
}
