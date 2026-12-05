import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { viewOf } from './viewOf';
import { seen } from '../ai/population';

// a group turned and moved, as the universe's map is under its camera
const space = () => {
  const g = new THREE.Group();
  g.position.set(40, -3, 12);
  g.rotation.y = 1.1;
  g.updateMatrixWorld(true);
  return g;
};
const camera = () => {
  const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 5000);
  c.position.set(5, 2, -8);
  c.lookAt(30, 0, 20);
  c.updateMatrixWorld(true);
  return c;
};

describe('viewOf: what the camera sees, from inside a group', () => {
  it('puts the eye and its way in the group’s own space', () => {
    const g = space();
    const c = camera();
    const v = viewOf(c, g, 800);
    const eye = g.worldToLocal(c.position.clone());
    expect(v.at.x).toBeCloseTo(eye.x, 6);
    expect(v.at.z).toBeCloseTo(eye.z, 6);
    expect(Math.hypot(v.dir.x, v.dir.y, v.dir.z)).toBeCloseTo(1, 6);
    expect(v.tan).toBeCloseTo(Math.tan((25 * Math.PI) / 180), 6);
    expect(v.aspect).toBeCloseTo(16 / 9, 6);
    expect(v.px).toBe(800);
  });

  it('agrees with three’s own frustum about what is in view', () => {
    const g = space();
    const c = camera();
    const v = viewOf(c, g, 800);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    // a point straight ahead, one behind, one well off to the side: in the group's space
    for (const [world, inView] of [
      [new THREE.Vector3(30, 0, 20), true],
      [new THREE.Vector3(-20, 0, -40), false],
      [c.position.clone().add(new THREE.Vector3(60, 0, -1).applyQuaternion(c.quaternion)), false], // (60 to its right, 1 ahead)
    ]) {
      expect(frustum.containsPoint(world)).toBe(inView);
      const local = g.worldToLocal(world.clone());
      expect(seen(local, 0.5, v) > 0).toBe(inView);
    }
  });

  it('is nothing without a perspective camera or pixels', () => {
    expect(viewOf(new THREE.OrthographicCamera(), null, 800)).toBeNull();
    expect(viewOf(camera(), null, 0)).toBeNull();
    expect(viewOf(null, null, 800)).toBeNull();
  });
});
