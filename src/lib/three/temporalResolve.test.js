import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CUT_TURN, cuts, jittered, reprojection } from './temporalResolve';

// a camera at `pos` looking at `at`, its matrices up to date
const cam = (pos, at) => {
  const c = new THREE.PerspectiveCamera(40, 16 / 9, 0.08, 45000);
  c.position.set(...pos);
  c.lookAt(new THREE.Vector3(...at));
  c.updateMatrixWorld();
  c.updateProjectionMatrix();
  return c;
};
const vp = (c) => new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
// a world point as the shader finds it: in the camera's view space now
const inView = (c, p) => p.clone().applyMatrix4(c.matrixWorldInverse);
const ndcOf = (clip) => [clip.x / clip.w, clip.y / clip.w];
const clipOf = (m, v) => new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(m);

describe('the temporal resolve’s reprojection', () => {
  it('finds a still point where the camera saw it last frame', () => {
    const before = cam([0, 2, 10], [0, 0, 0]);
    const now = cam([1.5, 2.2, 9.6], [0.2, 0, 0]);
    const p = new THREE.Vector3(0.7, 0.4, -1.3);
    const { toPrev } = reprojection({ camera: now, prevViewProjection: vp(before) });
    const got = ndcOf(clipOf(toPrev, inView(now, p)));
    const want = p.clone().project(before);
    expect(got[0]).toBeCloseTo(want.x, 9);
    expect(got[1]).toBeCloseTo(want.y, 9);
  });

  it('keeps a point on a followed ship where it was on the frame, as the ship and the camera fly on together, far out on the map', () => {
    const ship = new THREE.Object3D();
    ship.position.set(12000, -300, 8000);
    ship.updateMatrixWorld();
    const prev = ship.matrixWorld.clone();
    const eye = new THREE.Vector3(30, 12, 40);
    const before = cam(ship.position.clone().add(eye).toArray(), ship.position.toArray());
    // a frame on: the ship 40 units on and turned a little, the camera following
    ship.position.add(new THREE.Vector3(40, 0, -10));
    ship.rotation.y = 0.01;
    ship.updateMatrixWorld();
    const now = cam(ship.position.clone().add(eye.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.01)).toArray(), ship.position.toArray());
    const onHull = new THREE.Vector3(3, 1, -5); // (in the ship's own frame)
    const p = onHull.clone().applyMatrix4(ship.matrixWorld);
    const { toPrevAnchor, toPrev, toLocal } = reprojection({ camera: now, prevViewProjection: vp(before), anchor: { now: ship.matrixWorld, prev } });
    const v = inView(now, p);
    const was = onHull.clone().applyMatrix4(prev).project(before);
    const got = ndcOf(clipOf(toPrevAnchor, v));
    expect(got[0]).toBeCloseTo(was.x, 5);
    expect(got[1]).toBeCloseTo(was.y, 5);
    // (by the camera alone the hull would seem to have moved: its history lost)
    const still = ndcOf(clipOf(toPrev, v));
    expect(Math.hypot(still[0] - was.x, still[1] - was.y)).toBeGreaterThan(0.05);
    // (and the point is found in the ship's own frame, for its bounds)
    const local = clipOf(toLocal, v);
    expect(local.x).toBeCloseTo(3, 5);
    expect(local.z).toBeCloseTo(-5, 5);
  });
});

describe('the scene’s pass, jittered', () => {
  it('draws with the offset in the projection and puts the projection back after', () => {
    const camera = cam([0, 0, 5], [0, 0, 0]);
    const before = camera.projectionMatrix.clone();
    let seen = null;
    const pass = { camera, render: () => (seen = camera.projectionMatrix.clone()) };
    const resolve = { enabled: true, jitter: () => [0.25, -0.5] };
    jittered(pass, resolve).render(null, null, { width: 200, height: 100 });
    expect(seen.elements[8]).toBeCloseTo(before.elements[8] - (2 * 0.25) / 200, 12);
    expect(seen.elements[9]).toBeCloseTo(before.elements[9] + (2 * 0.5) / 100, 12);
    expect(camera.projectionMatrix.equals(before)).toBe(true);
    // (off: drawn as ever)
    resolve.enabled = false;
    pass.render(null, null, { width: 200, height: 100 });
    expect(seen.equals(before)).toBe(true);
  });
});

describe('a cut', () => {
  it('is a camera turned further in one frame than flight turns it', () => {
    const q = (deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180);
    expect(cuts(q(0), q(5))).toBe(false); // (a quick turn at 30 fps)
    expect(cuts(q(0), q(35))).toBe(true);
    expect(cuts(q(10), q(170))).toBe(true);
    expect(CUT_TURN).toBeCloseTo((20 * Math.PI) / 180);
  });
});
