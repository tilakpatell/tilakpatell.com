// One black hole, drawn once: the Maw's (deepspace.js) and the generated
// universe's supermassive ones (things/gargantuans.js) are the same drawing
// at their own sizes. A shadow of pure black; a thin hard ring of light at
// its edge with the far side of the disk bent up over it and under it, on a
// plate that faces the camera; the accretion disk, swirling, hot inside and
// brighter where it comes toward you; and two faint jets along its axis.
// The shaders are deepspaceShaders.js's, each taking its sizes as uniforms.
//
// blackHoleParts({ r, disk, uTime, segments, fade, jet }) → { parts, tilt, aim(), lit, shadow }
//   r: the shadow's radius; disk: the disk's outer edge; uTime: the shared
//   clock's uniform ({ value }); segments: the disk's, round; jet: how long
//   each jet is, in shadows (HOLE.jet; a quasar's are its own);
//   fade: its light can be faded by `material.blendAlpha` (a constant
//   blend, so the shaders need no opacity of their own), for one faded in
//   as it's come up on; without, plain additive, as the Maw has always been
//   parts: [{ geometry, material, order, tilted }], each for the caller to
//   make a mesh of (it owns them), `tilted` the ones that go on `tilt`;
//   tilt: an empty group to turn so its +y is the disk's normal; aim():
//   tells the plate which way that is, once the tilt is set (its Euler
//   turn, in the frame the untilted parts sit in); lit: the materials
//   `fade` fades; shadow: the black sphere's

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DISK_FRAG, DISK_VERT, JET_FRAG, JET_VERT, PHOTON_FRAG, PHOTON_VERT } from './deepspaceShaders';

const PI = Math.PI;
export const HOLE = Object.freeze({ plate: 2.6, inner: 1.6, jet: 13 }); // in shadows: how far the plate's light reaches, where the disk starts, how long a jet is

export function blackHoleParts({ r, disk, uTime, segments = 192, fade = false, jet: reach = HOLE.jet }) {
  const additive = fade
    ? { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneFactor, blendAlpha: 0 }
    : { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const shader = (vert, frag, uniforms, opts = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uTime, ...uniforms }, ...opts });
  const tilt = new THREE.Group();
  const diskN = new THREE.Vector3(0, 1, 0);
  const inner = r * HOLE.inner;
  const len = r * reach;
  const base = r * 0.9;
  const jet = new THREE.CylinderGeometry(r * 1.5, r * 0.2, len, 20, 1, true).translate(0, base + len / 2, 0);
  const jets = mergeGeometries([jet, jet.clone().rotateX(PI)]);
  jet.dispose();
  const shadow = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const plate = shader(PHOTON_VERT, PHOTON_FRAG, { uR: { value: r }, uDiskN: { value: diskN }, uReach: { value: HOLE.plate } }, additive);
  const swirl = shader(DISK_VERT, DISK_FRAG, { uInner: { value: inner }, uOuter: { value: disk } }, { ...additive, side: THREE.DoubleSide });
  const beam = shader(JET_VERT, JET_FRAG, { uBase: { value: base }, uLen: { value: len }, uShadow: { value: r } }, { ...additive, side: THREE.DoubleSide });
  return {
    parts: [
      { geometry: new THREE.SphereGeometry(r, 48, 32), material: shadow, order: 0, tilted: false },
      { geometry: new THREE.PlaneGeometry(r * HOLE.plate * 2, r * HOLE.plate * 2), material: plate, order: 2, tilted: false },
      { geometry: new THREE.RingGeometry(inner, disk, segments, 1).rotateX(-PI / 2), material: swirl, order: 1, tilted: true },
      { geometry: jets, material: beam, order: 1, tilted: true },
    ],
    tilt,
    aim: () => diskN.set(0, 1, 0).applyEuler(tilt.rotation),
    lit: [plate, swirl, beam], // (what `fade` fades)
    shadow,
  };
}
