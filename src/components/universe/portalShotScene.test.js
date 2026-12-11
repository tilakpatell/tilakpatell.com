import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPortalShot } from './portalShotScene';
import { DIVE, diveStop } from './portalShot';
import { PULLS } from './pull';

// The framing shot's dive into the Curve Rift's own goo (portalShotScene.js),
// in Node: the camera rushes in after the ship from wherever it was till the
// map's portal fills the view, and says when it's done, for the crossing to
// open inside it. The owner, 2026-12-10: “Why even need a overlay portal for
// Rick and Morty jsut use the map one”.

const rift = PULLS.find((p) => p.id === 'rmportal');
const LIP = 48;
const blend = (a, b, k) => ({ target: a.target.clone().lerp(b.target, k), quat: a.quat.clone().slerp(b.quat, k), dist: a.dist + (b.dist - a.dist) * k });
// a view as the scene's are: the eye `dist` behind its target, looking along its quat
const viewFrom = (eye, look) => {
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(...eye), new THREE.Vector3(...look), new THREE.Vector3(0, 1, 0));
  const quat = new THREE.Quaternion().setFromRotationMatrix(m);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
  return { target: new THREE.Vector3(...eye).addScaledVector(fwd, 5), quat, dist: 5 };
};
const eyeOf = (v) => v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
const lookOf = (v) => new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
const at = () => new THREE.Vector3(...rift.at);

describe('the dive into the Rift’s goo', () => {
  it('rushes in from the chase view, flown in by hand, till the lip is past the corners, then says it’s done', () => {
    const shot = createPortalShot({ parent: new THREE.Group(), blend });
    const step = (dt) => shot.step({ pull: { id: 'rmportal', phase: 'free' }, ship: null, dt, aspect: 16 / 9, fov: 34 });
    step(1 / 60);
    expect(shot.dived).toBe(true); // (no dive: nothing to wait for)
    // (the chase view as the ship went into the goo: off to one side of the middle, looking past it)
    const from = [rift.at[0] + 150, rift.at[1] + 20, rift.at[2] + 60];
    const held = viewFrom(from, [rift.at[0] + 40, rift.at[1], rift.at[2] - 30]);
    shot.through('rmportal', { lip: LIP });
    expect(shot.hides).toBe(true);
    expect(shot.dived).toBe(false);
    expect(eyeOf(shot.dove(held)).distanceTo(new THREE.Vector3(...from))).toBeLessThan(1e-6);
    let was = Infinity;
    let view = held;
    for (let t = 0; t < DIVE.secs + 0.1; t += 1 / 60) {
      step(1 / 60);
      view = shot.dove(view); // (handed what it drew the frame before, as the scene does)
      const d = eyeOf(view).distanceTo(at());
      expect(d).toBeLessThanOrEqual(was + 1e-6);
      was = d;
    }
    expect(shot.dived).toBe(true);
    expect(was).toBeCloseTo(diveStop(LIP, 34, 16 / 9), 3);
    // (looking at the middle by the end)
    const to = at().sub(eyeOf(view)).normalize();
    expect(lookOf(view).dot(to)).toBeGreaterThan(0.9999);
    // (and held there, handed the dive's own view)
    step(1 / 60);
    expect(eyeOf(shot.dove(view)).distanceTo(at())).toBeCloseTo(was, 6);
  });

  it('dives on from the shot when the Rift’s pull had the ship', () => {
    const shot = createPortalShot({ parent: new THREE.Group(), blend, reduced: false });
    shot.through('rmportal');
    expect(shot.hides).toBe(false); // (no shot to hold, no lip to dive into: nothing)
    shot.through('rmportal', { lip: LIP });
    const held = viewFrom([rift.at[0], rift.at[1] + 30, rift.at[2] + 240], rift.at);
    for (let i = 0; i < 60; i++) shot.step({ pull: null, ship: null, dt: 1 / 60 });
    expect(shot.dived).toBe(true);
    expect(eyeOf(shot.dove(held)).distanceTo(at())).toBeLessThan(diveStop(LIP, 34, 16 / 9) + 1e-3);
  });

  it('holds still under reduced motion, and lets go out the far side', () => {
    const still = createPortalShot({ parent: new THREE.Group(), blend, reduced: true });
    still.through('rmportal', { lip: LIP });
    expect(still.dived).toBe(true);
    const held = viewFrom([0, 0, 300], [0, 0, 0]);
    expect(still.dove(held)).toBe(held);
    const shot = createPortalShot({ parent: new THREE.Group(), blend });
    shot.through('rmportal', { lip: LIP });
    shot.drop();
    expect(shot.hides).toBe(false);
    expect(shot.dove(held)).toBe(held);
    expect(shot.dived).toBe(true);
  });
});
