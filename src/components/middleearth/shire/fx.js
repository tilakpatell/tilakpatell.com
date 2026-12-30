// The Shire's moving light and smoke: Gandalf's fireworks (five kinds, one
// to a colour) and the dragon Merry and Pippin let off, smoke rings, the
// chimneys' smoke, fireflies at night and butterflies by day, and the little
// bursts that say something happened. All soft billboards and simple meshes,
// pooled, nothing downloaded.

import * as THREE from 'three';
import { hot } from '../../../lib/stage3d';
import { FIRE, createParticles } from '../kit';
import { R, SWATCH, createFxCore } from './fxCore';

export { SWATCH };

const SMOKE = [
  [0, 0.75, 0.74, 0.72, 0],
  [0.15, 0.7, 0.69, 0.68, 0.3],
  [1, 0.55, 0.56, 0.6, 0],
];

const emitChimney = (smoke, at) => smoke.emit(at.x + R(0.1), at.y, at.z + R(0.1), R(0.15) + 0.25, 0.7 + Math.random() * 0.3, R(0.15), 4 + Math.random() * 2, 0.35, 1.8);

export function createFx(scene, opts = {}) {
  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0.8 }, uTime: { value: 0 }, uLight: { value: new THREE.Color(0xf4f0e8) } },
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main() { vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uOpacity, uTime;
      uniform vec3 uLight;
      varying vec2 vUv;
      varying vec3 vN;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        float wisp = noise(vec2(vUv.x * 24.0 + uTime * 0.6, vUv.y * 4.0)) * 0.6 + noise(vec2(vUv.x * 60.0 - uTime, vUv.y * 9.0)) * 0.4;
        float edge = pow(abs(vN.z), 0.8);
        float a = uOpacity * edge * (0.45 + 0.55 * wisp);
        gl_FragColor = vec4(uLight * (0.75 + 0.35 * vN.y), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const makeFlies = (flyGeo, flyPos, flySeed) => {
    const flyMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uSize: { value: 14 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
      attribute float aSeed;
      uniform float uTime, uSize;
      varying float vGlow;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.6 + aSeed * 12.0) * 0.9;
        p.y += sin(uTime * 0.9 + aSeed * 7.0) * 0.35;
        p.z += cos(uTime * 0.5 + aSeed * 9.0) * 0.9;
        vGlow = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.2 + aSeed * 30.0), 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * vGlow / -mv.z * 10.0;
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `
      uniform float uOn;
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vec3(2.4, 2.6, 0.9) * a * vGlow * uOn, a * uOn);
      }`,
    });
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    flyGeo.setAttribute('aSeed', new THREE.BufferAttribute(flySeed, 1));
    return { flies: new THREE.Points(flyGeo, flyMat), flyMat };
  };

  return createFxCore(scene, opts, {
    hot,
    FIRE,
    createParticles,
    smokeSpec: { ramp: SMOKE, additive: false, gravity: 0.25, drag: 0.5, swirl: 0.25 },
    makeRingMaterial: () => ringMat.clone(),
    makeFlies,
    emitChimney,
  });
}
