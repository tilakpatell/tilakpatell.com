// The places to find (places.js), drawn: shared solid geometry and glow data
// core in ./placesDrawCore.js; WebGL/GLSL points glow cloud here.

import * as THREE from 'three';
import { createPlacesCore } from './placesDrawCore';

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aKind; // 0: steady, 1: a blink, 2: a slow breathing
uniform float uTime;
uniform float uScale; // half the picture's height in pixels, over the tangent of half the view
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float pulse = aKind > 1.5 ? 0.7 + 0.3 * sin(uTime * 0.7 + aPhase) : aKind > 0.5 ? smoothstep(0.55, 0.75, sin(uTime * 3.2 + aPhase)) : 1.0;
  vAlpha = pulse;
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
  float px = aSize * uScale / max(1.0, -mv.z);
  gl_PointSize = clamp(px, 2.0, 160.0);
  if (mv.z > -0.5) gl_PointSize = 0.0;
}
`;
const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float a = (1.0 - r) * (1.0 - r);
  gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha);
}
`;

const BACKEND = {
  StandardMat: THREE.MeshStandardMaterial,
  makeCloud({ position, aColor, aSize, aPhase, aKind }) {
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute('position', new THREE.BufferAttribute(position, 3));
    cloud.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
    cloud.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    cloud.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
    cloud.setAttribute('aKind', new THREE.BufferAttribute(aKind, 1));
    cloud.computeBoundingSphere();
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const points = new THREE.Points(cloud, cloudMat);
    return { cloud, cloudMat, points };
  },
};

export function createPlaces(opts) {
  return createPlacesCore(opts, BACKEND);
}
