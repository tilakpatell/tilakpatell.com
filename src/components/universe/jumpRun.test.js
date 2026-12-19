import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DROP, GLIDE, LAUNCH, launchTime } from '../../lib/flight/jump';
import { createJumpRun } from './jumpRun';

const LEN = 0.26; // (the map's ship, shipModels.js's LENGTH)
const ship = { x: 10, y: 2, z: -4, heading: 0, pitch: 0, bank: 0, speed: 3, rate: 0.4 };
const NOSE = [0, 0, -1];

describe('the universe map’s jump: the launch', () => {
  it('flies the ship up its nose, faster and faster, as far as the launch reaches', () => {
    const run = createJumpRun({ length: LEN });
    run.start(ship, NOSE, { pace: 0 });
    expect(run.launching).toBe(true);
    let last = run.step(0);
    expect(last.z).toBeCloseTo(ship.z, 9);
    expect(last.rate).toBe(0); // (no turn left in it: it goes straight)
    const d = launchTime(0);
    for (let t = 0; t < d; t += 1 / 60) {
      const s = run.step(1 / 60);
      expect(s.z).toBeLessThanOrEqual(last.z);
      expect(s.x).toBe(ship.x);
      last = s;
    }
    run.step(1 / 60);
    expect(run.done).toBe(true);
    // (at its end it's gone the launch's reach; past it, on at its last speed, never stopped under the flash)
    const exact = createJumpRun({ length: LEN });
    exact.start(ship, NOSE, { pace: 0 });
    const at = exact.step(d);
    expect(ship.z - at.z).toBeCloseTo(LAUNCH.reach * LEN + ship.speed * d, 6);
    const on = exact.step(0.1);
    expect(at.z - on.z).toBeCloseTo(at.speed * 0.1, 6);
    expect(on.speed).toBeCloseTo(at.speed, 9);
    // (drawn out at the end, and the lens opened a little from behind)
    expect(run.look.stretch).toBeCloseTo(LAUNCH.stretch, 6);
    expect(run.look.fov).toBeCloseTo(LAUNCH.fov.behind, 6);
  });

  it('never slows a ship already going fast into it: the launch is on top of its way', () => {
    const run = createJumpRun({ length: LEN });
    const fast = { ...ship, speed: 300 };
    run.start(fast, NOSE, { pace: 1 });
    let v = fast.speed;
    for (let i = 0; i < 40; i++) {
      const s = run.step(1 / 60);
      expect(s.speed).toBeGreaterThanOrEqual(v);
      v = s.speed;
    }
  });

  it('glides the camera smoothly along entry velocity without pulling backward, and lets it ride along from the seat', () => {
    const run = createJumpRun({ length: LEN });
    run.start(ship, NOSE, { pace: 0 });
    const quat = new THREE.Quaternion();
    const at = (s) => ({ target: new THREE.Vector3(s.x, s.y, s.z), quat, dist: 1.5 });
    const eye = (v) => v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
    const first = eye(run.view(at(run.step(0))));
    let prevZ = first.z;
    let s = null;
    for (let i = 0; i < 60; i++) {
      s = run.step(1 / 60);
      const cur = eye(run.view(at(s)));
      expect(cur.z).toBeLessThanOrEqual(prevZ + 1e-9); // (never pulls backward along +z)
      prevZ = cur.z;
    }
    const end = eye(run.view(at(s)));
    expect(end.z).toBeLessThan(first.z); // (glided forward along entry velocity)
    // (the ship has gone on a long way ahead of the camera)
    expect(new THREE.Vector3(s.x, s.y, s.z).distanceTo(end)).toBeGreaterThan(20);
    // from the seat, the view is the ship's own
    const v = at(s);
    expect(run.view(v, { first: true })).toBe(v);
  });

  it('locks launch quat/fwd on first launch frame and reuses the returned view object', () => {
    const run = createJumpRun({ length: LEN });
    run.start(ship, NOSE, { pace: 0 });
    run.step(0);
    const q0 = new THREE.Quaternion();
    const v0 = run.view({ target: new THREE.Vector3(ship.x, ship.y, ship.z), quat: q0, dist: 2 });
    const refTarget = v0.target;
    const refQuat = v0.quat;
    const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.1);
    run.step(0.1);
    const v1 = run.view({ target: new THREE.Vector3(99, 50, -99), quat: turned, dist: 9 });
    expect(v1).toBe(v0);
    expect(v1.target).toBe(refTarget);
    expect(v1.quat).toBe(refQuat);
    expect(Math.abs(v1.quat.dot(q0))).toBeCloseTo(1, 6);
    expect(v1.dist).toBe(2);
  });

  it('updates look.back live when switching seats mid-drop', () => {
    const run = createJumpRun({ length: LEN });
    run.dropIn(0, { first: false });
    expect(run.look.back).toBeGreaterThan(0);
    run.stepDrop(1 / 60, { first: true });
    expect(run.look.back).toBe(0);
    run.stepDrop(1 / 60, { first: false });
    expect(run.look.back).toBeGreaterThan(0);
  });

  it('draws the model out behind its nose at its true world length, and smoothly zeroes bank and lean', () => {
    const run = createJumpRun({ length: LEN });
    const group = new THREE.Group();
    const banked = { ...ship, heading: 0.25, bank: 0.5, lean: 0.3, rate: 0.4, tipRate: -0.2, rollRate: 0.3 };
    const worldLen = 43.2; // Star Destroyer world length
    run.start(banked, NOSE, { pace: 1, length: worldLen });
    const s0 = run.step(0);
    expect(s0.bank).toBeCloseTo(0.5, 6);
    expect(s0.lean).toBeCloseTo(0.3, 6);
    for (let i = 0; i < 60; i++) run.step(1 / 60);
    const s1 = run.step(0);
    expect(s1.heading).toBeCloseTo(0, 6);
    expect(s1.bank).toBeCloseTo(0, 6);
    expect(s1.lean).toBeCloseTo(0, 6);
    group.position.set(0, 0, 0);
    run.shape(group, NOSE);
    expect(group.scale.z).toBeCloseTo(LAUNCH.stretch, 6);
    expect(group.scale.x).toBeLessThan(1);
    expect(group.position.z).toBeCloseTo(((LAUNCH.stretch - 1) * worldLen) / 2, 6); // (anchored to worldLen, not 0.26)
    run.clear();
    run.shape(group, NOSE);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
  });
});

