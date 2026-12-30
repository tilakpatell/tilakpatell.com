// Hyperspace traffic in the sky, drawn: shared quad buffer and update core
// in ./skyStreaksCore.js; WebGL/GLSL streak shader here.

import * as THREE from 'three';
import { createSkyStreaksCore } from './skyStreaksCore';

const VERT = /* glsl */ `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec3 aCorner; // x: 0 the tail, 1 the head; y: -1 or 1 across; z: how bright
uniform vec2 uHalf; // half the picture, in pixels
uniform float uWidth; // half the line's width, in pixels, far off
varying float vAlong;
varying float vSide;
varying float vFade;
void main() {
  vec4 h = modelViewMatrix * vec4(aHead, 1.0);
  vec4 t = modelViewMatrix * vec4(aTail, 1.0);
  vFade = aCorner.z;
  vAlong = aCorner.x;
  vSide = aCorner.y;
  // (behind the camera: none of it; part behind: cut off at the near side)
  const float NEAR = -0.2;
  if ((h.z > NEAR && t.z > NEAR) || aCorner.z <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (h.z > NEAR) h.xyz = mix(t.xyz, h.xyz, (NEAR - t.z) / (h.z - t.z));
  if (t.z > NEAR) t.xyz = mix(h.xyz, t.xyz, (NEAR - h.z) / (t.z - h.z));
  vec4 ch = projectionMatrix * h;
  vec4 ct = projectionMatrix * t;
  vec2 d = (ch.xy / ch.w - ct.xy / ct.w) * uHalf;
  float l = length(d);
  vec2 along = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  vec4 c = mix(ct, ch, aCorner.x);
  // a few pixels wide, more close to; and out past each end by as much, so a
  // streak seen end on is a spark, not nothing
  float w = uWidth * clamp(160.0 / max(-mix(t.z, h.z, aCorner.x), 1.0), 1.0, 2.6);
  c.xy += (across * aCorner.y + along * (aCorner.x * 2.0 - 1.0)) * w / uHalf * c.w;
  gl_Position = c;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vAlong;
varying float vSide;
varying float vFade;
void main() {
  float core = 1.0 - vSide * vSide;
  core *= core * core;
  float tail = vAlong * vAlong;
  float head = smoothstep(0.8, 1.0, vAlong);
  vec3 c = uColor * core * tail + vec3(1.6) * core * head;
  gl_FragColor = vec4(c * vFade, 1.0);
}`;

function streakMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uHalf: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1.3 }, uColor: { value: new THREE.Color(1.6, 1.8, 2.4) } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

export function createSkyStreaks(opts) {
  return createSkyStreaksCore(opts, streakMaterial);
}
