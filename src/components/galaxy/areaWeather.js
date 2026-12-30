// The storm in a level's area of its own (levelArea.js): shared data/bolt/
// storm lifecycle in ./areaWeatherCore.js; WebGL/GLSL shaders here.

import * as THREE from 'three';
import { createAreaWeatherCore } from './areaWeatherCore';

const GLOW_VERT = `
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
uniform float uTime, uScale, uBlink, uFlash;
varying vec3 vColor;
varying float vOn;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // (a beacon on for a third of each 1.6 s, each at its own moment)
  float on = uBlink > 0.5 ? step(0.66, fract(uTime / 1.6 + aPhase)) : 1.0;
  vOn = on * (1.0 + uFlash);
  vColor = aColor;
  gl_PointSize = aSize * uScale / max(0.001, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = `
uniform float uGain;
varying vec3 vColor;
varying float vOn;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = dot(p, p) * 4.0;
  float a = exp(-d * 4.0);
  if (a < 0.01 || vOn <= 0.0) discard;
  gl_FragColor = vec4(vColor * a * uGain * vOn, 1.0);
}`;

const RAIN_VERT = `
attribute float aEnd;
uniform vec3 uCam, uFall;
uniform float uTime, uBox;
varying float vEnd;
void main() {
  // (each drop's place wraps round the camera in a box, so the rain is always where you are)
  vec3 p = position + uFall * uTime;
  p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
  p -= normalize(uFall) * aEnd * uBox * 0.035;
  vEnd = aEnd;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAIN_FRAG = `
uniform vec3 uColor;
uniform float uFlash;
varying float vEnd;
void main() {
  gl_FragColor = vec4(uColor * (1.0 + uFlash * 2.0), (1.0 - vEnd) * 0.35);
}`;

const BOLT_FRAG = `
uniform float uOn;
void main() {
  gl_FragColor = vec4(vec3(5.0, 6.0, 9.0) * uOn, 1.0);
}`;
const BOLT_VERT = `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const BACKEND = {
  makePoints(group, { pos, col, sz, ph, gain, blink }) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const uniforms = { uTime: { value: 0 }, uScale: { value: 600 }, uBlink: { value: blink ? 1 : 0 }, uFlash: { value: 0 }, uGain: { value: gain } };
    const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, uniforms, geo };
  },
  makeRain({ fall, box }) {
    const uniforms = { uCam: { value: new THREE.Vector3() }, uFall: { value: fall }, uTime: { value: 0 }, uBox: { value: box }, uColor: { value: new THREE.Color(0.55, 0.62, 0.7) }, uFlash: { value: 0 } };
    const material = new THREE.ShaderMaterial({ vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, uniforms, transparent: true, depthWrite: false, fog: false });
    return { material, uniforms };
  },
  makeBolt() {
    const uniforms = { uOn: { value: 0 } };
    const material = new THREE.ShaderMaterial({ vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms, fog: false });
    return { material, uniforms };
  },
};

export function createAreaWeather(group, opts) {
  return createAreaWeatherCore(group, opts, BACKEND);
}
