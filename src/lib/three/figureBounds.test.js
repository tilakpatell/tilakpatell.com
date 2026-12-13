import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boundFigure } from './figureBounds';

// a skinned figure under a root scaled as the crew's are (its own units to
// the metre), its mesh hung a little off the root as an armature's is
function figure(scale = 0.01) {
  const hips = new THREE.Bone();
  const geo = new THREE.BoxGeometry(40, 180, 40).translate(0, 90, 0);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.frustumCulled = false;
  const armature = new THREE.Group();
  armature.rotation.x = -Math.PI / 2;
  armature.scale.setScalar(2);
  armature.add(hips, mesh);
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.add(armature);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([hips]));
  return { root, mesh };
}
const worldSphere = (mesh) => {
  mesh.updateWorldMatrix(true, false);
  return mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
};

describe('boundFigure', () => {
  it('gives each skinned mesh a sphere round the whole figure, and lets it be culled', () => {
    const { root, mesh } = figure();
    expect(boundFigure(root, { centre: [0, 90, 0], radius: 500 })).toBe(1);
    expect(mesh.frustumCulled).toBe(true);
    const s = worldSphere(mesh);
    expect(s.center.distanceTo(new THREE.Vector3(0, 0.9, 0))).toBeLessThan(1e-6);
    expect(s.radius).toBeCloseTo(5, 6);
  });

  it('follows the figure wherever it is put, at whatever size', () => {
    const { root, mesh } = figure();
    boundFigure(root, { centre: [0, 90, 0], radius: 500 });
    const holder = new THREE.Group();
    holder.position.set(40, 3, -12);
    holder.rotation.y = 1.1;
    holder.scale.setScalar(3);
    holder.add(root);
    holder.updateMatrixWorld(true);
    const s = worldSphere(mesh);
    expect(s.center.distanceTo(new THREE.Vector3(40, 3 + 0.9 * 3, -12))).toBeLessThan(1e-5);
    expect(s.radius).toBeCloseTo(15, 5);
  });

  it('is seen by a camera looking at it and not by one looking away', () => {
    const { root, mesh } = figure();
    boundFigure(root, { centre: [0, 90, 0], radius: 500 });
    root.position.set(0, 0, -30);
    root.updateMatrixWorld(true);
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    const seen = () => {
      cam.updateMatrixWorld(true);
      return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsObject(mesh);
    };
    expect(seen()).toBe(true);
    cam.rotation.y = Math.PI;
    expect(seen()).toBe(false);
  });

  it('bounds a mesh once: one put on later (another cut) is the only one counted', () => {
    const { root, mesh } = figure();
    boundFigure(root, { centre: [0, 90, 0], radius: 500 });
    const first = mesh.boundingSphere;
    const later = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
    later.frustumCulled = false;
    mesh.parent.add(later);
    expect(boundFigure(root, { centre: [0, 90, 0], radius: 500 })).toBe(1);
    expect(mesh.boundingSphere).toBe(first);
    expect(later.frustumCulled).toBe(true);
  });
});
