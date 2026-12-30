// The sky over a star system (WebGL/GLSL backend over ./skyCore.js): shared
// nebula layout, grain texture, panorama loading, star uploads and bake loop
// live in ./skyCore.js; GLSL sky/bake/star/sun shaders live here.

import * as THREE from 'three';
import { precompile } from '../../lib/three/renderer';
import { STAR_FRAG, STAR_OUT, STAR_UNIFORMS, starDefines, starUniforms } from '../../lib/three/starLook';
import { SKY_R, bakeSize, createSkyCore, grainMap, nebulaeOf, starCount } from './skyCore';

export { bakeSize, nebulaeOf, starCount };

const SKY_NOISE = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm4(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s;
}
float fbm7(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 7; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s;
}`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w); // (on the far plane, whatever its distance)
}`;

const LOOK_FRAG = /* glsl */ `
uniform samplerCube uSky;
uniform sampler2D uGrain;
uniform float uDeep;
varying vec3 vDir;
float grain(vec3 d, float f) {
  vec3 w = pow(abs(d), vec3(4.0));
  w /= w.x + w.y + w.z;
  return texture2D(uGrain, d.yz * f).r * w.x + texture2D(uGrain, d.zx * f).r * w.y + texture2D(uGrain, d.xy * f).r * w.z;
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
  float rad = max(0.07, w * cells * 0.75);
  float k = 0.07 / rad;
  float m = max(h.z - 0.6, 0.0) * 2.5;
  return vec2(exp(-dot(o, o) / (rad * rad)) * k * k, m);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = textureCube(uSky, d).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float lit = smoothstep(0.004, 0.05, lum);
  if (lit > 0.0) {
    float g = grain(d, 40.0) * 0.55 + grain(d, 110.0) * 0.45;
    c *= 1.0 + clamp((g - 0.5) * 1.6, -1.0, 1.0) * 0.2 * lit;
  }
  if (uDeep > 0.0) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(1.0, clamp(pow(max(l, 1e-6) / 0.25, 0.9), 0.25, 1.0), min(uDeep, 1.0));
    c *= mix(1.0, 0.45, clamp(uDeep - 1.0, 0.0, 1.0));
    c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + 0.3 * clamp(uDeep - 1.0, 0.0, 1.0)), 0.0);
  }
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
  float w = length(fwidth(d));
  vec2 s1 = dustStar(f, id, 190.0, w);
  vec2 s2 = dustStar(f, id, 83.0, w);
  float m1 = s1.y * s1.y;
  float m2 = s2.y * s2.y * s2.y * s2.y;
  vec3 tone = max(c, vec3(1e-4)) / max(max(c.r, max(c.g, c.b)), 1e-4);
  vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.8, 0.6), step(0.5, fract(s2.y * 7.0 + s1.y * 3.0)));
  float glow = smoothstep(0.003, 0.12, lum) * (1.0 + 2.5 * lum);
  float dim = mix(1.0, 0.6, clamp(uDeep - 1.0, 0.0, 1.0));
  c += (mix(tone, tint, 0.35) * (s1.x * m1 * 1.5 + s2.x * m2 * 3.5) * glow * 0.55 + tint * (s1.x * m1 * m1 * m1 + s2.x * m2 * m2) * 0.16) * dim;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb + n / 255.0;
  gl_FragColor = vec4(sRGBTransferEOTF(vec4(max(c, 0.0), 1.0)).rgb, 1.0);
  #include <colorspace_fragment>
}`;

