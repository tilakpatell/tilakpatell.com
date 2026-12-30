// An area of its own for a space level: shared light lookup, fog scoping and
// lifecycle in ./levelAreaCore.js; WebGL/GLSL sky dome and sea shaders here.

import * as THREE from 'three';
import { createAreaWeather } from './areaWeather';
import { createLevelAreaCore, lookOf } from './levelAreaCore';

export { lookOf };

const DOME_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DOME_FRAG = `
uniform sampler2D uSky;
uniform float uGain, uHas, uFlash, uFull;
uniform vec3 uFog;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float u = atan(d.x, d.z) / 6.2831853 + 0.5;
  float v = uFull > 0.5 ? el / 3.1415927 + 0.5 : clamp(el / 1.5707963, 0.0, 1.0);
  vec3 sky = uHas > 0.5 ? texture2D(uSky, vec2(u, v)).rgb * uGain : uFog;
  vec3 c = uFull > 0.5 ? sky : mix(uFog, sky, smoothstep(0.0, 0.22, v));
  // (lightning lights the clouds from inside)
  c *= 1.0 + uFlash * 2.5;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const SEA_VERT = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SEA_FRAG = `
uniform float uTime, uScale, uDensity, uFlash;
uniform vec3 uDeep, uSea, uFog;
varying vec3 vWorld;
float h(vec2 p) {
  return sin(p.x * 1.7 + uTime * 1.1) * sin(p.y * 1.3 - uTime * 0.8) + 0.5 * sin(p.x * 3.9 - p.y * 2.7 + uTime * 1.9);
}
void main() {
  vec2 p = vWorld.xz * uScale;
  float e = 0.05;
  vec3 n = normalize(vec3(h(p) - h(p + vec2(e, 0.0)), 6.0 * e, h(p) - h(p + vec2(0.0, e))));
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
  vec3 c = mix(uDeep, uSea * (1.0 + uFlash * 3.0), 0.35 + 0.65 * fres);
  float f = 1.0 - exp(-pow(uDensity * dist, 2.0));
  gl_FragColor = vec4(mix(c, uFog, clamp(f, 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}`;

const BACKEND = {
  createAreaWeather,
  makeDome({ sky, fogColor }) {
    const uniforms = { uSky: { value: null }, uGain: { value: sky?.gain ?? 1 }, uHas: { value: 0 }, uFog: { value: fogColor }, uFlash: { value: 0 }, uFull: { value: sky?.full ? 1 : 0 } };
    const material = new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms, side: THREE.DoubleSide, fog: false });
    return { uniforms, material };
  },
  makeSea({ fog, fogColor, needed }) {
    const uniforms = { uFlash: { value: 0 }, uTime: { value: 0 }, uScale: { value: 0.9 }, uDensity: { value: fog?.density ?? 0 }, uDeep: { value: new THREE.Color(fog?.deep ?? '#16262e') }, uSea: { value: new THREE.Color(fog?.sea ?? '#3e525c') }, uFog: { value: fogColor } };
    const material = needed ? new THREE.ShaderMaterial({ vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, uniforms, fog: false }) : null;
    return { uniforms, material };
  },
};

export function createLevelArea(scene, opts) {
  return createLevelAreaCore(scene, opts, BACKEND);
}
