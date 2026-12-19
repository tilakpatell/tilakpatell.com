// The planets' shaders (bodies.js builds the meshes and feeds them). One
// surface shader, specialised per family of looks with #defines (desert,
// ice, lush, city, lava, gas, moon) so no world pays for another's
// features: 3D value noise with analytic derivatives sampled on the
// object-space unit sphere (no seams, no pinching at the poles), FBM whose
// octave count follows each pixel's footprint (a few octaves for a disc in
// the sky, up to uMaxOct skimming the surface), relief by tilting the normal
// with the noise's gradient (the sphere itself stays smooth: it's what the
// ship collides with), clouds in the same pass, lit by one or two suns,
// with the atmosphere's haze between the eye and the ground. Then the
// atmosphere's own shell (the glow round the limb, the sky when you're
// down in it) and Scarif's shield.
//
// Everything's in linear light: lit ground tops out ~1.0–1.4, the things
// that glow (lava, city lights) go well past the bloom's 1.7.

// ── Noise, the atmosphere's march and its shell: lib/three (noiseGlsl.js,
// atmosphere.js), shared with the universe map's planets ──
import { NOISE } from '../../lib/three/noiseGlsl';
import { ATMO, SHELL_FRAG, SHELL_VERT } from '../../lib/three/atmosphere';
import { NIGHT_GLSL, nightLight } from '../../lib/three/nightSide';
import { withSkin } from './bodySkin';
import { FAMILIES } from './bodyFamilyShaders';

export { NOISE, ATMO, SHELL_FRAG, SHELL_VERT };

