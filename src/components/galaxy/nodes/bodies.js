// The planets and moons of the galaxy’s star systems (../bodies.js) on the
// node renderer: shared looks catalogue, skin/orbit loading and lifecycle
// live in ../bodiesCore.js; TSL node shaders, atmosphereNodes and Mie rings here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { texture, uniform } from 'three/tsl';
import { shieldFrag, surfaceFrag } from './bodyShaders';
import { createAtmosphere, stepsFor } from '../../../lib/three/atmosphereNodes';
import { createMieRingMaterial } from '../../../astra/space/mieRingNode';
import { loadScan, scanOf } from '../surface/nodes/kit';
import { ORBIT_SKIN } from '../bodySkin';
import { held } from '../surface/nodes/common';
import { FAMILIES, FINE_PX, LOOKS, buildBodyCore, detailScans, lookOf, nearOctaves, pxTall, segmentsFor } from '../bodiesCore';

export { FAMILIES, FINE_PX, LOOKS, detailScans, lookOf, nearOctaves, pxTall, segmentsFor };

const BACKEND = {
  linearBlanks: true,
  u: (value) => uniform(value),
  uArray: (value) => held(value),
  uTex: (value) => texture(value),
  loadScan,
  scanOf,
  makeSphere: (r, ws, hs) => new THREE.SphereGeometry(r, ws, hs),
  makeSurfaceMaterial({ L, painted, orbit, tier, uniforms, defines }) {
    // (unlit, its own light worked out in its colour; neither fogged nor tone mapped, as the GLSL)
    const mat = new MeshBasicNodeMaterial({ fog: false, toneMapped: false });
    mat.colorNode = surfaceFrag(L.family, FAMILIES[L.family].slots, { skin: painted || Boolean(orbit), glow: orbit?.glow ? ORBIT_SKIN.glow : null, fine: Boolean(orbit), hd: Boolean(orbit) && (tier === 'high' || tier === 'ultra'), uniforms, defines });
    mat.uniforms = uniforms;
    mat.defines = defines;
    return mat;
  },
  makeAtmosphere({ r, atmo, moon, small, tier, hs, shared }) {
    return createAtmosphere({ radius: r, top: atmo.top, segments: moon || small ? [48, 32] : [96, 64], steps: tier === 'ultra' ? stepsFor('ultra', 7) : 7, inner: Math.cos(Math.PI / hs), scatter: tier !== 'low', ozone: 1, fill: 0.14, uniforms: shared });
  },
  makeRing(r) {
    // the skin's rings: #3492 anisotropic Mie-scattered ring with analytic planet umbra
    return createMieRingMaterial({ preset: 'dust', planetRadius: r, sunIntensity: 2.2 });
  },
  makeShieldMaterial(shared) {
    const shieldMat = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    shieldMat.uniforms = { uShield: uniform(0), uTime: shared.uTime, uHit: uniform(0), uHitAt: uniform(new THREE.Vector3(0, 1, 0)) };
    shieldMat.colorNode = shieldFrag(shieldMat.uniforms);
    return shieldMat;
  },
};

export function buildBody(look, opts) {
  return buildBodyCore(look, opts, BACKEND);
}
