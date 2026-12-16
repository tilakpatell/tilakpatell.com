// How a star's light behaves in real life, as numbers the site's light is held
// to (src/components/universe/starCases.js reads it against the site's own
// light). Pure, no three. Each function says where its law or its numbers
// are from; colours are linear Rec. 709, as three's working space is.
//
// cmf(nm) → [x̄, ȳ, z̄]: the CIE 1931 2° observer, Wyman, Sloan and Shirley's multi-lobe fit (JCGT 2013,
//   within about 1 % of the tabled functions)
// planck(nm, kelvin) → a black body's spectral radiance there (any unit: only ratios are used)
// blackbodyXYZ(kelvin) → its colour, XYZ, Y = 1
// chromaticity(xyz) → [x, y]; uv(xyz) → [u′, v′] (CIE 1976 UCS); duv(a, b) → the distance between two
//   colours on the u′v′ plane, the measure a lamp's colour is held to (ANSI C78.377: a seven-step
//   MacAdam ellipse is about 0.006)
// xyzOfLinear(rgb) / linearOfXyz(xyz) → Rec. 709 (D65) to and from XYZ
// adapt(xyz, fromWhite, toWhite) → von Kries in the Bradford cone space (ICC v4, Annex E)
// starColour(kelvin, { white }) → the colour a camera white-balanced to a black body at `white` (the Sun:
//   5,772 K, IAU 2015 B3) records for a star of `kelvin`, linear Rec. 709 at a luminance of 1. The Sun is
//   white, an M dwarf the orange of a tungsten lamp under daylight film, an O star pale blue
// CLASS_KELVIN: each class's representative effective temperature on the main sequence (Pecaut and
//   Mamajek 2013, near the middle of each class; the Sun's for G)
// irradiance(d, d0) → the light at `d` as a share of that at `d0`: (d0 / d)², the inverse-square law
// stops(a, b) → log2(a / b)
// discRadiusAtEqualLight(kelvin) → the angular radius, in radians, of a star whose light on a face equals
//   the Sun's at 1 AU: a disc's irradiance is its radiance (∝ T⁴, Stefan–Boltzmann) times π sin²θ, so
//   sin θ = sin θ☉ (T☉ / T)². Under a cool star a shadow's soft edge is wider for the same light
// lambert(cosI) → a matte face's share of the light square to the star: max(0, cos i)
// lommelSeeliger(cosI, cosE) → the regolith's (the Moon's, an airless rock's) law, μ₀ / (μ₀ + μ), normalised
//   to 1/2 square-on seen square-on: why a full Moon is as bright at its limb as its middle (Hapke 1981)
// SHADE: what lights a face in a star's shadow, as a share of the star's light at 1 AU (measured)
// EARTHSHINE: the Earth's light on the Moon's night side at full Earth, a share of sunlight (measured)

import { SPACE } from './physics.js';

const lobe = (x, mu, s1, s2) => {
  const t = (x - mu) / (x < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
};
export const cmf = (nm) => [
  1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
  0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
  1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
];

// (c2 = hc / k, in nm·K)
const C2 = 1.438777e7;
export const planck = (nm, kelvin) => 1 / (nm ** 5 * Math.expm1(C2 / (nm * kelvin)));

export function blackbodyXYZ(kelvin) {
  const out = [0, 0, 0];
  for (let nm = 360; nm <= 830; nm += 1) {
    const p = planck(nm, kelvin);
    const [x, y, z] = cmf(nm);
    out[0] += p * x;
    out[1] += p * y;
    out[2] += p * z;
  }
  return out.map((v) => v / out[1]);
}

export const chromaticity = ([x, y, z]) => [x / (x + y + z), y / (x + y + z)];
export const uv = ([x, y, z]) => {
  const d = x + 15 * y + 3 * z;
  return [(4 * x) / d, (9 * y) / d];
};
export const duv = (a, b) => {
  const [u1, v1] = uv(a);
  const [u2, v2] = uv(b);
  return Math.hypot(u1 - u2, v1 - v2);
};

const mul = (m, [a, b, c]) => [m[0] * a + m[1] * b + m[2] * c, m[3] * a + m[4] * b + m[5] * c, m[6] * a + m[7] * b + m[8] * c];
// (IEC 61966-2-1, D65)
const TO_XYZ = [0.4124, 0.3576, 0.1805, 0.2126, 0.7152, 0.0722, 0.0193, 0.1192, 0.9505];
const TO_RGB = [3.2406, -1.5372, -0.4986, -0.9689, 1.8758, 0.0415, 0.0557, -0.204, 1.057];
export const xyzOfLinear = (rgb) => mul(TO_XYZ, rgb);
export const linearOfXyz = (xyz) => mul(TO_RGB, xyz);
export const D65 = Object.freeze(xyzOfLinear([1, 1, 1]));

const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const BRADFORD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867];
export function adapt(xyz, fromWhite, toWhite) {
  const c = mul(BRADFORD, xyz);
  const s = mul(BRADFORD, fromWhite);
  const d = mul(BRADFORD, toWhite);
  return mul(BRADFORD_INV, c.map((v, i) => (v * d[i]) / s[i]));
}

