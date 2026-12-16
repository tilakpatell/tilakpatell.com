// The air on the GPU: ./sky.js's march, line for line, in GLSL 3.00 es, for
// the new planet engine's passes and materials. The two static tables
// (transmittance and Ψ) are ./sky.js's own, uploaded as they are
// (./atmosphere.js), so the GPU and the CPU twin read the same numbers;
// held together in Chromium by ./gpu-check.mjs.
//
//   ATMOSPHERE_GLSL: the uniforms and
//     float atmPhaseR(float nu), atmPhaseM(float nu)
//     vec3 atmTransmittance(float r, float mu)       the table
//     vec3 atmSunTransmittance(float r, float muS)   with the world's shadow across the sun's disc
//     vec3 atmMulti(float r, float muS)              Ψ
//     vec3 atmMarch(vec3 up, float alt, vec3 dir, vec3 sun, float maxKm, int steps, out vec3 through)
//       what the air adds along `dir` to `maxKm` (or the ground, or the top), and what it lets through;
//       the eye as its direction from the world's centre and its height in km (camera-relative: exact near the ground);
//     atmMarchTo(…, bool stopAtGround, …): the same, on through the ground when false (the aerial volume's)
//     vec2 atmSkyViewUV(float r, float viewZenithCos, float lightViewCos, bool ground)
//     void atmSkyViewDir(vec2 uv, float r, out float viewZenithCos, out float lightViewCos)
//       Hillaire's sky-view mapping: finer near the horizon, azimuth from the sun 0 … π
//   SKY_VIEW_FRAG: the sky-view pass (a fragment a direction, in the sun's frame)
//   AERIAL_FRAG: the aerial-perspective pass, AERIAL.slices tiles of AERIAL.size² along x, glow in
//     the first target and what is let through in the second, slice i at AERIAL.km(i) of the far reach

export const AERIAL = Object.freeze({ size: 32, slices: 32, km: (i, slices, reach) => reach * ((i + 1) / slices) ** 2 });

