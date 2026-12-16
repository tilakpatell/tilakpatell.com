import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { groundDepthOf, metresOf, pointOf } from './hostShade';

// (src/astra/depthplanes.js's windowDepth, as #3141 writes it)
const windowDepth = ([near, far], z) => Math.min(1, Math.max(0, (far / (far - near)) * (1 - near / Math.max(z, near))));

describe('metres from Astra’s depth', () => {
  it('undoes the depth Astra writes, near to far', () => {
    const planes = [0.05, 30000];
    for (const z of [0.05, 0.3, 2, 16, 160, 2400, 29000]) expect(metresOf(planes, windowDepth(planes, z)) / z).toBeCloseTo(1, 4);
  });
  it('holds at the planes and past them', () => {
    expect(metresOf([0.05, 30000], 0)).toBeCloseTo(0.05, 9);
    expect(metresOf([0.05, 30000], 1)).toBeCloseTo(30000, 3);
  });
});

describe('the world point at that depth', () => {
  it('is where the camera sees a point at that distance', () => {
    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 30000);
    camera.position.set(12, 40, -7);
    camera.lookAt(80, 0, 120);
    camera.updateMatrixWorld();
    const target = new THREE.Vector3(55, 2, 90);
    const ndc = target.clone().project(camera);
    const z = -target.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const p = pointOf({ ndc: [ndc.x, ndc.y], z, projectionInverse: camera.projectionMatrixInverse.elements, world: camera.matrixWorld.elements });
    p.forEach((v, i) => expect(v).toBeCloseTo(target.getComponent(i), 3));
  });
});

describe('Astra’s ground depth as the hook is handed it', () => {
  const texture = { isDepthTexture: true };
  it('is shaded on when Astra gives its ground’s depth, planes and size', () => {
    expect(groundDepthOf({ groundDepth: { texture, planes: [0.05, 30000], size: [3840, 2160] } })).toEqual({ texture, planes: [0.05, 30000], size: [3840, 2160] });
  });
  it('leaves the leaf receiver in place when there is none, or it is not whole', () => {
    for (const frame of [undefined, {}, { groundDepth: null }, { groundDepth: { planes: [0.05, 30000], size: [1, 1] } }, { groundDepth: { texture, planes: [0, 30000], size: [1, 1] } }, { groundDepth: { texture, planes: [5, 1], size: [1, 1] } }, { groundDepth: { texture, planes: [0.05, 30000], size: [0, 1080] } }]) expect(groundDepthOf(frame)).toBeNull();
  });
});