describe('the universe map’s jump: coming out', () => {
  it('comes in drawn long and snaps forward from back to park, then leaves the model alone', () => {
    const run = createJumpRun({ length: LEN });
    const group = new THREE.Group();
    const worldLen = 0.94;
    run.dropIn(0, { length: worldLen });
    expect(run.dropping).toBe(true);
    expect(run.look.stretch).toBeCloseTo(DROP.stretch, 6);
    expect(run.look.back).toBeCloseTo(DROP.back, 6);
    run.shape(group, NOSE);
    expect(group.scale.z).toBeCloseTo(DROP.stretch, 6);
    expect(group.position.z).toBeCloseTo(((DROP.stretch - 1) * worldLen) / 2 + DROP.back * worldLen, 6);
    for (let t = 0; t <= DROP.time + 0.05; t += 1 / 60) run.stepDrop(1 / 60);
    expect(run.dropping).toBe(false);
    expect(run.look.fov).toBe(0);
    expect(run.look.back).toBe(0);
    run.shape(group, NOSE);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
    group.scale.set(2, 2, 2); // (someone else's scale, after: not touched)
    run.shape(group, NOSE);
    expect(group.scale.x).toBe(2);
  });
});

describe('the universe map’s jump: coming out as the tunnel opens', () => {
  it('stays drawn long till its wait is over, and waits on when the tunnel is held', () => {
    const run = createJumpRun({ length: LEN });
    run.dropIn(0.5);
    run.stepDrop(0.4);
    expect(run.look.stretch).toBeCloseTo(DROP.stretch, 9);
    run.dropAfter(0.3); // (the sky still being made: on for 0.3 s more)
    run.stepDrop(0.25);
    expect(run.look.stretch).toBeCloseTo(DROP.stretch, 9);
    run.stepDrop(0.05 + DROP.time / 2);
    expect(run.look.stretch).toBeLessThan(DROP.stretch);
    expect(run.look.stretch).toBeGreaterThan(1);
    run.stepDrop(DROP.time);
    expect(run.dropping).toBe(false);
    expect(run.look.stretch).toBe(1);
  });
});

describe('the universe map’s jump: out of a crew’s door', () => {
  it('comes out of the far mouth short of its park, at its size, and coasts onto it as the mouth opens', () => {
    const run = createJumpRun({ length: LEN });
    const group = new THREE.Group();
    const at = () => (group.position.set(0, 0, 0), run.shape(group, NOSE), group.position.z);
    run.dropIn(0.3, { glide: true });
    // under the tunnel: held short of its park (behind it, along its nose), never drawn long
    run.stepDrop(0.2);
    expect(at()).toBeCloseTo(GLIDE.back * LEN, 9);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
    expect(run.look.fov).toBeCloseTo(GLIDE.fov, 9);
    // the mouth opening: on toward its park every frame, never past it
    run.stepDrop(0.1);
    let was = at();
    for (let t = 0; t < GLIDE.time; t += 1 / 60) {
      run.stepDrop(1 / 60);
      const z = at();
      expect(z).toBeLessThanOrEqual(was);
      expect(z).toBeGreaterThanOrEqual(0);
      was = z;
    }
    run.stepDrop(0.05);
    expect(run.dropping).toBe(false);
    expect(at()).toBe(0);
    expect(run.look.fov).toBe(0);
  });

  it('from the seat moves no model, only the lens', () => {
    const run = createJumpRun({ length: LEN });
    const group = new THREE.Group();
    run.dropIn(0, { glide: true, first: true });
    run.stepDrop(0.1);
    run.shape(group, NOSE);
    expect(group.position.toArray()).toEqual([0, 0, 0]);
    expect(run.look.fov).toBeGreaterThan(0);
  });
});

describe('the universe map’s jump: coming out when the overlay says', () => {
  it('starts as its way out begins, and a sky made late doesn’t start it again', () => {
    const run = createJumpRun({ length: LEN });
    run.dropIn(5); // (its own guess at the clearing: late, as the scene's is)
    run.stepDrop(0.5);
    expect(run.look.stretch).toBeCloseTo(DROP.stretch, 9);
    run.dropNow(); // (the overlay: out now)
    run.stepDrop(DROP.time / 2);
    const half = run.look.stretch;
    expect(half).toBeLessThan(DROP.stretch);
    run.dropAfter(0.15); // (the map's sky, made after the tunnel let go on its own)
    run.stepDrop(1 / 60);
    expect(run.look.stretch).toBeLessThanOrEqual(half);
    run.stepDrop(DROP.time);
    expect(run.dropping).toBe(false);
    run.dropNow(); // (harmless with none)
    expect(run.dropping).toBe(false);
  });
});
