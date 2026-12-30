// What the galaxy's battles are made of: laser bolts and impact flashes.
// Shared pool/simulation core in ./fxCore.js; WebGL/GLSL flash shader here.

import * as THREE from 'three';
import { LASER, createBoltsCore, createFlashesCore } from './fxCore';

export { LASER };

export function createBolts(parent, opts) {
  return createBoltsCore(parent, opts, THREE.MeshBasicMaterial);
}

const FLASH_VERT = /* glsl */ `
attribute vec4 aFlash; // age 0…1, size, brightness, unused
attribute vec3 aTint;
varying vec2 vUv;
varying float vAge;
varying float vBright;
varying vec3 vTint;
void main() {
  vUv = uv * 2.0 - 1.0;
  vAge = aFlash.x;
  vBright = aFlash.z;
  vTint = aTint;
  // a sprite: facing the camera, swelling as it goes
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = aFlash.y * (0.35 + 0.9 * sqrt(aFlash.x));
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
}`;
const FLASH_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uRamp;
uniform float uHasMap;
uniform float uHasRamp;
uniform float uRampV;
uniform vec4 uChan;
varying vec2 vUv;
varying float vAge;
varying float vBright;
varying vec3 vTint;
void main() {
  float r = length(vUv);
  float k = 1.0 - vAge;
  float core = exp(-r * r * 9.0) * k * k;
  // (cooling as k², so the dull tail doesn't hang as a brown disc)
  float body = exp(-r * r * 3.0) * k * k;
  // white hot, cooling through the tint to a dull red; out to nothing at
  // the sprite's rim, not cut off there (a hard edge read as a solid disc)
  // (the game's burst: its rays through the body, kept to the same brightness overall)
  if (uHasMap > 0.5) body *= 0.35 + 1.3 * dot(texture2D(uMap, vUv * 0.5 + 0.5), uChan);
  vec3 cold = uHasRamp > 0.5 ? texture2D(uRamp, vec2(0.02 + 0.5 * k, uRampV)).rgb * 1.4 : vec3(1.4, 0.25, 0.05);
  vec3 col = vec3(4.0, 3.6, 3.1) * core + mix(cold, vTint, k) * body * 1.8;
  col *= 1.0 - smoothstep(0.65, 1.0, r);
  gl_FragColor = vec4(col * vBright, 1.0);
}`;

function flashMaterial() {
  const uniforms = { uMap: { value: null }, uRamp: { value: null }, uHasMap: { value: 0 }, uHasRamp: { value: 0 }, uRampV: { value: 0.5 }, uChan: { value: new THREE.Vector4(0, 1, 0, 0) } };
  return new THREE.ShaderMaterial({ vertexShader: FLASH_VERT, fragmentShader: FLASH_FRAG, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
}

export function createFlashes(parent, opts) {
  return createFlashesCore(parent, opts, flashMaterial);
}