export const SUN_KELVIN = 5772;
export const CLASS_KELVIN = Object.freeze({ O: 35000, B: 16000, A: 8500, F: 6600, G: SUN_KELVIN, K: 4500, M: 3200 });

const lumaOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function starColour(kelvin, { white = SUN_KELVIN } = {}) {
  const xyz = adapt(blackbodyXYZ(kelvin), blackbodyXYZ(white), D65);
  const rgb = linearOfXyz(xyz).map((v) => Math.max(0, v));
  const y = lumaOf(rgb);
  return rgb.map((v) => v / y);
}

export const irradiance = (d, d0) => (d0 / d) ** 2;
export const stops = (a, b) => Math.log2(a / b);

export const discRadiusAtEqualLight = (kelvin) => Math.asin(Math.min(1, Math.sin(SPACE.sunRadius) * (SUN_KELVIN / kelvin) ** 2));

export const lambert = (cosI) => Math.max(0, cosI);
export const lommelSeeliger = (cosI, cosE) => (cosI > 0 && cosE > 0 ? cosI / (cosI + cosE) : 0);

// a face turned from the Sun, at 1 AU, as a share of the sunlit face: by starlight alone, about 29 stops down
// (SPACE.starlightLux over the solar lux); low over the Earth's day side its light, about a third of the Sun's
// at most (Bond albedo 0.30, the disc filling half the sky); in lunar orbit over the Moon's day side, a tenth
export const SHADE = Object.freeze({
  deep: SPACE.starlightLux / SPACE.solarLux,
  lowEarthOrbit: SPACE.albedo.earth,
  lowLunarOrbit: SPACE.albedo.moon,
});
// earthshine on the new Moon: about 10 lux against 133,000 (Montañés-Rodríguez et al. 2005 put the full Earth's
// light at the Moon near 0.1 to 0.2 W/m², 10 to 20 lux): the night side reads about 13 stops under the day side
export const EARTHSHINE = 10 / SPACE.solarLux;

// keyAlpha(roughness, starRadius, distance) → the GGX α (three's: roughness²) a star drawn as a point light must be
// shaded with for its glint to be the disc's (physics.js's discAlpha): √(α² + (sin θ / 2)²), sin θ = r / d. At home
// the Sun's disc changes a polished glint by about 1 %; four of its radii out (θ 14.5°) it caps the peak about 31
// times lower, under what a half-float frame holds. keyRoughness(…) → the same as a roughness, √α′, for a shader
// that takes roughness. Inside the star (d ≤ r) the disc fills half the sky: sin θ is 1.
export function keyAlpha(roughness, starRadius, distance) {
  const a = roughness * roughness;
  const s = distance > starRadius ? starRadius / distance : 1;
  return Math.hypot(a, s / 2);
}
export const keyRoughness = (roughness, starRadius, distance) => Math.sqrt(keyAlpha(roughness, starRadius, distance));