export const ATMOSPHERE_GLSL = /* glsl */ `
uniform sampler2D uAtmTransmittance, uAtmMulti;
uniform vec4 uAtmRadii;            // bottom, top, Rayleigh and Mie scale heights, km
uniform vec3 uAtmRayleigh, uAtmMie, uAtmMieAbsorb, uAtmOzone;
uniform vec3 uAtmPhase;            // g, 1 for Henyey-Greenstein (0 Cornette-Shanks), ground albedo
const float ATM_PI = 3.14159265358979;
const float ATM_SUN_RADIUS = .004675;

float atmPhaseR(float nu) { return 3. / (16. * ATM_PI) * (1. + nu * nu); }
float atmPhaseM(float nu) {
  float g = uAtmPhase.x, q = 1. + g * g - 2. * g * nu;
  return uAtmPhase.y > .5 ? (1. - g * g) / (4. * ATM_PI * q * sqrt(q))
    : 3. / (8. * ATM_PI) * (1. - g * g) * (1. + nu * nu) / ((2. + g * g) * q * sqrt(q));
}
void atmMedium(float h, out vec3 rayleigh, out vec3 mie, out vec3 extinction) {
  h = max(0., h);
  rayleigh = uAtmRayleigh * exp(-h / uAtmRadii.z);
  float m = exp(-h / uAtmRadii.w);
  mie = uAtmMie * m;
  extinction = rayleigh + mie + uAtmMieAbsorb * m + uAtmOzone * max(0., 1. - abs(h - 25.) / 15.);
}
// (in float32, r² − R² near the ground loses its digits: each is written as (R − r)(R + r) + (r mu)²)
float atmDisc(float r, float mu, float R) { return (R - r) * (R + r) + r * mu * r * mu; }
float atmToTop(float r, float mu) { return max(0., -r * mu + sqrt(max(0., atmDisc(r, mu, uAtmRadii.y)))); }
float atmToBottom(float r, float mu) { return max(0., -r * mu - sqrt(max(0., atmDisc(r, mu, uAtmRadii.x)))); }
bool atmHitsGround(float r, float mu) { return mu < 0. && atmDisc(r, mu, uAtmRadii.x) >= 0.; }
vec3 atmTransmittance(float r, float mu) {
  float b = uAtmRadii.x, t = uAtmRadii.y;
  r = clamp(r, b, t);
  float H = sqrt((t - b) * (t + b)), rho = sqrt(max(0., (r - b) * (r + b)));
  float d = atmToTop(r, mu), dMin = t - r, dMax = rho + H;
  return texture(uAtmTransmittance, vec2((d - dMin) / (dMax - dMin), rho / H)).rgb;
}
vec3 atmSunTransmittance(float r, float muS) {
  r = max(r, uAtmRadii.x);
  float sinH = uAtmRadii.x / r, cosH = -sqrt(max(0., (r - uAtmRadii.x) * (r + uAtmRadii.x))) / r;
  float seen = smoothstep(-sinH * ATM_SUN_RADIUS, sinH * ATM_SUN_RADIUS, muS - cosH);
  return seen <= 0. ? vec3(0.) : atmTransmittance(r, muS) * seen;
}
vec3 atmMulti(float r, float muS) {
  return texture(uAtmMulti, vec2(clamp(muS * .5 + .5, 0., 1.), clamp((r - uAtmRadii.x) / (uAtmRadii.y - uAtmRadii.x), 0., 1.))).rgb;
}
// The eye is its direction from the world's centre and its height over the ground, in km: at a world's
// radius a float holds a position to about half a metre, a height to well under a millimetre.
vec3 atmMarchTo(vec3 up, float alt, vec3 dir, vec3 sun, float maxKm, int steps, bool stopAtGround, out vec3 through) {
  vec3 glow = vec3(0.);
  through = vec3(1.);
  float b = uAtmRadii.x, top = uAtmRadii.y - b;
  float r = b + alt, mu = dot(up, dir);
  if (alt > top) {
    float q = r * r * (mu * mu - 1.) + uAtmRadii.y * uAtmRadii.y;
    if (q <= 0. || mu > 0.) return glow;
    float t = -r * mu - sqrt(q);
    up = normalize(up * r + dir * t);
    maxKm -= t;
    alt = top;
    r = uAtmRadii.y;
    mu = dot(up, dir);
  }
  if (maxKm <= 0.) return glow;
  float disc = -alt * (2. * b + alt) + r * mu * r * mu;
  bool ground = stopAtGround && mu < 0. && disc >= 0.;
  // the near root as c / far root (the roots' product is c = r² − b²): no two near-equal numbers taken apart
  float D = min(maxKm, ground ? alt * (2. * b + alt) / max(1e-9, -r * mu + sqrt(max(0., disc))) : atmToTop(r, mu));
  float nu = dot(dir, sun), pr = atmPhaseR(nu), pm = atmPhaseM(nu), us = dot(up, sun);
  float n = float(steps);
  for (int i = 0; i < 256; i++) {
    if (i >= steps) break;
    float s0 = float(i) / n, s1 = float(i + 1) / n;
    float t0 = s0 * s0 * D, t1 = s1 * s1 * D, dt = t1 - t0, t = t0 + .5 * dt;
    // rq² − b² without the loss: alt (2b + alt) + 2 r mu t + t²
    float lift = alt * (2. * b + alt) + 2. * r * mu * t + t * t;
    float rq = sqrt(b * b + lift), h = lift / (rq + b);
    float muS = (r * us + t * nu) / rq;
    vec3 ray, mie, ext;
    atmMedium(h, ray, mie, ext);
    vec3 S = (ray * pr + mie * pm) * atmSunTransmittance(rq, muS) + (ray + mie) * atmMulti(rq, muS);
    vec3 keep = exp(-ext * dt);
    vec3 share = mix(vec3(dt), (1. - keep) / max(ext, vec3(1e-12)), step(vec3(1e-12), ext));
    glow += through * S * share;
    through *= keep;
  }
  return glow;
}
vec3 atmMarch(vec3 up, float alt, vec3 dir, vec3 sun, float maxKm, int steps, out vec3 through) {
  return atmMarchTo(up, alt, dir, sun, maxKm, steps, true, through);
}
float atmHorizonBeta(float r) { return acos(clamp(sqrt(max(0., (r - uAtmRadii.x) * (r + uAtmRadii.x))) / r, -1., 1.)); }
vec2 atmSkyViewUV(float r, float viewZenithCos, float lightViewCos, bool ground) {
  float beta = atmHorizonBeta(r), zh = ATM_PI - beta, v;
  if (!ground) { float c = 1. - acos(clamp(viewZenithCos, -1., 1.)) / zh; v = (1. - sqrt(max(0., c))) * .5; }
  else { float c = (acos(clamp(viewZenithCos, -1., 1.)) - zh) / beta; v = sqrt(max(0., c)) * .5 + .5; }
  return vec2(sqrt(clamp(-lightViewCos * .5 + .5, 0., 1.)), v);
}
void atmSkyViewDir(vec2 uv, float r, out float viewZenithCos, out float lightViewCos) {
  float beta = atmHorizonBeta(r), zh = ATM_PI - beta, a;
  if (uv.y < .5) { float c = 1. - 2. * uv.y; c = 1. - c * c; a = zh * c; }
  else { float c = 2. * uv.y - 1.; a = zh + beta * c * c; }
  viewZenithCos = cos(a);
  float c = uv.x * uv.x;
  lightViewCos = -(c * 2. - 1.);
}
`;

