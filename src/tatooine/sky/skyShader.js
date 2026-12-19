// The sky drawn on the GPU from the same model as air.js: a sky-view table
// (azimuth by elevation, elevation packed toward the horizon) rendered from
// single scattering of both suns plus the secondary source, then a dome that
// reads it and draws each sun's disc with its limb darkened. GLSL for three's
// WebGLRenderer, which the Tatooine scene uses. Values in the table are
// radiance in units of LUT_UNIT cd/m², so a half float never clips.
import { ATMOSPHERE_TOP, DUST_SCALE_HEIGHT, OZONE_HALF_WIDTH, OZONE_PEAK, PLANET_RADIUS, RAYLEIGH_SCALE_HEIGHT } from './air.js'
import { AERIAL_GLSL } from '../air/aerialShader.js'

/** One table texel holds radiance / LUT_UNIT. */
export const LUT_UNIT = 1e4

/** What lights the air: Tatoo I and II, then Ghomrassen, Guermessa and Chenini. */
export const SOURCES = 5

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x))

export const AIR_GLSL = /* glsl */ `
#define PLANET_R ${f(PLANET_RADIUS)}
#define TOP_R ${f(ATMOSPHERE_TOP)}
#define H_R ${f(RAYLEIGH_SCALE_HEIGHT)}
#define H_M ${f(DUST_SCALE_HEIGHT)}
#define PI 3.141592653589793
#define OZ_PEAK ${f(OZONE_PEAK)}
#define OZ_HALF ${f(OZONE_HALF_WIDTH)}
uniform vec3 uRayleigh;
uniform vec3 uOzone;
uniform vec3 uDustScatter;
uniform vec3 uDustAbsorb;
uniform float uG;
uniform vec3 uSunDir[${SOURCES}];
uniform vec3 uSunRGB[${SOURCES}];
uniform vec3 uSecond;
uniform float uSecondDust;  // air.js's secondDust

float toTop(float r, float mu) {
  float d = r * r * (mu * mu - 1.0) + TOP_R * TOP_R;
  return -r * mu + sqrt(max(d, 0.0));
}
bool hitsGround(float r, float mu) {
  return mu < 0.0 && r * r * (mu * mu - 1.0) + PLANET_R * PLANET_R >= 0.0;
}
vec3 densities(float h) {
  h = max(h, 0.0);
  return vec3(exp(-h / H_R), exp(-h / H_M), max(0.0, 1.0 - abs(h - OZ_PEAK) / OZ_HALF));
}
// as air.js's ozoneColumn
float ozoneColumn(float height, float mu) {
  float r = PLANET_R + max(height, 0.0);
  float rs = PLANET_R + OZ_PEAK;
  float sin2 = (r / rs) * (r / rs) * (1.0 - mu * mu);
  float full = OZ_HALF / max(sqrt(max(0.0, 1.0 - sin2)), 0.035);
  if (height <= OZ_PEAK - OZ_HALF) return full;
  if (height >= OZ_PEAK + OZ_HALF) return 0.0;
  float a = (height - (OZ_PEAK - OZ_HALF)) / OZ_HALF;
  float b = (OZ_PEAK + OZ_HALF - height) / OZ_HALF;
  return full * (height < OZ_PEAK ? 1.0 - 0.5 * a * a : 0.5 * b * b);
}
// the Chapman function in its large-X form, as air.js's chapmanColumn
float erfcx(float y) { return 2.0 / (sqrt(PI) * (y + sqrt(y * y + 4.0 / PI))); }
float chapman(float X, float mu) { return sqrt(PI * X * 0.5) * erfcx(sqrt(X * 0.5) * mu); }
float chapmanColumn(float height, float mu, float H) {
  float X = (PLANET_R + max(height, 0.0)) / H;
  float h = max(height, 0.0) / H;
  if (mu >= 0.0) return H * exp(-h) * chapman(X, mu);
  float s = sqrt(1.0 - mu * mu);
  float ht = X * s - PLANET_R / H;
  return H * (2.0 * exp(-max(ht, 0.0)) * chapman(X * s, 0.0) - exp(-h) * chapman(X, -mu));
}
vec3 opticalDepths(float h, float mu) {
  if (hitsGround(PLANET_R + h, mu)) return vec3(1e12);
  return vec3(chapmanColumn(h, mu, H_R), chapmanColumn(h, mu, H_M), ozoneColumn(h, mu));
}
float rayleighPhase(float mu) { return 3.0 / (16.0 * PI) * (1.0 + mu * mu); }
float miePhase(float mu, float g) {
  float g2 = g * g;
  return 3.0 * (1.0 - g2) * (1.0 + mu * mu) / (8.0 * PI * (2.0 + g2) * pow(1.0 + g2 - 2.0 * g * mu, 1.5));
}
vec3 extinction(vec3 depth) {
  return exp(-(uRayleigh * depth.x + (uDustScatter + uDustAbsorb) * depth.y + uOzone * depth.z));
}
// radiance toward view from a height, by both suns and the secondary source;
// the path's transmittance at 550 nm comes back in pathT
vec3 skyRadiance(vec3 view, float h0, int steps, out float pathT) {
  float r0 = PLANET_R + h0;
  float mu = view.y;
  float len;
  if (hitsGround(r0, mu)) {
    float disc = r0 * r0 * (mu * mu - 1.0) + PLANET_R * PLANET_R;
    len = -r0 * mu - sqrt(disc);
  } else {
    len = toTop(r0, mu);
  }
  vec3 sum = vec3(0.0);
  vec3 depth = vec3(0.0);
  float n = float(steps);
  // steps grow with distance (t = len·(i/n)²), as in air.js
  for (int i = 0; i < 64; i++) {
    if (i >= steps) break;
    float a = len * pow(float(i) / n, 2.0);
    float b = len * pow(float(i + 1) / n, 2.0);
    float ds = b - a;
    float t = 0.5 * (a + b);
    vec3 p = vec3(0.0, r0, 0.0) + view * t;
    float rp = length(p);
    vec3 d = densities(rp - PLANET_R);
    vec3 src = uSecond * (uRayleigh * d.x + uSecondDust * uDustScatter * d.y);
    vec3 up = p / rp;
    for (int s = 0; s < ${SOURCES}; s++) {
      if (uSunRGB[s].g <= 0.0) continue;
      vec3 toSun = opticalDepths(rp - PLANET_R, dot(up, uSunDir[s]));
      if (toSun.x > 1e11) continue;
      float c = dot(view, uSunDir[s]);
      src += uSunRGB[s] * extinction(toSun) * (uRayleigh * d.x * rayleighPhase(c) + uDustScatter * d.y * miePhase(c, uG));
    }
    // each step integrated exactly for its own extinction, as in air.js
    vec3 sigma = uRayleigh * d.x + (uDustScatter + uDustAbsorb) * d.y + uOzone * d.z;
    vec3 within = (1.0 - exp(-sigma * ds)) / max(sigma, vec3(1e-12));
    sum += extinction(depth) * src * within;
    depth += d * ds;
  }
  pathT = extinction(depth).g;
  return sum;
}
`

