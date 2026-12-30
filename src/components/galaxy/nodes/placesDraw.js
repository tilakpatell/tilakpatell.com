// The places to find (../placesDraw.js) on the node renderer: shared solid
// geometry and glow data core in ../placesDrawCore.js; instanced sprite
// PointsNodeMaterial glow cloud here.

import * as THREE from 'three';
import { MeshStandardNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { attribute, clamp, float, length, max, positionView, screenDPR, select, sin, smoothstep, uniform, uv } from 'three/tsl';
import { createPlacesCore } from '../placesDrawCore';

function glowMaterial() {
  const u = { uTime: uniform(0), uScale: uniform(600) }; // uScale: half the picture’s height in pixels, over the tangent of half the view
  const mat = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, sizeAttenuation: false });
  const aSize = attribute('aSize', 'float');
  const aPhase = attribute('aPhase', 'float');
  const aKind = attribute('aKind', 'float'); // 0: steady, 1: a blink, 2: a slow breathing
  mat.positionNode = attribute('aAt', 'vec3');
  const pulse = select(aKind.greaterThan(1.5), sin(u.uTime.mul(0.7).add(aPhase)).mul(0.3).add(0.7), select(aKind.greaterThan(0.5), smoothstep(0.55, 0.75, sin(u.uTime.mul(3.2).add(aPhase))), float(1)));
  const vAlpha = pulse.toVarying('vAlpha');
  const vColor = attribute('aColor', 'vec3').toVarying('vColor');
  // gl_PointSize, in the drawing buffer’s pixels (three’s sprite multiplies by the DPR again)
  const px = aSize.mul(u.uScale).div(max(1, positionView.z.negate()));
  mat.sizeNode = select(positionView.z.greaterThan(-0.5), float(0), clamp(px, 2, 160)).div(screenDPR);
  const r = length(uv().sub(0.5)).mul(2);
  const a = r.oneMinus().mul(r.oneMinus());
  mat.colorNode = vColor.mul(a).mul(vAlpha);
  mat.opacityNode = a.mul(vAlpha);
  mat.maskNode = r.lessThanEqual(1);
  mat.uniforms = u;
  return mat;
}

const BACKEND = {
  StandardMat: MeshStandardNodeMaterial,
  makeCloud({ m, position, aColor, aSize, aPhase, aKind }) {
    // (a glow a sprite, instanced: the quad three’s Sprite has, each glow’s
    // own attributes stepped once a sprite)
    const cloud = new THREE.InstancedBufferGeometry();
    cloud.setIndex([0, 1, 2, 0, 2, 3]);
    cloud.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    cloud.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    cloud.setAttribute('aAt', new THREE.InstancedBufferAttribute(position, 3));
    cloud.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColor, 3));
    cloud.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 1));
    cloud.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhase, 1));
    cloud.setAttribute('aKind', new THREE.InstancedBufferAttribute(aKind, 1));
    cloud.instanceCount = m;
    const cloudMat = glowMaterial();
    const points = new THREE.Sprite(cloudMat);
    points.geometry = cloud;
    points.count = m;
    return { cloud, cloudMat, points };
  },
};

export function createPlaces(opts) {
  return createPlacesCore(opts, BACKEND);
}
