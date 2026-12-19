// ../gorgorothShaders.js on the node renderer: the Eye, its beam and the
// pool it lights, in TSL, their uniforms
// uniform nodes under the GLSL’s names on `material.uniforms` (the pool
// takes the beam’s, the same nodes, as it took the same objects), so
// Gorgoroth’s `.value` writes still land. The tone map and the output
// colour space are the renderer’s own, as the GLSL’s chunks were; a
// ShaderMaterial never took fog.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, dot, length, mix, normalViewGeometry, normalize, positionView, pow, sin, smoothstep, uniform, uv, varying } from 'three/tsl';
import { sauronEyeMaterial } from './fx/sauronEyeNode';

const additive = (side = THREE.FrontSide) =>
  new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

// the Eye itself: ./fx/sauronEyeNode.js
export function eyeMaterial() {
  return sauronEyeMaterial();
}

// the beam: a cone of lit dust from the Eye to the road
export function beamMaterial() {
  const uniforms = {
    uColor: uniform(new THREE.Color(1.5, 0.75, 0.3)),
    uPower: uniform(1),
    uTime: uniform(0),
  };
  const mat = additive(THREE.DoubleSide);
  const vN = varying(normalViewGeometry, 'vN');
  const vV = varying(normalize(positionView.negate()), 'vV');
  const vUv = uv();
  const face = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  const along = mix(0.5, 1, vUv.y).mul(smoothstep(0, 0.06, vUv.y));
  const dust = sin(vUv.y.mul(60).sub(uniforms.uTime.mul(3)).add(vUv.x.mul(12)))
    .mul(0.18)
    .add(0.82);
  mat.colorNode = uniforms.uColor.mul(face).mul(along).mul(dust).mul(uniforms.uPower).mul(0.12);
  mat.uniforms = uniforms;
  return mat;
}

// where the beam lands, sharing the beam's uniforms
export function poolMaterial(uniforms) {
  const mat = additive();
  const d = length(uv().sub(0.5)).mul(2);
  mat.colorNode = uniforms.uColor
    .mul(smoothstep(0.55, 1, d).oneMinus())
    .mul(uniforms.uPower)
    .mul(0.13);
  mat.uniforms = uniforms;
  return mat;
}
