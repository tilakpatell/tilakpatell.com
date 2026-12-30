// The planets and moons of the galaxy's star systems (WebGL/GLSL backend
// over ./bodiesCore.js). Shared looks catalogue, skin/orbit loading and
// lifecycle live in ./bodiesCore.js; GLSL shaders and atmosphere shell here.

import * as THREE from 'three';
import { astraFragment, astraOrbit, giantOf } from './astraOrbit';
import { sphereGeometry } from '../../lib/three/sphere';
import { SHIELD_FRAG, SHIELD_VERT, SURFACE_VERT, surfaceFrag } from './bodyShaders';
import { createAtmosphere, stepsFor } from '../../lib/three/atmosphere';
import { loadScan, scanOf } from './surface/kit';
import { ORBIT_SKIN } from './bodySkin';
import { FAMILIES, FINE_PX, LOOKS, buildBodyCore, detailScans, lookOf, nearOctaves, pxTall, segmentsFor } from './bodiesCore';

export { FAMILIES, FINE_PX, LOOKS, detailScans, lookOf, nearOctaves, pxTall, segmentsFor };

const BACKEND = {
  linearBlanks: false,
  u: (value) => ({ value }),
  uArray: (value) => ({ value }),
  uTex: (value) => ({ value }),
  loadScan,
  scanOf,
  makeSphere: sphereGeometry,
  makeAirField: (L, tier, uniforms, load) => (L.astra ? astraOrbit(L.astra, tier, uniforms, load) : null),
  makeSurfaceMaterial({ L, painted, orbit, tier, uniforms, defines, airField }) {
    const frag = surfaceFrag(L.family, FAMILIES[L.family].slots, { skin: painted || Boolean(orbit), glow: orbit?.glow ? ORBIT_SKIN.glow : null, fine: Boolean(orbit), hd: Boolean(orbit) && (tier === 'high' || tier === 'ultra') });
    return new THREE.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: airField ? astraFragment(frag, giantOf(L.astra)) : frag, uniforms, defines });
  },
  makeAtmosphere({ r, atmo, moon, small, tier, hs, shared }) {
    return createAtmosphere({ radius: r, top: atmo.top, segments: moon || small ? [48, 32] : [96, 64], steps: tier === 'ultra' ? stepsFor('ultra', 7) : 7, inner: Math.cos(Math.PI / hs), scatter: tier !== 'low', uniforms: shared });
  },
  makeRing() {
    return { material: new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(0.9, 0.9, 0.9) }) };
  },
  makeShieldMaterial(shared) {
    return new THREE.ShaderMaterial({ vertexShader: SHIELD_VERT, fragmentShader: SHIELD_FRAG, uniforms: { uShield: { value: 0 }, uTime: shared.uTime, uHit: { value: 0 }, uHitAt: { value: new THREE.Vector3(0, 1, 0) } }, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  },
};

export function buildBody(look, opts) {
  return buildBodyCore(look, opts, BACKEND);
}
