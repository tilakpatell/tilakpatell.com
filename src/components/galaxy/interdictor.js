// The Imperial Interdictor as a set piece: shared state/timing core in
// ./interdictorCore.js; GLSL gravity-well shell shader and classic sprite here.

import * as THREE from 'three';
import { createInterdictorCore } from './interdictorCore';

const WELL_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const WELL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAmount;
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vLocal;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.6);
  float lat = asin(clamp(vLocal.y, -1.0, 1.0));
  float lon = atan(vLocal.z, vLocal.x);
  float bands = 0.5 + 0.5 * sin(lat * 16.0 + uTime * 1.4) * sin(lon * 5.0 - uTime * 0.6);
  float a = (rim * 0.85 + bands * 0.07) * uAmount;
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

const BACKEND = {
  SpriteMat: THREE.SpriteMaterial,
  makeWellMat: () =>
    new THREE.ShaderMaterial({
      vertexShader: WELL_VERT,
      fragmentShader: WELL_FRAG,
      uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color(0.55, 0.32, 1.25) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
};

export function createInterdictor(parent, opts) {
  return createInterdictorCore(parent, opts, BACKEND);
}