/** Elevation packed toward the horizon: v in [0, 1] to elevation in radians, and back. */
export const LUT_MAP_GLSL = /* glsl */ `
float lutElevation(float v) {
  float s = 2.0 * v - 1.0;
  return sign(s) * s * s * (PI * 0.5);
}
vec2 lutUv(vec3 dir) {
  float e = asin(clamp(dir.y, -1.0, 1.0));
  float az = atan(dir.x, -dir.z);
  float v = 0.5 + 0.5 * sign(e) * sqrt(abs(e) / (PI * 0.5));
  return vec2(fract(az / (2.0 * PI)), v);
}
`

export const LUT_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export const LUT_FRAGMENT = /* glsl */ `
precision highp float;
${AIR_GLSL}
${LUT_MAP_GLSL}
uniform int uSteps;
uniform float uHeight;
varying vec2 vUv;
void main() {
  float az = vUv.x * 2.0 * PI;
  float e = lutElevation(vUv.y);
  vec3 dir = vec3(cos(e) * sin(az), sin(e), -cos(e) * cos(az));
  float pathT;
  vec3 L = skyRadiance(dir, uHeight, uSteps, pathT);
  // alpha: how much of the ground at the end of a downward path shows through the air
  gl_FragColor = vec4(L / ${f(LUT_UNIT)}, pathT);
}
`

