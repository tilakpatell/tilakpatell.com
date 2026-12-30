// A tunnel to fly down: shared path/containment/geometry core in
// ./tunnelCore.js; GLSL wall shader and classic materials here.

import * as THREE from 'three';
import { buildTunnelCore, frameOf, keepIn, nearestOn, tunnelPath } from './tunnelCore';

export { frameOf, keepIn, nearestOn, tunnelPath };

const WALL_VERT = `
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vUv = uv;
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const WALL_FRAG = `
uniform vec3 uMetal;
uniform vec3 uLight;
uniform float uAlarm;
uniform float uTime;
varying vec2 vUv;
varying vec3 vPos;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // along the tube (u, in metres-ish) and round it (v)
  vec2 g = vec2(vUv.x * 220.0, vUv.y * 12.0);
  vec2 cell = floor(g);
  vec2 f = fract(g);
  float shade = 0.55 + 0.45 * hash(cell);
  float seam = smoothstep(0.0, 0.06, f.x) * smoothstep(0.0, 0.06, f.y) * smoothstep(1.0, 0.94, f.x) * smoothstep(1.0, 0.94, f.y);
  vec3 c = uMetal * shade * (0.35 + 0.65 * seam);
  // four strips of light round it, and every so often a band
  float strip = smoothstep(0.035, 0.0, abs(fract(vUv.y * 4.0) - 0.5) - 0.0);
  float band = smoothstep(0.08, 0.0, abs(fract(vUv.x * 18.0) - 0.5));
  float flick = 0.75 + 0.25 * sin(uTime * 9.0 + cell.x);
  vec3 light = mix(uLight, vec3(3.0, 0.5, 0.25), uAlarm * (0.5 + 0.5 * sin(uTime * 8.0)));
  c += light * (strip * 1.4 + band * 0.6) * flick;
  gl_FragColor = vec4(c, 1.0);
}`;

const BACKEND = {
  makeWallMat: (L) =>
    new THREE.ShaderMaterial({
      vertexShader: WALL_VERT,
      fragmentShader: WALL_FRAG,
      uniforms: { uMetal: { value: new THREE.Color(...L.metal) }, uLight: { value: new THREE.Color(...L.light) }, uAlarm: { value: 0 }, uTime: { value: 0 } },
      side: THREE.BackSide,
    }),
  StandardMat: THREE.MeshStandardMaterial,
  BasicMat: THREE.MeshBasicMaterial,
};

export function buildTunnel(path, opts) {
  return buildTunnelCore(path, opts, BACKEND);
}
