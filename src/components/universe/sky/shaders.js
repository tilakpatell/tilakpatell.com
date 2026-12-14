// The map's sky, as GLSL: what galaxy/sky.js bakes whole into one cube,
// split in two. Its noise (dear, and the same wherever you are) is drawn
// once into two cubes with no colour in them (FIELDS_FRAG: the shapes). Its
// colour (cheap, and what depends on where you are) is worked out every
// frame from those shapes (LOOK_FRAG), so a cloud's edge is a threshold
// taken at the screen's own pixels and not a blur of one taken at the
// cube's, and the heart's gold, the band's two colours and the regions' gas
// follow the ship (./place.js, ./gas.js).
//
// Every number in LOOK_FRAG's band, lanes, dust and core is galaxy/sky.js's
// BAKE_FRAG's, and every lookup in FIELDS_FRAG is its lookup with the drift
// added. At the home sun the strongest tiers also resolve the Galactic
// survey through these same lanes, behind the map's gas and live stars.
//
// skyMaterial(options) → the one place the sky's GLSL becomes a material
// FACE_VERT, FACES[6] → a cube's face drawn as one triangle (./cube.js)
// fieldsFrag(noise), lookFrag(noise) → the fragment sources; `noise` is the
//   galaxy sky's own (hash3, fbm4, fbm7), handed in by ../mapSky.js
// gasFrag(field) → the regions' gas marched from a place (./gasPass.js);
//   `field` is the nebula renderer's own (../nebula/shaders.js's FIELD)

import * as THREE from 'three';
import { STAR_WIDTH, SURVEY_GLSL } from './survey';

export const skyMaterial = (options) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, ...options });

