import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { entryView } from './entryCamera';

const center = new THREE.Vector3(32, -11, 67);
const up = new THREE.Vector3(-0.7, 0.3, 0.8).normalize();
const forward = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)).normalize();

describe('the camera on the way through the air', () => {
  it.each([16 / 9, 16 / 10, 4 / 3, 21 / 9, 3 / 4])('keeps the ship in frame, the horizon level and the eye clear at %f', (aspect) => {
    const camera = new THREE.PerspectiveCamera(56, aspect, 0.06, 45000);
    let widest = 0, closest = 1;
    for (const size of [0.162, 0.36, 0.94, 43.2]) {
      for (const radius of [4, 40, 180]) {
        for (const [shot, lens] of [['wide', 135], ['cloud', 24], ['site', 50]]) {
          for (const k of [0, 0.25, 0.5, 0.75, 1]) {
            const altitude = Math.max(size * 0.6, radius * 0.06);
            const ship = center.clone().addScaledVector(up, radius + altitude);
            const view = entryView({ shot, lens, k }, { ship, up, forward, size, aspect, radius, altitude });
            camera.position.copy(view.target).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(view.quat), view.dist);
            camera.quaternion.copy(view.quat);
            camera.fov = view.fov;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            expect(camera.position.distanceTo(center)).toBeGreaterThan(radius + camera.near);
            expect(camera.position.distanceTo(ship)).toBeGreaterThan(size + camera.near);
            const right = new THREE.Vector3(1, 0, 0).applyQuaternion(view.quat);
            expect(right.dot(up)).toBeCloseTo(0, 8);
            expect(right.dot(forward)).toBeGreaterThanOrEqual(-1e-6);
            const side = new THREE.Vector3().crossVectors(forward, up);
            for (const z of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) for (const y of [-0.25, 0.25]) {
              const pt = ship.clone().addScaledVector(forward, z * size).addScaledVector(side, x * size).addScaledVector(up, y * size).project(camera);
              widest = Math.max(widest, Math.abs(pt.x), Math.abs(pt.y));
              closest = Math.min(closest, pt.z);
            }
          }
        }
      }
    }
    expect(widest).toBeLessThan(0.9);
    expect(closest).toBeGreaterThan(-1);
  });
});
