// The Curve's sun, as the show draws one: a flat yellow-green disc, a rim a
// shade greener, a soft halo round it fading to nothing. A card turned to
// the camera; the light it gives is the scene's (scene.js).
//
// createSun(parent) → { update(t, camera), dispose() }

import * as THREE from 'three';
import { SUN } from './places';

const HALO = 3.2; // the card's half-width, in the sun's radii

const VERT = 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
uniform vec3 uHeart;
uniform vec3 uRim;
uniform float uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv) * ${HALO.toFixed(1)};
  float w = fwidth(r);
  float disc = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
  float rim = smoothstep(0.86 - w, 0.86 + w, r) * disc;
  float halo = (1.0 - smoothstep(1.0, ${HALO.toFixed(1)}, r)) * 0.35 * (0.9 + 0.1 * sin(uTime * 0.8));
  vec3 col = mix(uHeart, uRim, rim);
  float a = max(disc, halo * halo);
  gl_FragColor = vec4(mix(uRim, col, disc), a);
  #include <colorspace_fragment>
}`;

export function createSun(parent) {
  const geo = new THREE.PlaneGeometry(SUN.r * HALO * 2, SUN.r * HALO * 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uHeart: { value: new THREE.Color('#f4ffc8') }, uRim: { value: new THREE.Color('#b6f04a') }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const card = new THREE.Mesh(geo, mat);
  card.name = 'curve-sun';
  card.position.set(...SUN.at);
  parent.add(card);
  return {
    update(t, camera) {
      card.quaternion.copy(camera.quaternion);
      mat.uniforms.uTime.value = t;
    },
    dispose() {
      parent.remove(card);
      geo.dispose();
      mat.dispose();
    },
  };
}