export const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
varying vec3 vTatWorld; // declared for the aerial chunk the fragment shares; unused here
void main() {
  vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(position, 1.0)).xyz, 1.0);
  // on the far plane: z = w, or 0 with a reversed depth buffer (the land lane's renderer)
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4(p.xy, 0.0, p.w);
  #else
    gl_Position = p.xyww;
  #endif
}
`

export const DOME_FRAGMENT = /* glsl */ `
precision highp float;
#define PI 3.141592653589793
${LUT_MAP_GLSL}
uniform sampler2D uLut;
uniform float uExposure;      // multiplies cd/m² into the scene's pre-exposed units
uniform vec3 uSunDir[${SOURCES}];
uniform vec3 uSunDisc[2];     // each sun disc's mean radiance at the ground, cd/m²
uniform float uSunRadius[${SOURCES}];  // angular radii, radians
uniform vec3 uMoonLit[3];     // a moon's radiance where the suns light it square on, through the air
uniform vec3 uGround;         // the far sand's radiance, cd/m², seen below the horizon through the air
uniform float uDiscs;         // 0 for the environment bake (the suns are lights there)
uniform float uAerialGround;  // 1: the far ground through the same air as the land's materials
uniform float uCamAbove;      // the camera's height above the ground under it, metres
varying vec3 vDir;
${AERIAL_GLSL}
void main() {
  vec3 dir = normalize(vDir);
  vec4 sky = texture2D(uLut, lutUv(dir));
  vec3 L = sky.rgb * ${f(LUT_UNIT)};
  if (dir.y < 0.0) {
    if (uAerialGround > 0.5) {
      // below the horizon, past where the land is drawn: the same flat ground the land lane
      // draws, at the distance it would stand, through the same aerial perspective as its
      // materials (applyAir), so the two meet without a step
      float d = min(max(uCamAbove, 0.5) / max(-dir.y, 1e-5), 400000.0);
      L = tatooineAir(uGround * uExposure, cameraPosition + dir * d) / max(uExposure, 1e-12);
    } else {
      // the environment: the far desert, dimmed by the air in front of it
      L += uGround * sky.a;
    }
  }
  for (int s = 0; s < 2; s++) {
    float d = acos(clamp(dot(dir, uSunDir[s]), -1.0, 1.0)) / uSunRadius[s];
    if (d < 1.0 && uDiscs > 0.5) {
      float mu = sqrt(1.0 - d * d);
      // limb darkening, normalised so the disc's mean is uSunDisc
      float limb = (1.0 - 0.6 * (1.0 - mu)) / 0.8;
      L += uSunDisc[s] * limb * smoothstep(1.0, 0.92, d);
    }
  }
  // the moons: discs lit by the suns from where the suns are, so each shows its phase
  for (int m = 0; m < 3; m++) {
    vec3 c = uSunDir[2 + m];
    float r = uSunRadius[2 + m];
    float cosA = dot(dir, c);
    float d = acos(clamp(cosA, -1.0, 1.0)) / r;
    if (d < 1.0 && uDiscs > 0.5) {
      // the point on the moon's sphere under this pixel, its normal facing us
      vec3 across = (dir - c * cosA) / r;
      vec3 n = normalize(-c * sqrt(max(0.0, 1.0 - d * d)) + across);
      // the air in front of a moon glows as the sky round it does, so its dark side is the sky's
      // colour and by day its lit side is faint: the moon only adds its own sunlit face
      L += uMoonLit[m] * max(dot(n, uSunDir[0]), 0.0) * smoothstep(1.0, 0.94, d);
    }
  }
  if (dir.y >= 0.0 && uAerialGround > 0.5) {
    // a storm's dense low dust veils the sky and the discs in it: its path through the layer, steep or grazing
    float dStorm = min(300.0 / max(dir.y, 0.02), 15000.0);
    L = tatooineStormVeil(L * uExposure, dStorm, cameraPosition.y + 0.5 * dStorm * dir.y) / max(uExposure, 1e-12);
  }
  gl_FragColor = vec4(L * uExposure, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/** The stars: points on the far plane, each a Nyquist-clamped flux-conserving Gaussian of its own illuminance, dimmed by the air above. */
export const STARS_VERTEX = /* glsl */ `
#define PI 3.141592653589793
${LUT_MAP_GLSL}
attribute float lux;       // illuminance above the air
attribute vec3 tint;       // colour, unit luminance
uniform mat3 uSky;         // celestial to world
uniform sampler2D uLut;    // alpha: the air's transmittance along the line of sight
uniform float uExposure;
uniform float uPixelSolidAngle;
uniform float uSigma;      // the star's spread, device pixels
varying vec3 vColor;
varying float vSigmaEff;
void main() {
  vec3 dir = normalize(uSky * position);
  float through = dir.y > -0.02 ? texture2D(uLut, lutUv(dir)).a : 0.0;
  float sigmaEff = max(uSigma, 0.58);
  vSigmaEff = sigmaEff;
  // radiance at the peak of a Gaussian of unit integral spread over sigmaEff pixels
  vColor = tint * lux * through * uExposure / (uPixelSolidAngle * 2.0 * PI * sigmaEff * sigmaEff);
  vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + dir * 1000.0, 1.0);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4(p.xy, 0.0, p.w);
  #else
    gl_Position = p.xyww;
  #endif
  gl_PointSize = 6.0 * sigmaEff;
}
`

// Emit scene-linear HDR star radiance directly so additive blending sums physical
// photons BEFORE post-process bloom and film tonemapping (never per-star sRGB encode).
export const STARS_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vSigmaEff;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 6.0 * vSigmaEff;
  float w = exp(-dot(q, q) / (2.0 * vSigmaEff * vSigmaEff));
  gl_FragColor = vec4(vColor * w, 1.0);
}
`