// a fragment a direction, in the frame where up is +y and the sun lies in the x–y plane
export const SKY_VIEW_FRAG = /* glsl */ `
precision highp float;
${ATMOSPHERE_GLSL}
uniform float uAtmEyeR, uAtmSunMu;
uniform vec2 uAtmSize;
uniform int uAtmSteps;
out vec4 fragColor;
void main() {
  // texel centres span 0 … 1 exactly, so the horizon's row is drawn where it is read
  vec2 uv = (gl_FragCoord.xy - .5) / (uAtmSize - 1.);
  float vz, lv;
  atmSkyViewDir(uv, uAtmEyeR, vz, lv);
  float s = sqrt(max(0., 1. - vz * vz)), ls = sqrt(max(0., 1. - lv * lv));
  vec3 dir = vec3(s * lv, vz, s * ls);
  vec3 sun = vec3(sqrt(max(0., 1. - uAtmSunMu * uAtmSunMu)), uAtmSunMu, 0.);
  vec3 through;
  fragColor = vec4(atmMarch(vec3(0., 1., 0.), uAtmEyeR - uAtmRadii.x, dir, sun, 1e9, uAtmSteps, through), 1.);
}
`;

// slice i of the volume at AERIAL.km(i); a fragment's ray from the camera's corners
export const AERIAL_FRAG = /* glsl */ `
precision highp float;
${ATMOSPHERE_GLSL}
uniform vec3 uAtmUp, uAtmSun;
uniform float uAtmAlt;
uniform vec3 uAtmCorner[4];         // the frame's corner rays: bottom-left, bottom-right, top-left, top-right
uniform float uAtmReach;
uniform int uAtmSlices, uAtmTile, uAtmAerialSteps;
layout(location = 0) out vec4 glowOut;
layout(location = 1) out vec4 throughOut;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int slice = px.x / uAtmTile;
  vec2 uv = (vec2(px.x - slice * uAtmTile, px.y) + .5) / float(uAtmTile);
  vec3 dir = normalize(mix(mix(uAtmCorner[0], uAtmCorner[1], uv.x), mix(uAtmCorner[2], uAtmCorner[3], uv.x), uv.y));
  float f = float(slice + 1) / float(uAtmSlices), km = uAtmReach * f * f;
  vec3 through;
  // every slice the same steps, and through the ground: where a pixel stops is its own depth's to say (a
  // froxel's ray stopped at its own ground leaves a plateau, then a step, between rows: rings on the ground)
  vec3 glow = atmMarchTo(uAtmUp, uAtmAlt, dir, uAtmSun, km, uAtmAerialSteps, false, through);
  glowOut = vec4(glow, 1.);
  throughOut = vec4(through, 1.);
}
`;