// A face of a cube, as a triangle over the whole of it: the way out through
// each pixel is the face's matrix on (s, t, 1), s and t the face's own -1 … 1
// (the cube map's rule, so a lookup by direction finds what was drawn for it)
export const FACE_VERT = /* glsl */ `
uniform mat3 uFace;
varying vec3 vDir;
void main() {
  vDir = uFace * vec3(position.xy, 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
// (columns: where s goes, where t goes, the face's own way; +x −x +y −y +z −z)
const face = (s, t, out) => new THREE.Matrix3().set(s[0], t[0], out[0], s[1], t[1], out[1], s[2], t[2], out[2]);
export const FACES = Object.freeze([
  face([0, 0, -1], [0, -1, 0], [1, 0, 0]),
  face([0, 0, 1], [0, -1, 0], [-1, 0, 0]),
  face([1, 0, 0], [0, 0, 1], [0, 1, 0]),
  face([1, 0, 0], [0, 0, -1], [0, -1, 0]),
  face([1, 0, 0], [0, -1, 0], [0, 0, 1]),
  face([-1, 0, 0], [0, -1, 0], [0, 0, -1]),
]);

// the sphere you see (galaxy/sky.js's SKY_VERT: on the far plane, whatever its distance)
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

// The shapes: BAKE_FRAG's noise and nothing else, read at the direction plus
// the drift (the ship's place over ./place.js's BAND_DRIFT: a long journey
// is a walk through the noise, so the band is another band far from home).
// One cube (A) the clouds, the lanes, the drifting dust and the slow twist's
// lift; the other (FIELD_B) the knots, the threads, the red knots and the
// blue clusters. Half a step of the 8 bits either way before they round.
// Each holds only the octaves its texels can (HELD_A, HELD_B: ./fine.js),
// the finer ones at their mean: baked, they came out as blotches a few
// texels wide, which the narrow lens stretched into soft smears.
export const fieldsFrag = (noise) => /* glsl */ `
uniform float uSeed;
uniform vec3 uDrift;
varying vec3 vDir;
${noise}
// (the octaves a cube holds, ./fine.js's fineCuts: none given, all of them;
// the rest stand at their mean, a vnoise's half of each, for the look to add)
#ifndef HELD_A
#define HELD_A 7
#endif
#ifndef HELD_B
#define HELD_B 4
#endif
float fbmA(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < HELD_A; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s + a * (1.0 - exp2(float(HELD_A - 7)));
}
float fbmB(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < HELD_B; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s + a * (1.0 - exp2(float(HELD_B - 4)));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 s = d * 2.3 + uSeed + uDrift;
  vec3 twist = vec3(fbm4(s), fbm4(s + vec3(5.2, 1.3, 2.8)), fbm4(s + vec3(1.7, 9.2, 4.1))) - 0.47;
  vec3 dw = d + twist * 0.3;
#ifdef FIELD_B
  vec4 f = vec4(
    fbmB(dw * 23.0 + uSeed * 1.7 + uDrift),
    fbmB(dw * vec3(9.0, 21.0, 9.0) + vec3(2.0, 31.0, 5.0) + uSeed + uDrift),
    fbmB(dw * 29.0 + vec3(4.0, 17.0, 9.0) + uSeed + uDrift),
    fbmB(dw * 19.0 + vec3(13.0, 2.0, 5.0) + uSeed + uDrift));
#else
  vec4 f = vec4(
    fbmA(dw * vec3(6.0, 10.5, 6.0) + uSeed + uDrift),
    fbmA(dw * vec3(5.0, 14.0, 5.0) + 3.1 + uSeed + uDrift),
    fbmA(dw * vec3(7.0, 10.0, 7.0) + vec3(11.0, 4.0, 7.0) + uSeed + uDrift),
    twist.y * 0.5 + 0.5);
#endif
  gl_FragColor = f + (hash3(vec3(gl_FragCoord.xy, uSeed + 7.0)) - 0.5) / 255.0;
}`;

// The sky as it's drawn every frame. BAKE_FRAG from its band to its easing
// under 1, each noise call now its field (and, on every tier but the
// weakest, SKY_FINE: each cube read smoothly across its texels, and the
// octaves it couldn't hold added back at the screen's pixels, ./fine.js),
// the regions' gas laid in behind the band's dust, then galaxy/sky.js's
// LOOK_FRAG from its grain on: the deep mode, the band's own stars (their
// brightness spread wider here, and their tints), the dither.
export const lookFrag = (noise) => /* glsl */ `
uniform samplerCube uFieldA;
uniform samplerCube uFieldB;
uniform samplerCube uGasA;
uniform samplerCube uGasB;
uniform float uGasMix;
uniform float uGas;
uniform sampler2D uGrain;
uniform vec3 uCore;
uniform float uNear;
uniform float uSide;
uniform float uInside;
uniform float uSeed;
uniform float uTexel;
uniform float uLit;
uniform float uDeep;
uniform vec3 uOld;   // the galaxy's heart's light, and its arms' (./place.js: home's are the sky's own gold and blue)
uniform vec3 uYoung;
uniform float uBand; // how much of a galaxy's band there is here: all of it inside one, none out between them
varying vec3 vDir;
${noise}
${SURVEY_GLSL}
// the grain (./grain.js): two scales of it in one map, on three sides of the sphere
vec2 grain(vec3 d) {
  vec3 w = pow(abs(d), vec3(4.0));
  w /= w.x + w.y + w.z;
  return texture2D(uGrain, d.yz * 40.0).rg * w.x + texture2D(uGrain, d.zx * 40.0).rg * w.y + texture2D(uGrain, d.xy * 40.0).rg * w.z;
}
vec3 hash32(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
#ifdef SKY_FINE
uniform highp sampler3D uFine;
// A cube read by Catmull-Rom across its face's texels, from five of the GPU's
// own linear reads (the four corners left out, as a TAA resolve reads its
// frame). A linear read bends at every texel, and a threshold taken on a cube
// stretched four to six times over shows the bends as diamonds and smears;
// this is smooth across them, and passes through every texel as baked. Its
// grid is the face's own (the major axis's, texel middles at (i + ½) / n
// either way along it), and a read off the face's edge finds its neighbour.
vec4 cubeSharp(samplerCube cube, vec3 d, float n) {
  vec3 a = abs(d);
  vec3 o;
  vec3 u;
  vec3 v;
  vec2 st;
  if (a.x >= a.y && a.x >= a.z) {
    o = vec3(sign(d.x), 0.0, 0.0);
    u = vec3(0.0, 1.0, 0.0);
    v = vec3(0.0, 0.0, 1.0);
    st = d.yz / a.x;
  } else if (a.y >= a.z) {
    o = vec3(0.0, sign(d.y), 0.0);
    u = vec3(1.0, 0.0, 0.0);
    v = vec3(0.0, 0.0, 1.0);
    st = d.xz / a.y;
  } else {
    o = vec3(0.0, 0.0, sign(d.z));
    u = vec3(1.0, 0.0, 0.0);
    v = vec3(0.0, 1.0, 0.0);
    st = d.xy / a.z;
  }
  vec2 at = (st * 0.5 + 0.5) * n;
  vec2 p1 = floor(at - 0.5) + 0.5;
  vec2 f = at - p1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  // (texel places, then the way out through each: the face's middle and its two axes)
  vec2 q0 = (p1 - 1.0) / n * 2.0 - 1.0;
  vec2 q12 = (p1 + w2 / w12) / n * 2.0 - 1.0;
  vec2 q3 = (p1 + 2.0) / n * 2.0 - 1.0;
  float k0 = w12.x * w0.y;
  float k1 = w0.x * w12.y;
  float k2 = w12.x * w12.y;
  float k3 = w3.x * w12.y;
  float k4 = w12.x * w3.y;
  vec4 c = texture(cube, o + u * q12.x + v * q0.y) * k0
    + texture(cube, o + u * q0.x + v * q12.y) * k1
    + texture(cube, o + u * q12.x + v * q12.y) * k2
    + texture(cube, o + u * q3.x + v * q12.y) * k3
    + texture(cube, o + u * q12.x + v * q3.y) * k4;
  // (its sum is 63/64 to 1, never nothing: proofs/Proofs/Fine.lean; held to what a
  // cube can store, since a cubic overshoots a hard step by up to 0.29 of it)
  return clamp(c / (k0 + k1 + k2 + k3 + k4), 0.0, 1.0);
}
// how much of an octave of so many cells a unit the pixels can show: none where a
// cell is under 1.5 of them (it would shimmer as the view turns), all from 3
float fineShown(float cells, float px) {
  return smoothstep(1.5, 3.0, 1.0 / max(cells * px, 1e-6));
}
#endif
vec2 dustStar(vec2 f, float id, float cells, float w) {
  vec2 g = f * cells;
  vec3 h = hash32(floor(g) + id * 71.0 + cells);
  vec2 o = fract(g) - (0.16 + 0.68 * h.xy);
  // (never finer than the pixels, as LOOK_FRAG's; but its floor of 0.07 of a
  // cell is two pixels of a sharp screen, where the coarser layer's stars
  // swelled into soft discs: half that, so they stay points there, each as
  // much brighter as it is smaller)
#ifdef SKY_STABLE
  float footprint = w * cells;
  float rad = length(vec2(0.035, footprint * ${STAR_WIDTH}));
#else
  float rad = max(0.035, w * cells * 0.75);
#endif
  float k = 0.07 / rad;
  float m = max(h.z - 0.6, 0.0) * 2.5;
  return vec2(exp(-dot(o, o) / (rad * rad)) * k * k, m);
}
void main() {
  vec3 d = normalize(vDir);
  float px = length(fwidth(d));
#ifdef SKY_STABLE
  vec3 dx = dFdx(d), dy = dFdy(d);
  float angularPixel = max(length(dx), length(dy));
#endif
#ifdef SKY_FINE
  vec4 fa = cubeSharp(uFieldA, d, 2.0 / uTexel);
  vec4 fb = cubeSharp(uFieldB, d, 2.0 / uTexel);
#else
  vec4 fa = textureCube(uFieldA, d);
  vec4 fb = textureCube(uFieldB, d);
#endif
  // the grain, at the scales the look always broke the sky up by, and the
  // bake's own (its fbm4 at 70: stars too many to tell apart)
  vec2 g = grain(d);
  float g40 = g.r;
  float g110 = g.g;
  // (three octaves of the bake's own noise for this, worked out here: it lies
  // across the whole bright heart, where a tile's repeat would show as a weave)
  vec3 gp = d * 70.0 + uSeed * 2.3;
  float grainy = (0.5 * vnoise(gp) + 0.25 * vnoise(gp * 2.03 + vec3(1.7, 9.2, 3.4)) + 0.125 * vnoise(gp * 4.12 + vec3(5.2, 27.9, 10.3))) * 1.07;
  float clouds = fa.r;
  float lanesN = fa.g;
  float dustN = fa.b;
  float fine = fb.r;
  float threadN = fb.g;
  float bornN = fb.b;
  float blueN = fb.a;
#ifdef SKY_FINE
  // the octaves the cubes couldn't hold, at the screen's pixels (./fine.js):
  // A's clouds, lanes and dust from HELD_A on, B's knots, threads, red knots
  // and blue clusters from HELD_B, each at its share of its fbm, across the
  // disc as the bake's are, and each only where the pixels can show it. A
  // lane's, the dust's and a thread's take FINE_EDGE times theirs (index.js's
  // LOOK: 1, the whole fbm, so a dark lane ends as raggedly as it would in a
  // bake big enough, not in a soft ramp).
  vec3 gain = vec3(1.0, FINE_EDGE, FINE_EDGE);
  vec3 shift = vec3(0.31, 0.57, 0.11) + fract(uSeed * 0.013);
  float amp = exp2(-float(HELD_A) - 1.0);
  float grow = pow(2.03, float(HELD_A));
  for (int k = HELD_A; k < 7; k++) {
    float shown = fineShown(FINE_Y * grow, px);
    if (shown > 0.0) {
      vec3 n = (texture(uFine, (d * vec3(FINE_XZ, FINE_Y, FINE_XZ) * grow + shift * float(k + 1)) / FINE_P).rgb - 0.5) * gain * (amp * shown);
      clouds += n.r;
      lanesN += n.g;
      dustN += n.b;
    }
    amp *= 0.5;
    grow *= 2.03;
  }
#if HELD_B < 4
  amp = exp2(-float(HELD_B) - 1.0);
  grow = pow(2.03, float(HELD_B));
  for (int k = HELD_B; k < 4; k++) {
    float shown = fineShown(FINE_BY * grow, px);
    if (shown > 0.0) {
      vec4 n = (texture(uFine, (d * vec3(FINE_BXZ, FINE_BY, FINE_BXZ) * grow + shift.zxy * float(k + 9)) / FINE_P) - 0.5) * (amp * shown);
      fine += n.r;
      threadN += n.g * FINE_EDGE;
      bornN += n.b;
      blueN += n.a;
    }
    amp *= 0.5;
    grow *= 2.03;
  }
#endif
#endif
  float lat = d.y;
  // the band: the disc seen edge on, wider nearer the middle
  float width = mix(0.11, 0.2, uNear);
  float wl = lat + (fa.a * 2.0 - 1.0) * 0.03;
  float band = exp(-wl * wl / (width * width));
  float mid = exp(-wl * wl / (width * width * 0.3));
  vec3 level = normalize(vec3(d.x, 0.0, d.z) + vec3(1e-5, 0.0, 0.0));
  // (at the heart itself there's no way to it: its light is all round)
  float toward = mix(dot(level, uCore) * 0.5 + 0.5, 1.0, uInside);
  float side = mix(1.0, 0.08 + 0.92 * pow(toward, 1.6), uSide);
  float mass = smoothstep(0.3, 0.7, clouds);
  float knots = smoothstep(0.42, 0.8, fine);
  float lanes = smoothstep(0.46, 0.7, lanesN) * exp(-lat * lat / (width * width * 0.18));
  float dust = smoothstep(0.52, 0.76, dustN);
  float dustBand = dust * exp(-lat * lat / (width * width * 2.5));
  float thread = 1.0 - abs(2.0 * threadN - 0.94);
  // (a thread of dust comes and goes along its length, not one unbroken line round the sky)
  thread = smoothstep(0.84, 0.99, thread) * mid * mix(0.5, 1.0, smoothstep(0.35, 0.68, dustN));
  // (dust takes the blue first: what's behind it goes amber, then rust, then out)
  // (deeper than the bake's, by DUST_DEEP: the lanes cut to the night, as a long exposure's rifts do)
  vec3 veil = exp(-(lanes * 2.6 + dustBand * 0.9 + thread * 1.1) * DUST_DEEP * vec3(0.62, 0.95, 1.5));
  vec3 young = uYoung;
  vec3 old = uOld;
  // (toward the heart it leans to the old light only by HEART_GOLD: the arms' blue still in it, a dusky haze, not a gold wall)
  vec3 bandCol = mix(young, old, clamp(pow(toward, 1.5) * 0.85 + mid * 0.18, 0.0, 1.0) * HEART_GOLD);
  // (its light is stars too many to tell apart, so it is never smooth: a finer count of them than the grain's,
  // at the scale of a few pixels, over its clouds, as a long exposure of a star cloud is grainy, not a fog)
  vec3 sp = d * 230.0 + uSeed * 3.1;
  float count = 0.65 * vnoise(sp) + 0.35 * vnoise(sp * 2.11 + vec3(3.1, 7.7, 1.9));
  float crowd = mix(1.0, 0.5 + 2.0 * count * count, clamp(1.0 - px * 300.0, 0.0, 1.0));
  vec3 col = bandCol * band * side * (0.045 + mass * (0.3 + 0.75 * clouds) * crowd + 0.3 * knots * (0.25 + mass)) * 0.4;
  col += mix(bandCol, vec3(1.0), 0.3) * exp(-wl * wl / (width * width * 0.45)) * side * grainy * grainy * grainy * (0.05 + 0.1 * mass);
  float born = smoothstep(0.6, 0.8, bornN);
  col += vec3(1.0, 0.2, 0.36) * born * mid * side * (0.25 + lanes + dustBand) * 0.2;
  float blue = smoothstep(0.62, 0.84, blueN);
  col += vec3(0.36, 0.58, 1.0) * blue * band * side * (0.2 + mass) * 0.13;
#ifdef SKY_SURVEY
  col = surveyLight(d, uCore, angularPixel, col, bandCol);
#endif
  // (out between the galaxies there is no band: the one left behind is a galaxy on the sky, ./galaxyField.js)
  col *= uBand;
  // (and close to the heart, toward it, its haze held down by HEART_DIM: the night shows through, as it would in a game's sky)
  col *= mix(1.0, HEART_DIM, smoothstep(0.5, 1.0, uNear) * pow(toward, 1.5));
  // the regions' gas, as it lies from here (./gasPass.js: its light, and in
  // alpha how much of it the way crosses): over the band's far light, under
  // the band's own dust. Its cube is small and gas is soft, so its thin edge
  // is worn away here by the grain: a wisp ends at a pixel, not in a blur
  // (one cube read unless it is easing from one sky to the next)
  vec4 gas = vec4(0.0);
  if (uGas > 0.0) gas = uGasMix >= 1.0 ? textureCube(uGasB, d) : uGasMix <= 0.0 ? textureCube(uGasA, d) : mix(textureCube(uGasA, d), textureCube(uGasB, d), uGasMix);
  float wear = smoothstep(0.0, 1.0, gas.a * GAS_EDGE + (g40 * 0.6 + g110 * 0.4 - 0.5) * GAS_WEAR + 0.5);
  float thin = 1.0 - smoothstep(0.0, 0.5, gas.a);
  gas.rgb *= mix(1.0, wear * 1.25, thin);
  col = col * (1.0 - gas.a * 0.5) + gas.rgb * (1.0 - dust * 0.6);
  col *= veil;
  // the core's bulge: bigger and brighter the nearer the middle
  float ang = acos(clamp(dot(d, uCore), -1.0, 1.0));
  float size = mix(0.13, HEART_SIZE, uNear);
  float squash = exp(-(lat * lat) / (size * size * 0.32));
  float bulge = mix(exp(-(ang * ang) / (size * size)), 1.0, uInside) * mix(1.0, squash, 0.6);
  float core = mix(exp(-(ang * ang) / (size * size * 0.06)), 0.3, uInside);
  float heat = bulge * mix(0.22, 0.9, uNear) * HEART_GLOW * (0.2 + 1.0 * mass) * (0.72 + 1.5 * grainy * grainy) + core * mix(0.18, 0.7, uNear);
  // (nearer than home ever is, the map keeps its dark: the heart a deep gold
  // with the night showing through it, not a lit wall; at home, as baked)
  heat *= mix(1.0, CORE_DEEP, smoothstep(0.5, 1.0, uNear));
  // (its colour the heart's own: home's gold as it always was, another galaxy's leaned to its own light)
  vec3 coreCol = mix(mix(vec3(1.0, 0.3, 0.1), vec3(1.0, 0.53, 0.23), smoothstep(0.0, 0.3, heat)), vec3(1.0, 0.86, 0.64), smoothstep(0.45, 1.3, heat)) * (old / vec3(1.0, 0.64, 0.37));
  // (and its fire tamed to a pale, smoky warmth by HEART_SAT: a real bulge is old stars, cream through tan, never orange)
  coreCol = mix(vec3(dot(coreCol, vec3(0.2126, 0.7152, 0.0722))), coreCol, HEART_SAT);
  col += coreCol * heat * uBand * mix(vec3(1.0), veil, 0.75) * (0.7 + 0.3 * clouds) * (1.0 - gas.a * 0.35);
  // (the far galaxies are not painted here: each is a place, drawn where it lies, ./galaxyField.js)
  // and the dark between
  col += vec3(0.0035, 0.005, 0.011);
  // what's brighter than 1 eased under it whole, its colour kept
  float top = max(col.r, max(col.g, col.b));
  if (top > 0.7) col *= (0.7 + 0.3 * (1.0 - exp(-(top - 0.7) / 0.3))) / top;
  vec3 c = col * uLit;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float lit = smoothstep(0.004, 0.05, lum);
  c *= 1.0 + clamp((g40 * 0.55 + g110 * 0.45 - 0.5) * 1.6, -1.0, 1.0) * 0.2 * lit;
  if (uDeep > 0.0) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(1.0, clamp(pow(max(l, 1e-6) / 0.25, 0.9), 0.25, 1.0), min(uDeep, 1.0));
    c *= mix(1.0, 0.45, clamp(uDeep - 1.0, 0.0, 1.0));
    c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + 0.3 * clamp(uDeep - 1.0, 0.0, 1.0)), 0.0);
  }
  // the band's own stars, at the screen's pixels (LOOK_FRAG's)
  vec3 ad = abs(d);
  vec2 f;
  float id;
  if (ad.x >= ad.y && ad.x >= ad.z) {
    f = d.yz / ad.x;
    id = d.x > 0.0 ? 0.0 : 1.0;
  } else if (ad.y >= ad.z) {
    f = d.zx / ad.y;
    id = d.y > 0.0 ? 2.0 : 3.0;
  } else {
    f = d.xy / ad.z;
    id = d.z > 0.0 ? 4.0 : 5.0;
  }
