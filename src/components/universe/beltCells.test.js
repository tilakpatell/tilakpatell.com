import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBelt } from './belt';
import { HOME_BAND } from './layout';
import { HOME_SPREAD } from './scale';
import { FOV } from './flight';

const matrix = new THREE.Matrix4();

function projection(eye, look) {
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.08, 45000);
  camera.position.fromArray(eye);
  camera.lookAt(...look);
  camera.updateMatrixWorld();
  return new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

function drawn(group) {
  const centres = new Set();
  for (const mesh of group.children) {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      if (matrix.elements[0] || matrix.elements[1] || matrix.elements[2]) centres.add(matrix.elements.slice(12, 15).join(','));
    }
  }
  return centres;
}

describe('the belt visible from the ship', () => {
  it('submits only the arcs ahead without dropping any potentially visible rock', () => {
    const { group, rocks, update } = createBelt({ count: Math.round(3200 * HOME_SPREAD) });
    const parent = new THREE.Group();
    parent.add(group);
    parent.rotation.y = 0.12;
    // (an eye in the ring, along it, a little above: the view the home belt's pose gave before the poses moved to the
    // main belt)
    const ring = (HOME_BAND.inner + HOME_BAND.outer) / 2;
    const a = 2.2;
    const look = [ring * Math.cos(a), 0, ring * Math.sin(a)];
    const eye = [look[0] + 6 * Math.sin(a), 2, look[2] - 6 * Math.cos(a)];
    const view = projection(eye, look);
    update(32, view);
    const seen = drawn(group);
    expect(seen.size).toBeLessThan(rocks.length / 2);
    expect(group.children).toHaveLength(4);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view, group.matrixWorld));
    for (const r of rocks) {
      const shape = group.children[r.shape].geometry.boundingSphere;
      const sphere = new THREE.Sphere(new THREE.Vector3(r.x, r.y, r.z), (shape.radius + shape.center.length()) * Math.max(r.sx, r.sy, r.sz));
      if (frustum.intersectsSphere(sphere)) expect(seen.has([r.x, r.y, r.z].map(Math.fround).join(','))).toBe(true);
    }
    const versions = group.children.map((m) => [m.instanceMatrix.version, m.instanceColor.version]);
    update(32, view);
    expect(group.children.map((m) => [m.instanceMatrix.version, m.instanceColor.version])).toEqual(versions);
  });

  it('remembers hits in a culled arc when it comes back, and restores a respawn to its own slot', () => {
    const { group, rocks, update, hide, show } = createBelt({ count: 200 });
    const all = drawn(group);
    const view = projection([0, 0, HOME_BAND.outer + 200], [0, 0, HOME_BAND.outer + 400]);
    update(0, view);
    expect(drawn(group).size).toBe(0);
    hide(12);
    update(0);
    const where = [rocks[12].x, rocks[12].y, rocks[12].z].map(Math.fround).join(',');
    expect(drawn(group).has(where)).toBe(false);
    expect(drawn(group).size).toBe(all.size - 1);
    show(12);
    expect(drawn(group)).toEqual(all);
  });

  it('coalesces coarse update ranges into one min-max range per batch and keeps un-uploaded edits', () => {
    const { group, rocks, update, hide, show, beginBatch, endBatch } = createBelt({ count: 200 });
    update(0);
    for (const m of group.children) m.instanceMatrix.clearUpdateRanges();
    const half = Math.floor(rocks.length / 2);
    beginBatch();
    for (let i = 0; i < half; i++) hide(i);
    for (const m of group.children) expect(m.instanceMatrix.updateRanges).toHaveLength(0);
    endBatch();
    const batched = group.children.filter((m) => m.instanceMatrix.updateRanges.length > 0);
    expect(batched.length).toBeGreaterThan(0);
    for (const m of batched) expect(m.instanceMatrix.updateRanges).toHaveLength(1);
    const targetShape = rocks[0].shape;
    const sameShape = rocks.map((r, i) => (r.shape === targetShape ? i : -1)).filter((i) => i >= 0);
    expect(sameShape.length).toBeGreaterThanOrEqual(2);
    const targetMesh = group.children[targetShape];
    targetMesh.instanceMatrix.clearUpdateRanges();
    show(sameShape[0]);
    hide(sameShape[sameShape.length - 1]);
    expect(targetMesh.instanceMatrix.updateRanges).toHaveLength(1);
  });
});