const BAKE_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BAKE_FRAG = /* glsl */ `
uniform vec3 uCore;
uniform float uNear;
uniform float uSide;
uniform float uSeed;
uniform vec3 uNebDir[3];
uniform vec3 uNebCol[3];
uniform vec2 uNebShape[3];
uniform sampler2D uPano;
uniform float uPanoOn;
varying vec3 vDir;
${SKY_NOISE}
vec3 deepField(vec3 d) {
  vec3 p = d * 11.0;
  vec3 i = floor(p);
  vec3 h = vec3(hash3(i + uSeed), hash3(i + 17.3 + uSeed), hash3(i + 41.7 + uSeed));
  if (h.x > 0.36) return vec3(0.0);
  vec3 o = p - (i + 0.3 + 0.4 * h);
  vec3 axis = normalize(vec3(h.y, h.z, h.x) - 0.5);
  float along = dot(o, axis);
  float size = 0.035 + 0.11 * h.y * h.y;
  float r2 = (dot(o, o) + along * along * (1.0 + 9.0 * h.z)) / (size * size);
  vec3 tint = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.8, 0.58), step(0.45, h.z));
  return tint * (exp(-r2) * 0.075 + exp(-r2 * 7.0) * 0.1) * (0.4 + 1.6 * h.y);
}
void main() {
  vec3 d = normalize(vDir);
  float lat = d.y;
  vec3 s = d * 2.3 + uSeed;
  vec3 twist = vec3(fbm4(s), fbm4(s + vec3(5.2, 1.3, 2.8)), fbm4(s + vec3(1.7, 9.2, 4.1))) - 0.47;
  vec3 dw = d + twist * 0.3;
  float width = mix(0.11, 0.2, uNear);
  float wl = lat + twist.y * 0.03;
  float band = exp(-wl * wl / (width * width));
  float mid = exp(-wl * wl / (width * width * 0.3));
  vec3 level = normalize(vec3(d.x, 0.0, d.z) + vec3(1e-5, 0.0, 0.0));
  float toward = dot(level, uCore) * 0.5 + 0.5;
  float side = mix(1.0, 0.08 + 0.92 * pow(toward, 1.6), uSide);
  float clouds = fbm7(dw * vec3(6.0, 10.5, 6.0) + uSeed);
  float fine = fbm4(dw * 23.0 + uSeed * 1.7);
  float mass = smoothstep(0.3, 0.7, clouds);
  float grain = fbm4(d * 70.0 + uSeed * 2.3);
  float knots = smoothstep(0.42, 0.8, fine);
  float lanes = smoothstep(0.46, 0.7, fbm7(dw * vec3(5.0, 14.0, 5.0) + 3.1 + uSeed)) * exp(-lat * lat / (width * width * 0.18));
  float dust = smoothstep(0.52, 0.76, fbm7(dw * vec3(7.0, 10.0, 7.0) + vec3(11.0, 4.0, 7.0) + uSeed));
  float dustBand = dust * exp(-lat * lat / (width * width * 2.5));
  float thread = 1.0 - abs(2.0 * fbm4(dw * vec3(9.0, 21.0, 9.0) + vec3(2.0, 31.0, 5.0) + uSeed) - 0.94);
  thread = smoothstep(0.84, 0.99, thread) * mid;
  vec3 veil = exp(-(lanes * 2.6 + dustBand * 0.9 + thread * 1.1) * vec3(0.62, 0.95, 1.5));
  vec3 young = vec3(0.46, 0.63, 1.0);
  vec3 old = vec3(1.0, 0.64, 0.37);
  vec3 bandCol = mix(young, old, clamp(pow(toward, 1.5) * 0.85 + mid * 0.18, 0.0, 1.0));
  vec3 col = bandCol * band * side * (0.045 + mass * (0.3 + 0.75 * clouds) + 0.3 * knots * (0.25 + mass)) * 0.4;
  col += mix(bandCol, vec3(1.0), 0.3) * exp(-wl * wl / (width * width * 0.45)) * side * grain * grain * grain * (0.05 + 0.1 * mass);
  float born = smoothstep(0.6, 0.8, fbm4(dw * 29.0 + vec3(4.0, 17.0, 9.0) + uSeed));
  col += vec3(1.0, 0.2, 0.36) * born * mid * side * (0.25 + lanes + dustBand) * 0.2;
  float blue = smoothstep(0.62, 0.84, fbm4(dw * 19.0 + vec3(13.0, 2.0, 5.0) + uSeed));
  col += vec3(0.36, 0.58, 1.0) * blue * band * side * (0.2 + mass) * 0.13;
  col *= veil;
  float ang = acos(clamp(dot(d, uCore), -1.0, 1.0));
  float size = mix(0.13, 0.95, uNear);
  float squash = exp(-(lat * lat) / (size * size * 0.32));
  float bulge = exp(-(ang * ang) / (size * size)) * mix(1.0, squash, 0.6);
  float core = exp(-(ang * ang) / (size * size * 0.06));
  float heat = bulge * mix(0.22, 0.9, uNear) * (0.2 + 1.0 * mass) * (0.72 + 1.5 * grain * grain) + core * mix(0.18, 0.7, uNear);
  vec3 coreCol = mix(mix(vec3(1.0, 0.3, 0.1), vec3(1.0, 0.53, 0.23), smoothstep(0.0, 0.3, heat)), vec3(1.0, 0.86, 0.64), smoothstep(0.45, 1.3, heat));
  col += coreCol * heat * mix(vec3(1.0), veil, 0.75) * (0.7 + 0.3 * clouds);
  for (int i = 0; i < 3; i++) {
    float a = acos(clamp(dot(d, uNebDir[i]), -1.0, 1.0)) / uNebShape[i].x;
    float m = exp(-a * a);
    if (m < 0.004) continue;
    vec3 p = (d + twist * 0.25) * (2.0 / uNebShape[i].x) + float(i) * 7.3 + uSeed;
    vec3 q = vec3(fbm4(p), fbm4(p + vec3(3.1, 7.7, 1.9)), fbm4(p + vec3(8.3, 2.8, 5.4))) - 0.47;
    float gas = fbm7(p + q * 1.8 * uNebShape[i].y);
    float rift = smoothstep(0.56, 0.8, fbm4(p * 1.9 + q * 2.0 + 17.0));
    float body = smoothstep(0.25, 0.9, gas * (0.55 + 0.9 * m)) * sqrt(m) * (1.0 - rift * 0.75);
    float front = 1.0 - abs(2.0 * gas - 1.0);
    front = front * front * front * front * sqrt(m) * (1.0 - rift);
    vec3 edge = mix(uNebCol[i].gbr, vec3(0.3, 0.62, 1.0) * dot(uNebCol[i], vec3(0.5)), 0.5);
    vec3 tint = mix(edge, uNebCol[i], smoothstep(0.04, 0.42, body));
    tint = mix(tint, vec3(dot(uNebCol[i], vec3(0.6))), body * body * 0.45);
    col += (tint * body * 0.2 + mix(uNebCol[i], edge, 0.4) * front * 0.055 + uNebCol[i] * m * 0.01) * (1.0 - dust * 0.85);
  }
  col += deepField(d) * (1.0 - band) * (1.0 - dust * 0.7);
  col += vec3(0.0035, 0.005, 0.011);
  if (uPanoOn > 0.5) {
    vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    col += textureLod(uPano, uv, 0.0).rgb;
  }
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float toe = smoothstep(0.0062, 0.036, lum);
  float lumC = lum * mix(0.008, 1.0, toe);
  col *= pow(lumC + 1e-6, 0.24) * lumC / (lum + 1e-6) * 1.3;
  float top = max(col.r, max(col.g, col.b));
  if (top > 0.7) col *= (0.7 + 0.3 * (1.0 - exp(-(top - 0.7) / 0.3))) / top;
  float n = hash3(vec3(gl_FragCoord.xy, uSeed + 7.0)) - 0.5;
  col = sRGBTransferEOTF(vec4(max(sRGBTransferOETF(vec4(col, 1.0)).rgb + n / 255.0, 0.0), 1.0)).rgb;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const STAR_VERT = /* glsl */ `
