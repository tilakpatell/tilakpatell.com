// A station's lamps as the light they make at the distance they are seen from: each lamp of its plan (stationPlans.js's
// lamps, stationParts.js's glint) a point by lib/space/apparent.js's law, the same as every far body's: its true
// angle in the lens's pixels, its light the lamp's own brightness over that, so it falls with the square of the
// distance, handed over to the lamp's own box as that grows past a few pixels, and not drawn under the law's cut.
// Nothing is drawn bigger or brighter than the lamp makes it (the owner: “Nothing is drawn to be found”). One
// instanced draw a cut, its instances the stations drawn, as the hull's slots are; a blinking lamp blinks with the
// running lights (its material's uBlink, set by stationLook.js).
//
// glintGeometry(lamps) → BufferGeometry: four corners a lamp (aAt, aCorner, aLight, aR, aBlink)
// glintMaterial() → ShaderMaterial: additive, tested by depth, no depth written; uniforms uHeight, uRes, uBlink
// GLINT_LAW: the law's numbers as the shader reads them (APPARENT's)

import * as THREE from 'three';
import { APPARENT } from '../../../lib/space/apparent';

export const GLINT_LAW = Object.freeze({ hand: APPARENT.hand, cut: APPARENT.cut, most: APPARENT.peak.body, spread: APPARENT.spread, wing: APPARENT.wing });

export function glintGeometry(lamps) {
  const n = lamps.length;
  const at = new Float32Array(n * 4 * 3);
  const corner = new Float32Array(n * 4 * 2);
  const light = new Float32Array(n * 4 * 3);
  const r = new Float32Array(n * 4);
  const blink = new Float32Array(n * 4);
  const index = [];
  const C = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  lamps.forEach((l, i) => {
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k;
      at.set(l.at, v * 3);
      corner.set(C[k], v * 2);
      light.set(l.color, v * 3);
      r[v] = l.r;
      blink[v] = l.blink ? 1 : 0;
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  // (position: where the lamp is, so the geometry's bounds are the lamps')
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aLight', new THREE.BufferAttribute(light, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
  g.setAttribute('aBlink', new THREE.BufferAttribute(blink, 1));
  return g;
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
const VERT = /* glsl */ `
uniform float uHeight;
uniform vec2 uRes;
uniform float uBlink;
attribute vec2 aCorner;
attribute vec3 aLight;
attribute float aR;
attribute float aBlink;
varying vec2 vCorner;
varying vec3 vLight;
varying float vAcross;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  float s = length(m[0].xyz);
  vec4 view = viewMatrix * m * vec4(position, 1.0);
  float d = length(view.xyz);
  float r = aR * s;
  // (apparent.js: its true angle in the lens's pixels, its light over that, a point's peak and its sprite)
  float px = 2.0 * atan(r / max(d, 1e-9)) * projectionMatrix[1][1] * uHeight * 0.5;
  float bright = max(aLight.r, max(aLight.g, aLight.b));
  float flux = bright * 0.7853982 * px * px;
  float peak = min(${f(GLINT_LAW.most)}, flux / ${f(GLINT_LAW.spread)}) * (1.0 - smoothstep(${f(GLINT_LAW.hand[0])}, ${f(GLINT_LAW.hand[1])}, px));
  peak *= aBlink > 0.5 ? uBlink : 1.0;
  if (peak < ${f(GLINT_LAW.cut)}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float across = 2.0 * (${f(GLINT_LAW.wing[0])} + ${f(GLINT_LAW.wing[1])} * sqrt(min(peak, ${f(GLINT_LAW.most)})));
  // (drawn a lamp's breadth toward the eye, so its own box does not hide it)
  view.xyz -= normalize(view.xyz) * min(r * 3.0, d * 0.5);
  vec4 clip = projectionMatrix * view;
  clip.xy += aCorner * across / uRes * clip.w;
  gl_Position = clip;
  vCorner = aCorner;
  vAcross = across;
  vLight = aLight / bright * peak;
}`;
// (the point's spread, starLook.js's two Gaussians: a core and a faint wing, its middle the peak)
const FRAG = /* glsl */ `
varying vec2 vCorner;
varying vec3 vLight;
varying float vAcross;
void main() {
  float rp = length(vCorner) * vAcross * 0.5;
  float g = exp(-rp * rp / 10.0) + 0.13 * exp(-rp * rp / 2.2 / 10.0);
  gl_FragColor = vec4(vLight * g / 1.13, 1.0);
}`;

export function glintMaterial() {
  return new THREE.ShaderMaterial({
    name: 'station-glints',
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uHeight: { value: 1080 }, uRes: { value: new THREE.Vector2(1920, 1080) }, uBlink: { value: 1 } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}
