// The Curve's sun: a star, as every star on the site is one. Its disc is
// the photosphere the universe map's stars wear (lib/three/astraFusion.js:
// granules, faculae, spots, a darkened limb, carried round by
// lib/three/plasmaFlow.js) in this star's own colour, a warm one, and it is
// as bright as that makes it: several times a white wall in its light, so
// the lens (the scene's post chain) is what rounds it off and throws its
// glare. Round it, only the light its limb throws, the same falls the map's
// sun has, fitted to the limb from wherever the eye is. Nothing is drawn
// on: no rays, no lobes, no ring.
//
// SUN_COLOUR: its colour, linear, the key light's too (scene.js lights the hulls by it)
// createSun(parent, { small }) → { update(t, camera), dispose() }

import * as THREE from 'three';
import { ASTRA_CORONA, ASTRA_FUSION, starNoise } from '../../lib/three/astraFusion';
import { PLASMA_FLOW } from '../../lib/three/plasmaFlow';
import { fitCorona, solarSurface } from '../universe/shared/lens';
import { SUN } from './places';

export const SUN_COLOUR = Object.freeze([1.0, 0.86, 0.6]);
// How hot the disc is drawn: astraFusion's own light is near 2 at the disc's middle, and Astra puts a sun's core
// at 8 times a white face in its light (lib/three/filmTone.js's ASTRA.sunCore), which in this scene's unit (a
// white face sends back KEY / π, 0.75) is 6. At 3 the middle is there and the limb, a fifth of it, is still past
// what the picture holds: the whole disc burns out, as a sun does in a frame exposed for what it lights, and what
// is seen of its surface is seen at its edge.
export const HEAT = 3;
const REACH = 4; // how far the limb's light is drawn, in the sun's radii
const FADE = 0.55; // the share of that from which it fades to nothing

const SURFACE_VERT = /* glsl */ `
varying vec3 vPos;
varying vec3 vN;
varying vec3 vView;
void main() {
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const SURFACE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHeat;
uniform vec3 uColour;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vView;
${PLASMA_FLOW}
${ASTRA_FUSION}
void main() {
  vec3 n = normalize(vPos);
  vec3 p = plasmaPoint(n, plasmaTurn(n.y, uTime));
  float foot = max(length(dFdx(p)), length(dFdy(p)));
  float mu = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  // (solar under nought: a star with no map of its own, in its class's colour)
  gl_FragColor = vec4(astraFusion(p, mu, foot, uTime, vec3(13.7, 4.2, 9.1), uColour, -1.0) * uHeat, 1.0);
}`;

// alt: the height over the limb, in the sun's radii (the map's sun's falls: universe/sun.js)
const CORONA_FRAG = /* glsl */ `
uniform vec3 uColour;
varying vec2 vUv;
${ASTRA_CORONA}
void main() {
  vec2 c = (vUv * 2.0 - 1.0) * ${REACH.toFixed(1)};
  float r = length(c);
  if (r < 0.97 || r >= ${REACH.toFixed(1)}) discard;
  vec3 col = astraFlare(0.0, max(0.0, r - 1.0), uColour);
  // (over the disc's last pixels it comes in from nothing, so the limb stays the darkest of the disc)
  col *= smoothstep(0.97, 1.0, r) * (1.0 - smoothstep(${(REACH * FADE).toFixed(2)}, ${REACH.toFixed(1)}, r));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSun(parent, { small = false } = {}) {
  const group = new THREE.Group();
  group.name = 'curve-sun';
  group.position.set(...SUN.at);
  const colour = new THREE.Vector3(...SUN_COLOUR);
  const surfaceMat = new THREE.ShaderMaterial({
    name: 'curve.sun',
    vertexShader: SURFACE_VERT,
    fragmentShader: SURFACE_FRAG,
    uniforms: { uTerrainNoise: { value: starNoise() }, uTime: { value: 0 }, uHeat: { value: HEAT }, uColour: { value: colour } },
    toneMapped: false,
  });
  const surface = solarSurface(SUN.r, small, surfaceMat);
  const coronaMat = new THREE.ShaderMaterial({
    name: 'curve.sunLimb',
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: CORONA_FRAG,
    // (the limb's light is the disc's edge's: a deeper orange than its middle, as a darkened limb is)
    uniforms: { uTerrainNoise: { value: starNoise() }, uColour: { value: new THREE.Vector3(SUN_COLOUR[0], SUN_COLOUR[1] * 0.62, SUN_COLOUR[2] * 0.3) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(SUN.r * REACH * 2, SUN.r * REACH * 2), coronaMat);
  corona.renderOrder = 1;
  group.add(surface, corona);
  parent.add(group);
  return {
    update(t, camera) {
      surfaceMat.uniforms.uTime.value = t;
      if (camera) fitCorona(corona, camera, SUN.r);
    },
    dispose() {
      parent.remove(group);
      surface.geometry.dispose();
      corona.geometry.dispose();
      surfaceMat.dispose();
      coronaMat.dispose();
    },
  };
}