attribute float aStops;
attribute vec3 aColor;
attribute float aSeed;
${STAR_UNIFORMS}
${STAR_OUT}
void main() {
  starOut(position, aStops, aColor, aSeed, 1.0);
}`;

const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 scale = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.xy += position.xy * scale;
  vec4 p = projectionMatrix * mv;
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;
const SUN_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float disc = smoothstep(0.075, 0.06, r);
  float glow = exp(-r * 9.0) * 0.9 + exp(-r * 3.2) * 0.22;
  float a = atan(vUv.y, vUv.x);
  float rays = pow(abs(cos(a * 3.0)), 60.0) * exp(-r * 4.0) * 0.35 + pow(abs(cos(a * 2.0 + 0.6)), 90.0) * exp(-r * 5.0) * 0.25;
  vec3 c = uColor * (glow + rays) + vec3(6.0) * disc;
  gl_FragColor = vec4(c * smoothstep(1.0, 0.7, r), 1.0);
  #include <colorspace_fragment>
}`;

const BACKEND = {
  noise: SKY_NOISE,
  makeCube: (size) => new THREE.WebGLCubeRenderTarget(size, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter }),
  makeLookMat: () => new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: LOOK_FRAG, uniforms: { uSky: { value: null }, uGrain: { value: grainMap() }, uDeep: { value: 0 } }, side: THREE.BackSide, depthWrite: false }),
  makeBakeMat: () =>
    new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      uniforms: {
        uCore: { value: new THREE.Vector3(1, 0, 0) },
        uNear: { value: 0.3 },
        uSide: { value: 0.3 },
        uSeed: { value: 0 },
        uNebDir: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 0, 1)) },
        uNebCol: { value: [0, 1, 2].map(() => new THREE.Color()) },
        uNebShape: { value: [0, 1, 2].map(() => new THREE.Vector2(0.3, 1)) },
        uPano: { value: null },
        uPanoOn: { value: 0 },
      },
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    }),
  makeStars(n) {
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    starGeo.setAttribute('aStops', new THREE.BufferAttribute(new Float32Array(n), 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    starGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n), 1));
    starGeo.setDrawRange(0, 0);
    const starMat = new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, defines: starDefines(SKY_R * 0.98), uniforms: starUniforms(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const stars = new THREE.Points(starGeo, starMat);
    return { starGeo, starMat, stars, setCount: (count) => starGeo.setDrawRange(0, count) };
  },
  makeSunMat: () => new THREE.ShaderMaterial({ vertexShader: SUN_VERT, fragmentShader: SUN_FRAG, uniforms: { uColor: { value: new THREE.Color() } }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
  prepareBake: (r, bakeScene, cubeCamera, cube) => precompile(r, bakeScene, cubeCamera.children[0], bakeScene, cube),
};

export function createSky(opts) {
  return createSkyCore(opts, BACKEND);
}
