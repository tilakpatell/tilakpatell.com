// The Curve’s sun has a hot centre, a drawn limb and slow prominences.
// The shader keeps its corona local to the star; scene.js lights the hulls.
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
  vec2 p = vUv * ${HALO.toFixed(1)};
  float r = length(p);
  float w = max(fwidth(r), 0.001);
  float a = atan(p.y, p.x + 0.00001);
  float phase = uTime * 0.17;
  float prominence = 0.04 + 0.11 * pow(0.5 + 0.5 * sin(a * 7. + sin(3. * a + phase)), 3.);
  float edge = 1. + prominence * (0.72 + 0.28 * sin(a * 11. - phase));
  float disc = 1. - smoothstep(1. - w, 1. + w, r);
  float corona = 1. - smoothstep(edge - w, edge + w, r);
  float limb = smoothstep(0.79, 1., r);
  float band = sin(p.y * 15. + 2.3 * sin(p.x * 2.2 + phase) - phase);
  vec3 face = mix(uHeart, uRim, limb * 0.62 + smoothstep(0.62, 0.82, band) * 0.08);
  float halo = exp(-max(0., r - 1.) * 2.8) * (1. - smoothstep(2.3, 3.2, r));
  float alpha = max(disc, max(0.78 * corona, 0.30 * halo));
  gl_FragColor = vec4(mix(uRim, face, disc), alpha);
  #include <colorspace_fragment>
}`;

export function createSun(parent) {
  const geo = new THREE.PlaneGeometry(SUN.r * HALO * 2, SUN.r * HALO * 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uHeart: { value: new THREE.Color('#fff9c8') }, uRim: { value: new THREE.Color('#f7bb56') }, uTime: { value: 0 } },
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