#ifdef SKY_STABLE
  // Project a pixel's solid angle onto the cube face. Differencing f
  // directly would see a whole face jump on a seam. Suppress subpixel
  // cells before the hash changes faster than the display can resolve.
  float major = max(ad.x, max(ad.y, ad.z));
  float stepUV = sqrt(length(cross(dx, dy)) / (major * major * major));
  vec2 s1 = dustStar(f, id, 190.0, stepUV);
  vec2 s2 = dustStar(f, id, 83.0, stepUV);
  vec2 s3 = dustStar(f, id, 430.0, stepUV);
  float fine3 = 1.0 - smoothstep(0.26, 0.63, stepUV * 430.0);
#else
  vec2 s1 = dustStar(f, id, 190.0, px);
  vec2 s2 = dustStar(f, id, 83.0, px);
  // (and a finer layer still, where a cell of it is still a few pixels: the dust of stars a star cloud is)
  vec2 s3 = dustStar(f, id, 430.0, px);
  float fine3 = clamp(1.6 - px * 430.0 * 0.5, 0.0, 1.0);
#endif
  // (their brightness spread as a sky's is, most of them faint and a few bright:
  // LOOK_FRAG's squares gave three in ten within half of the brightest, an even
  // salt over every lit cloud; a fourth and a sixth power give one in six and
  // one in nine, and the brightest are let be brighter for it)
  float q1 = s1.y * s1.y;
  float q2 = s2.y * s2.y * s2.y * s2.y;
  float m1 = q1 * q1;
  float m2 = q2 * s2.y * s2.y;
  vec3 tone = max(c, vec3(1e-4)) / max(max(c.r, max(c.g, c.b)), 1e-4);
  // (and their tints from blue-white through white to gold, not one or the other)
  vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.8, 0.6), smoothstep(0.15, 0.85, fract(s2.y * 7.0 + s1.y * 3.0)));
  float glow = smoothstep(0.003, 0.12, lum) * (1.0 + 2.5 * lum);
  float dim = mix(1.0, 0.6, clamp(uDeep - 1.0, 0.0, 1.0));
  // (where the galaxy's own light is: the grain of its far stars, too many and too far to tell apart)
  float q3 = s3.y * s3.y;
  c += mix(tone, tint, 0.35) * (s1.x * m1 * 2.6 + s2.x * m2 * 3.5 + s3.x * q3 * fine3 * 1.4 * (0.4 + mass)) * glow * 0.55 * dim * uLit;
  // and the thin scatter of them over the dark too, LOOK_FRAG's at its own strength, so the dark has depth as the
  // Star Wars galaxy's does: the galaxy's own stars, too faint to be places (a star you can fly to is a system,
  // ./starField.js); none out between the galaxies, where there is no band
  c += tint * (s1.x * q1 * q1 * q1 + s2.x * q2 * q2) * SCATTER * dim * uLit * uBand;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb + n / 255.0;
  gl_FragColor = vec4(sRGBTransferEOTF(vec4(max(c, 0.0), 1.0)).rgb, 1.0);
  #include <colorspace_fragment>
}`;

// The regions' gas as it lies from a place: for each way out, each body of
// gas the way crosses (./gas.js: nearest first, written round the place) is
// stepped through, its light added and what is behind it dimmed by how much
// of it the way crosses (Beer–Lambert, per radius of gas, so a body's
// picture is the same however far it is; its dust takes the blue first).
// The field is the nebulae's own, so the gas on the sky is the gas of the
// map, its density raised to the body's own power (space-3d's falloff: the
// same noise a haze at 1 and filaments at 3). No clock and no dice: the
// same place is the same sky on every machine.
// Out: the light, and in alpha how much gas lies that way.
export const gasFrag = (field) => /* glsl */ `
${field}
uniform int uCount;
uniform vec4 uBody[GAS_MOST];   // its middle less the place, and its radius (sectors)
uniform vec4 uKind[GAS_MOST];   // its seed, and its form
uniform vec4 uTraits[GAS_MOST]; // how fine, how dusty, how bright
uniform vec3 uC0[GAS_MOST];
uniform vec3 uC1[GAS_MOST];
uniform vec3 uC2[GAS_MOST];
uniform float uEmit;
uniform float uAbsorb;
varying vec3 vDir;
void main() {
  vec3 rd = normalize(vDir);
  vec3 light = vec3(0.0);
  vec3 trans = vec3(1.0);
  for (int i = 0; i < GAS_MOST; i++) {
    if (i >= uCount || trans.g < 0.02) break;
    vec3 c = uBody[i].xyz;
    float r = uBody[i].w;
    float b = dot(rd, c);
    float h2 = b * b - (dot(c, c) - r * r);
    if (h2 <= 0.0) continue;
    float sq = sqrt(h2);
    float t0 = max(b - sq, 0.0);
    float t1 = b + sq;
    if (t1 <= t0) continue;
    int form = int(uKind[i].w + 0.5);
    float dt = (t1 - t0) / float(GAS_STEPS);
    float dtR = dt / r;
    // (each step taken at its middle, the same for every pixel: a jittered
    // start is grain, and this cube is stretched six times over, so its
    // grain would be a weave across the sky; the gas is smooth enough for
    // even steps not to show as slices)
    float t = t0 + dt * 0.5;
    for (int s = 0; s < GAS_STEPS; s++) {
      vec3 p = (rd * t - c) / r;
      // its outline its own, never a ball's: the body drawn in to two thirds
      // of its sphere and pushed about by a slow noise, so it has lobes and
      // bays and is gone before the sphere that bounds the march
      vec2 n0 = texture(uVolume, p * 0.19 + uKind[i].zxy).rg;
      vec2 n1 = texture(uVolume, p * 0.19 + uKind[i].yzx + 0.37).rg;
      p = p * 1.5 + (vec3(n0.r, n0.g, n1.r) - 0.5) * 0.9;
      vec3 f = nebField(form, p, uKind[i].xyz, 1.0);
      // (raised to its power, and made up for what the power takes)
      float gas = pow(f.x, uTraits[i].x) * (0.6 + 0.7 * uTraits[i].x);
      float dust = f.z * uTraits[i].y * 3.0;
      float sigma = gas * uAbsorb + dust;
      float a = 1.0 - exp(-sigma * dtR);
      vec3 col = nebColour(form, p, f, uC0[i], uC1[i], uC2[i]) * uEmit * uTraits[i].z;
      light += trans * a * col * (gas / max(sigma, 1e-4)) * uAbsorb;
      trans *= exp(-(gas * uAbsorb + dust * vec3(0.62, 0.95, 1.5)) * dtR);
      t += dt;
    }
  }
  // (the cube holds no more than 1: eased under it whole, its colour kept)
  float top = max(light.r, max(light.g, light.b));
  if (top > 0.7) light *= (0.7 + 0.3 * (1.0 - exp(-(top - 0.7) / 0.3))) / top;
  // half a step of its 8 bits either way before they round, against banding in the dark
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  light = sRGBTransferEOTF(vec4(max(sRGBTransferOETF(vec4(light, 1.0)).rgb + n / 255.0, 0.0), 1.0)).rgb;
  gl_FragColor = vec4(light, 1.0 - dot(trans, vec3(0.3333)));
}`;
