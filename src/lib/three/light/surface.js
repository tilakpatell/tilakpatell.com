// The surface terms of lighting engine v2 (docs/decisions/2026-12-18-agx-punchy-on-the-classic-lens.md), from
// the published papers alone, each where three's own lighting leaves it out. Three r186 already has Lagarde's
// specular occlusion (computeSpecularOcclusion, on the material's occlusion map) and its multiple-scattering
// energy compensation, so neither is here a second time.
//
// - Specular anti-aliasing (Kaplanyan & Hill 2016, as Tokuyoshi & Kaplanyan's practical form puts it): the
//   shading normal's spread across the pixel (its screen derivatives) widens the GGX lobe, so a normal-mapped
//   greeble or a far ridge stops sparkling. Three widens it by the geometry's normal alone; this reads the
//   normal map's too and keeps the wider of the two, so nothing is widened twice.
// - Micro-shadowing (Chan 2018): the material's occlusion as a cone of open sky, so the sun's direct light falls
//   off in a crevice smaller than a shadow-map texel, where three's occlusion darkens only the ambient.
// - Multi-bounce occlusion (Jimenez et al. 2016): light that bounces inside the crevice before it leaves, by the
//   albedo, so sandstone and gold go deeper and warmer in their cracks instead of grey.
// - Horizon occlusion (Lagarde & de Rousiers 2014): a normal-mapped reflection that points under the surface's
//   own horizon (the geometry's normal) fades, so the environment stops leaking through a bump's back.
//
//   specularAA(roughness, variance) → the perceptual roughness widened by the normal's spread
//   normalVariance(dndx, dndy) → that spread: a quarter of the derivatives' squared lengths, under SPEC_AA.max
//   microShadow(ao, nDotL) → the share of direct light the occlusion's cone lets through
//   multiBounce(ao, albedo) → [r, g, b], the occlusion with the bounce back in
//   bounceGain(ao, albedo) → [r, g, b], multiBounce over the occlusion itself (never under 1): what a light
//     three has already darkened by `ao` is multiplied by, so the bounce goes on with no division
//   horizonFade(rDotNg, k) → the reflection kept, by how far under the horizon it points
//   SURFACE_GLSL → the same as GLSL, for lib/three/house.js's patch: lkSpecularAA, lkMicroShadow,
//     lkBounceGain, lkHorizon
//   SURFACE → the papers' numbers

export const SURFACE = Object.freeze({
  specAA: Object.freeze({ sigma2: 0.25, max: 0.18 }),
  horizon: 1.3,
  bounce: Object.freeze({ a: [2.0404, -0.3324], b: [-4.7951, 0.6417], c: [2.7552, 0.6903] }),
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

export const normalVariance = (dndx, dndy) => Math.min(SURFACE.specAA.sigma2 * (dot(dndx, dndx) + dot(dndy, dndy)), SURFACE.specAA.max);

// three's roughness is perceptual (GGX's alpha is its square): alpha² + variance, back to perceptual, and never
// less than it was
export function specularAA(roughness, variance) {
  const a2 = roughness ** 4;
  return Math.max(roughness, Math.sqrt(Math.sqrt(clamp(a2 + Math.max(0, variance), 0, 1))));
}

export function microShadow(ao, nDotL) {
  const aperture = 2 * ao * ao;
  return clamp(Math.abs(nDotL) + aperture - 1, 0, 1);
}

export function multiBounce(ao, albedo) {
  const { a, b, c } = SURFACE.bounce;
  return albedo.map((x) => {
    const A = a[0] * x + a[1];
    const B = b[0] * x + b[1];
    const C = c[0] * x + c[1];
    return Math.max(ao, ((ao * A + B) * ao + C) * ao);
  });
}

export function bounceGain(ao, albedo) {
  const { a, b, c } = SURFACE.bounce;
  return albedo.map((x) => Math.max(1, (ao * (a[0] * x + a[1]) + (b[0] * x + b[1])) * ao + (c[0] * x + c[1])));
}

export function horizonFade(rDotNg, k = SURFACE.horizon) {
  const h = clamp(1 + k * rDotNg, 0, 1);
  return h * h;
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
const { a, b, c } = SURFACE.bounce;

export const SURFACE_GLSL = /* glsl */ `
float lkSpecularAA(float roughness, vec3 n) {
  vec3 dndx = dFdx(n);
  vec3 dndy = dFdy(n);
  float variance = min(${f(SURFACE.specAA.sigma2)} * (dot(dndx, dndx) + dot(dndy, dndy)), ${f(SURFACE.specAA.max)});
  float a2 = roughness * roughness * roughness * roughness;
  return max(roughness, sqrt(sqrt(clamp(a2 + variance, 0.0, 1.0))));
}
float lkMicroShadow(float ao, float nDotL) {
  return clamp(abs(nDotL) + 2.0 * ao * ao - 1.0, 0.0, 1.0);
}
vec3 lkBounceGain(float ao, vec3 albedo) {
  vec3 a = ${f(a[0])} * albedo + (${f(a[1])});
  vec3 b = ${f(b[0])} * albedo + (${f(b[1])});
  vec3 c = ${f(c[0])} * albedo + (${f(c[1])});
  return max(vec3(1.0), (ao * a + b) * ao + c);
}
float lkHorizon(vec3 r, vec3 ng) {
  float h = clamp(1.0 + ${f(SURFACE.horizon)} * dot(r, ng), 0.0, 1.0);
  return h * h;
}
`;
