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
// added: at the home sun, with no drift, this is that sky, sharper.
//
// skyMaterial(options) → the one place the sky's GLSL becomes a material
// FACE_VERT, FACES[6] → a cube's face drawn as one triangle (./cube.js)
// fieldsFrag(noise), lookFrag(noise) → the fragment sources; `noise` is the
//   galaxy sky's own (hash3, fbm4, fbm7), handed in by ../mapSky.js
// gasFrag(field) → the regions' gas marched from a place (./gasPass.js);
//   `field` is the nebula renderer's own (../nebula/shaders.js's FIELD)

import * as THREE from 'three';
import { STAR_SHIFT_GLSL } from '../../../lib/three/starShift';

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

// the sphere you see (galaxy/sky.js's SKY_VERT: on the far plane, whatever
// its distance). Boosting, its light is seen bent toward the heading (the
// Starlight shift, lib/three/starShift.js): the sphere's points are moved
// to where their light is seen, the look read where it was, and coloured
// there (vShift)
export const SKY_VERT = /* glsl */ `
${STAR_SHIFT_GLSL}
varying vec3 vDir;
varying vec3 vShift;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xyz = starlit(mv.xyz);
  vShift = starTint(mv.xyz);
  vec4 p = projectionMatrix * mv;
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

// The shapes: BAKE_FRAG's noise and nothing else, read at the direction plus
// the drift (the ship's place over ./place.js's BAND_DRIFT: a long journey
// is a walk through the noise, so the band is another band far from home).
// One cube (A) the clouds, the lanes, the drifting dust and the slow twist's
// lift; the other (FIELD_B) the knots, the threads, the red knots and the
// blue clusters. Half a step of the 8 bits either way before they round.
export const fieldsFrag = (noise) => /* glsl */ `
uniform float uSeed;
uniform vec3 uDrift;
varying vec3 vDir;
${noise}
void main() {
  vec3 d = normalize(vDir);
  vec3 s = d * 2.3 + uSeed + uDrift;
  vec3 twist = vec3(fbm4(s), fbm4(s + vec3(5.2, 1.3, 2.8)), fbm4(s + vec3(1.7, 9.2, 4.1))) - 0.47;
  vec3 dw = d + twist * 0.3;
#ifdef FIELD_B
  vec4 f = vec4(
    fbm4(dw * 23.0 + uSeed * 1.7 + uDrift),
    fbm4(dw * vec3(9.0, 21.0, 9.0) + vec3(2.0, 31.0, 5.0) + uSeed + uDrift),
    fbm4(dw * 29.0 + vec3(4.0, 17.0, 9.0) + uSeed + uDrift),
    fbm4(dw * 19.0 + vec3(13.0, 2.0, 5.0) + uSeed + uDrift));
#else
  vec4 f = vec4(
    fbm7(dw * vec3(6.0, 10.5, 6.0) + uSeed + uDrift),
    fbm7(dw * vec3(5.0, 14.0, 5.0) + 3.1 + uSeed + uDrift),
    fbm7(dw * vec3(7.0, 10.0, 7.0) + vec3(11.0, 4.0, 7.0) + uSeed + uDrift),
    twist.y * 0.5 + 0.5);
#endif
  gl_FragColor = f + (hash3(vec3(gl_FragCoord.xy, uSeed + 7.0)) - 0.5) / 255.0;
}`;

// The sky as it's drawn every frame. BAKE_FRAG from its band to its easing
// under 1, each noise call now its field (and where a cube's texel is wider
// than a pixel, finer grain added to a field before its threshold: SKY_FINE),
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
varying vec3 vShift; // the Starlight shift's colour (SKY_VERT)
${noise}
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
vec2 dustStar(vec2 f, float id, float cells, float w) {
  vec2 g = f * cells;
  vec3 h = hash32(floor(g) + id * 71.0 + cells);
  vec2 o = fract(g) - (0.16 + 0.68 * h.xy);
  // (never finer than the pixels, as LOOK_FRAG's; but its floor of 0.07 of a
  // cell is two pixels of a sharp screen, where the coarser layer's stars
  // swelled into soft discs: half that, so they stay points there, each as
  // much brighter as it is smaller)
  float rad = max(0.035, w * cells * 0.75);
  float k = 0.07 / rad;
  float m = max(h.z - 0.6, 0.0) * 2.5;
  return vec2(exp(-dot(o, o) / (rad * rad)) * k * k, m);
}
void main() {
  vec3 d = normalize(vDir);
  float px = length(fwidth(d));
  vec4 fa = textureCube(uFieldA, d);
  vec4 fb = textureCube(uFieldB, d);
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
  // where the cube has run out (a texel of it over more than a pixel), the
  // octaves it couldn't hold, from the grain: a stretched edge then has
  // detail of the right kind, and an unstretched one is as baked
  float more = clamp(uTexel / max(px, 1e-6) - 1.0, 0.0, 1.0);
  float e1 = (g40 - 0.5) * more;
  float e2 = (g110 - 0.5) * more;
  clouds += e1 * 0.05;
  lanesN += e1 * FINE_DUST + e2 * FINE_DUST * 0.5;
  dustN += e2 * FINE_DUST - e1 * FINE_DUST * 0.5;
  fine += e2 * 0.12;
  threadN += e1 * 0.03;
  bornN += e2 * 0.1;
  blueN += e1 * 0.1;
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
  vec3 veil = exp(-(lanes * 2.6 + dustBand * 0.9 + thread * 1.1) * vec3(0.62, 0.95, 1.5));
  vec3 young = uYoung;
  vec3 old = uOld;
  vec3 bandCol = mix(young, old, clamp(pow(toward, 1.5) * 0.85 + mid * 0.18, 0.0, 1.0));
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
  // (out between the galaxies there is no band: the one left behind is a galaxy on the sky, ./galaxyField.js)
  col *= uBand;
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
  float size = mix(0.13, 0.95, uNear);
  float squash = exp(-(lat * lat) / (size * size * 0.32));
  float bulge = mix(exp(-(ang * ang) / (size * size)), 1.0, uInside) * mix(1.0, squash, 0.6);
  float core = mix(exp(-(ang * ang) / (size * size * 0.06)), 0.3, uInside);
  float heat = bulge * mix(0.22, 0.9, uNear) * (0.2 + 1.0 * mass) * (0.72 + 1.5 * grainy * grainy) + core * mix(0.18, 0.7, uNear);
  // (nearer than home ever is, the map keeps its dark: the heart a deep gold
  // with the night showing through it, not a lit wall; at home, as baked)
  heat *= mix(1.0, CORE_DEEP, smoothstep(0.5, 1.0, uNear));
  // (its colour the heart's own: home's gold as it always was, another galaxy's leaned to its own light)
  vec3 coreCol = mix(mix(vec3(1.0, 0.3, 0.1), vec3(1.0, 0.53, 0.23), smoothstep(0.0, 0.3, heat)), vec3(1.0, 0.86, 0.64), smoothstep(0.45, 1.3, heat)) * (old / vec3(1.0, 0.64, 0.37));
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
  vec2 s1 = dustStar(f, id, 190.0, px);
  vec2 s2 = dustStar(f, id, 83.0, px);
  // (and a finer layer still, where a cell of it is still a few pixels: the dust of stars a star cloud is)
  vec2 s3 = dustStar(f, id, 430.0, px);
  float fine3 = clamp(1.6 - px * 430.0 * 0.5, 0.0, 1.0);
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
  // (only where the galaxy's own light is: the grain of its far stars, too many and too far to tell apart. The
  // thin scatter this laid over the dark as well is gone: a star out there is a system, ./starField.js)
  float q3 = s3.y * s3.y;
  c += mix(tone, tint, 0.35) * (s1.x * m1 * 2.6 + s2.x * m2 * 3.5 + s3.x * q3 * fine3 * 1.4 * (0.4 + mass)) * glow * 0.55 * dim * uLit;
  c *= vShift;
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