// ── The surface: vertex shader ──
export const SURFACE_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorld;
void main() {
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// what every surface shader declares, and the helpers they share
export const SURFACE_HEAD = /* glsl */ `
uniform float uTime;
uniform float uR;
uniform float uMaxOct;
uniform float uNearOct;
uniform float uBump;
uniform vec3 uCenter;
uniform mat3 uRot;
uniform vec3 uSunDir[2];
uniform vec3 uSunCol[2];
uniform vec3 uPal[8];
uniform vec4 uP0;
uniform vec4 uP1;
uniform vec3 uAtmo;
uniform vec4 uAtmoP;
uniform vec3 uSunset;
uniform vec4 uCloud;
uniform vec3 uCloudCol;
varying vec3 vObj;
varying vec3 vWorld;

float gFoot;  // how much of the unit sphere one pixel covers, here (radii)
float gNight; // 0 in sunlight .. 1 on the night side
vec3 gSunObj; // the main sun's direction in the planet's own frame
float gCloudThick; // how thick the cloud is, here (thicker: brighter tops)

// octaves of an fbm starting at frequency f this pixel can show (and from
// orbit on a strong device, uNearOct more: the footprint's rule leaves the
// finest octave at a quarter of a cycle a pixel, soft from a parking orbit;
// bodies.js's nearOctaves)
float octs(float f) { return clamp(log2(0.45 / (gFoot * f)) + uNearOct, 1.0, uMaxOct + uNearOct); }
// 1 while a pattern of frequency f is resolved here, fading to 0 before it'd alias
float fade(float f) { return 1.0 - smoothstep(0.1, 0.45, gFoot * f); }

struct Surf {
  vec3 alb;    // albedo
  vec3 grad;   // height gradient on the unit sphere (tilts the normal)
  float wet;   // 0..1: water (a sun glint)
  vec3 emit;   // light of its own
  float cloud; // 0..1 cloud cover over it
  float shade; // cloud shadow on the ground (0 none)
};

// the slope of smoothstep(a, b, x) at x
float dss(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return 6.0 * t * (1.0 - t) / (b - a);
}
// the planet's frame turned about its own axis by angle a
vec3 spinY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}
// a whirl: p turned about the axis c by up to k radians, the most at its eye (radius w)
vec3 whirl(vec3 p, vec3 c, float w, float k) {
  float d = 1.0 - dot(p, c);
  float a = k * exp(-d / w);
  vec3 par = c * dot(p, c);
  vec3 x = p - par;
  return par + x * cos(a) + cross(c, x) * sin(a);
}
// craters: the 8 cells round p, a crater in some of them; height and gradient
vec4 craters(vec3 p, float density, float depth) {
  vec3 base = floor(p - 0.5);
  vec4 acc = vec4(0.0);
  for (int k = 0; k < 8; k++) {
    vec3 cell = base + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 h = hash33(cell);
    if (h.x > density) continue;
    vec3 c = cell + 0.5 + (h - 0.5) * 0.4;
    float rr = 0.12 + 0.22 * h.y * h.y;
    vec3 dv = p - c;
    float dl = length(dv) + 1e-5;
    float d = dl / rr;
    if (d > 1.8) continue;
    float bowl = d < 1.0 ? d * d - 1.0 : 0.0;
    float dbowl = d < 1.0 ? 2.0 * d : 0.0;
    float rim = 0.35 * exp(-(d - 1.0) * (d - 1.0) * 14.0);
    float drim = -28.0 * (d - 1.0) * rim;
    float fall = 1.0 - smoothstep(1.4, 1.8, d);
    float dep = depth * (0.6 + 0.6 * h.z);
    acc.x += (bowl + rim) * dep * fall;
    acc.yzw += (dbowl + drim) * dep * fall * dv / (dl * rr);
  }
  return acc;
}
`;

// clouds, drawn inside the surface shader: drifting, wind-stretched,
// warped; uCloud = (cover, sharpness, drift, scale)
export const CLOUDS = /* glsl */ `
float cloudAt(vec3 P, float n) {
  vec3 q = spinY(P, uTime * uCloud.z);
  #ifdef STORMS
  // Kamino: cyclones, their arms wound round them
  q = whirl(q, normalize(vec3(0.6, 0.45, 0.66)), 0.06, 3.2);
  q = whirl(q, normalize(vec3(-0.7, -0.35, 0.6)), 0.05, -2.8);
  q = whirl(q, normalize(vec3(-0.2, 0.55, -0.8)), 0.045, 3.0);
  q = whirl(q, normalize(vec3(0.5, -0.6, -0.6)), 0.04, -2.6);
  #endif
  q *= uCloud.w;
  q.y *= 1.8;
  vec3 w = vec3(noise(q * 0.7 + 3.1), noise(q * 0.7 + 7.7), noise(q * 0.7 + 1.3));
  float big = noise(q * 0.3 + 5.0);
  float v = fbm(q * 1.3 + w * 1.2 + vec3(0.0, uTime * uCloud.z * 0.3, 0.0), n) + big * 0.3;
  float th = mix(0.42, -0.42, uCloud.x);
  gCloudThick = smoothstep(th, th + 1.2 / uCloud.y, v);
  return smoothstep(th - 0.05, th + 0.4 / uCloud.y, v) * 0.95;
}
`;


// ── The families (desert, ice, lush, city, lava, gas, moon): ./bodyFamilyShaders.js ──

// Up close, the ground wears photo scans (public/cc0/galaxy/: sand, snow,
// grass, rock…; bodies.js picks two by the look, one for the flat and one
// for the steep): triplanar on the unit sphere at two sizes, each fading in
// only once its tiles are big enough on screen not to read as a pattern, so
// a world skimmed by the ship shows grain, pebbles and cracks, and from
// orbit nothing changes. The scans' brightness over their mean darkens and
// lightens the look's own colour (its palette stays), and their normals
// tilt the light. Not on water, nor on the low tier (no DETAIL).
// uDetK = (frequency in tiles a radius, colour strength, normal strength, on 0…1)
const DETAIL = /* glsl */ `
#ifdef DETAIL
uniform sampler2D uDetA;
uniform sampler2D uDetAN;
uniform sampler2D uDetB;
uniform sampler2D uDetBN;
uniform vec2 uDetMean;
uniform vec4 uDetK;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float triLum(sampler2D t, vec3 q, vec3 w) {
  return dot(texture2D(t, q.yz).rgb, LUMA) * w.x + dot(texture2D(t, q.zx).rgb, LUMA) * w.y + dot(texture2D(t, q.xy).rgb, LUMA) * w.z;
}
// the normal map's tilt, carried onto the sphere's axes (a tangential push)
vec3 triTilt(sampler2D t, vec3 q, vec3 w) {
  vec2 a = texture2D(t, q.yz).xy * 2.0 - 1.0;
  vec2 b = texture2D(t, q.zx).xy * 2.0 - 1.0;
  vec2 c = texture2D(t, q.xy).xy * 2.0 - 1.0;
  return vec3(0.0, a.x, a.y) * w.x + vec3(b.y, 0.0, b.x) * w.y + vec3(c.x, c.y, 0.0) * w.z;
}
void detail(vec3 P, inout Surf s) {
  float f = uDetK.x;
  // (none of it from further off: no fetches; its weight's already 0 at that edge)
  if (uDetK.w <= 0.0 || gFoot * f >= 0.05) return;
  float k1 = (1.0 - smoothstep(0.012, 0.05, gFoot * f)) * uDetK.w;
  float k2 = (1.0 - smoothstep(0.012, 0.05, gFoot * f * 6.5)) * uDetK.w;
  vec3 w = pow(abs(P), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 Gt = s.grad - P * dot(s.grad, P);
  float steep = smoothstep(0.18, 0.55, length(Gt));
  vec3 q1 = P * f;
  vec3 q2 = P * f * 6.5 + 0.37;
  float a1 = triLum(uDetA, q1, w) / uDetMean.x;
  float a2 = triLum(uDetA, q2, w) / uDetMean.x;
  float b1 = triLum(uDetB, q1 * 0.6, w) / uDetMean.y;
  float b2 = triLum(uDetB, q2 * 0.6, w) / uDetMean.y;
  float d1 = mix(a1, b1, steep);
  float d2 = mix(a2, b2, steep);
  float land = 1.0 - clamp(s.wet, 0.0, 1.0);
  float d = mix(1.0, clamp(d1, 0.2, 2.2), k1 * uDetK.y * land) * mix(1.0, clamp(d2, 0.2, 2.2), k2 * uDetK.y * 0.8 * land);
  s.alb *= d;
  vec3 tilt = mix(triTilt(uDetAN, q1, w), triTilt(uDetBN, q1 * 0.6, w), steep) * k1 + mix(triTilt(uDetAN, q2, w), triTilt(uDetBN, q2 * 0.6, w), steep) * k2 * 0.7;
  s.grad -= tilt * uDetK.z * land;
}
// From orbit (uNearOct, eased in by bodies.js once the world's over 300
// pixels tall), a fine grain in the ground's relief, its slope by finite
// differences (two taps past the one here), so the land catches the sun the
// way the universe map's planets' normal maps do, and shaded a little by it.
// Gone again as the scans
// come in up close, and never on water.
void nearRelief(vec3 P, inout Surf s) {
  const float f = 48.0;
  float land = 1.0 - clamp(s.wet, 0.0, 1.0);
  float k = clamp((uNearOct - 0.25) / 1.5, 0.0, 1.0) * fade(f) * land * smoothstep(0.012, 0.05, gFoot * uDetK.x) * clamp(uBump / 0.02, 0.2, 1.5);
  if (k <= 0.0) return;
  float o = min(octs(f), 3.0);
  vec3 t1 = normalize(cross(P, abs(P.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(P, t1);
  float e = 0.25 / (f * exp2(o - 1.0));
  vec3 q = P * f + 13.7;
  float h0 = fbm(q, o);
  float h1 = fbm(q + t1 * (e * f), o);
  float h2 = fbm(q + t2 * (e * f), o);
  s.grad += (t1 * (h1 - h0) + t2 * (h2 - h0)) / e * (0.1 / f) * k;
  // (and a touch in its colour: a canopy's crowns, the grit in the sand,
  // which show front-lit too, where a slope doesn't)
  s.alb *= 1.0 + h0 * 0.22 * k;
}
#endif`;

// The night side, lit by the sky (lib/three/nightSide.js): its ground's own
// colours and its clouds', a fiftieth of a full sun's on them (nightSide.js's share) (a sun here tops
// out about 1.2, bodies.js's uSunCol), in a cool tint. Its floor was 0.018 of
// the ground's colour, and a world seen from its dark side was a black disc.
const NIGHT_LIGHT = nightLight(1.2);
const NIGHT_SKY = /* glsl */ `${NIGHT_GLSL}
const vec3 NIGHT_LIGHT = vec3(${NIGHT_LIGHT.map((v) => v.toFixed(4)).join(', ')});`;

// relief, clouds, sunlight (one or two suns), the sea's glint, the sky's
// light on the night side, the look's own light, then the haze
const SURFACE_MAIN = /* glsl */ `
void main() {
  vec3 P = normalize(vObj);
  // how much of the unit sphere this pixel covers (whatever the screen's size)
  float lx = length(dFdx(P));
  float ly = length(dFdy(P));
  gFoot = max(max(sqrt(lx * ly), 0.4 * max(lx, ly)), 1e-7);
  mat3 R = uRot;
  vec3 Ng = normalize(R * P);
  gSunObj = normalize(transpose(R) * uSunDir[0]);
  gNight = 1.0 - smoothstep(-0.14, 0.1, max(dot(Ng, uSunDir[0]), dot(Ng, uSunDir[1])));
  Surf s = Surf(vec3(0.5), vec3(0.0), 0.0, vec3(0.0), 0.0, 0.0);
  surface(P, s);
  #ifdef DETAIL
  if (uNearOct > 0.01) nearRelief(P, s);
  detail(P, s);
  #endif
  float thick = 0.0;
  #ifdef CLOUDS
  // (down under them, skimming the ground, they're overhead: only their shadows show)
  float under = smoothstep(0.03, 0.12, length(cameraPosition - uCenter) / uR - 1.0);
  float co = min(octs(uCloud.w), uMaxOct > 6.0 ? 6.0 : 4.0);
  if (under > 0.0) {
    s.cloud = cloudAt(P, co) * under;
    thick = gCloudThick;
  }
  s.shade = cloudAt(normalize(P + gSunObj * 0.015), min(co, 3.0)) * 0.7;
  #endif
  vec3 Gt = s.grad - P * dot(s.grad, P);
  vec3 N = normalize(R * normalize(P - Gt));
  vec3 V = normalize(cameraPosition - vWorld);
  float nv = max(dot(N, V), 0.0);
  vec3 col = vec3(0.0);
  vec3 ccol = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 L = uSunDir[i];
    float mu = dot(Ng, L);
    vec3 sunC = uSunCol[i] * mix(mix(uSunset, vec3(1.0), 0.35), vec3(1.0), smoothstep(-0.03, 0.22, mu));
    #ifdef BODY_GAS
    float lit = smoothstep(-0.09, 0.14, mu);
    #else
    float lit = smoothstep(-0.045, 0.09, mu);
    #endif
    float ndl = max(dot(N, L), 0.0);
    float nvv = max(nv, 1e-3);
    #ifdef BODY_MOON
    // Hapke/Lommel-Seeliger retroreflection with shadow-hiding opposition surge
    float cosG = clamp(dot(L, V), -0.999, 1.0);
    float surge = 1.0 + 0.85 / (1.0 + sqrt((1.0 - cosG) / (1.0 + cosG)) / 0.08);
    ndl = (ndl / max(ndl + nvv, 1e-4)) * surge * 1.45;
    float spec = 0.0;
    #elif defined(BODY_GAS)
    // Creamy Minnaert limb softening (matches Cassini gas giants)
    ndl = pow(max(ndl, 1e-4), 0.84) * pow(nvv, 0.28) * 1.08;
    float spec = 0.0;
    #else
    vec3 H = normalize(L + V + Ng * 1e-4);
    float nh = max(dot(N, H), 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float spec = (pow(nh, 680.0) * 3.4 + pow(nh, 72.0) * 0.32 + pow(nh, 14.0) * 0.025) * fres * ndl;
    #endif
    col += sunC * lit * (1.0 - s.shade) * (s.alb * ndl + s.wet * spec);
    ccol += sunC * smoothstep(-0.07, 0.14, mu) * (0.28 + 0.72 * pow(max(mu, 0.0), 0.78));
  }
  vec3 nightSky = NIGHT_LIGHT * nightOf(max(dot(Ng, uSunDir[0]), dot(Ng, uSunDir[1])));
  col += s.alb * nightSky;
  col = mix(col, uCloudCol * (ccol * (0.62 + 0.38 * thick) + nightSky), s.cloud);
  col += s.emit * (1.0 - s.cloud * 0.72);
  #ifdef ATMO
  vec3 ro = (cameraPosition - uCenter) / uR;
  vec3 rd = (vWorld - uCenter) / uR - ro;
  float tm = length(rd);
  float tr;
  vec3 sc = inscatter(ro, rd / tm, tm, tr);
  // (the ground right under you stays clear: the haze is for the distance)
  float near = mix(0.35, 1.0, smoothstep(0.0, 0.25, tm));
  col = col * mix(1.0, tr, near) + sc * near;
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// the surface shader for a family, its colour slots named (#define SAND uPal[0]…);
// with `skin`, the game's planet skin spliced in (bodySkin.js), its wet part
// glowing `glow` times over when that's a number (an orbit map's lava) and
// its land grained as fine as the pixel with `fine` (an orbit map's), and
// with `hd` as well High and Ultra's work under the map (bodySkin.js's
// SKIN_HD): without one, the same text it always was
export function surfaceFrag(family, slots, { skin = false, glow = null, fine = false, hd = false } = {}) {
  const names = slots.map((n, i) => `#define ${n.toUpperCase()} uPal[${i}]`).join('\n');
  const famTag = family === 'moon' ? '#define BODY_MOON' : family === 'gas' ? '#define BODY_GAS' : '';
  const frag = [famTag, NOISE, SURFACE_HEAD, CLOUDS, ATMO, names, FAMILIES[family], DETAIL, NIGHT_SKY, SURFACE_MAIN].filter(Boolean).join('\n');
  return skin ? withSkin(frag, { glow, fine, hd, icy: family === 'ice' }) : frag;
}


// Scarif's shield: its own file, bodyShield.js (kept under these names)
export { SHIELD_FRAG, SHIELD_VERT } from './bodyShield';
