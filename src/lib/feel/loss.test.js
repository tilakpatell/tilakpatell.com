import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LOSS, lossAt, lossHold, lossSlow, lossView } from './loss.js';
import { feelOf } from './events.js';

// a chase view as both maps make one: the camera behind and above, looking down a little, turned off north
const chase = (dist = 4, yaw = 0.7, pitch = -0.2, roll = 0.3) => ({
  target: new THREE.Vector3(1, 2, 3),
  quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
  dist,
});
const wreck = new THREE.Vector3(1, 1.6, 3.5);
// where a view puts the camera: back along its look by its distance (both maps' applyView)
const eyeOf = (v) => v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);

describe('the loss: the camera lets go of the seat and holds on the wreck', () => {
  it('holds at 1.6 times the chase’s distance, the chase’s way round and its tilt, without its roll', () => {
    const hold = lossHold(chase(4, 0.7, -0.2, 0.3));
    expect(LOSS.reach).toBe(1.6);
    expect(hold.dist).toBeCloseTo(6.4, 9);
    expect(hold.from).toBeCloseTo(4, 9);
    expect(hold.yaw).toBeCloseTo(0.7, 9);
    expect(hold.pitch).toBeCloseTo(-0.2, 9);
  });

  it('pulls back from the chase’s distance to the hold, eased, and is there by the pull’s end', () => {
    const hold = lossHold(chase());
    expect(lossAt(hold, 0).dist).toBeCloseTo(4, 9);
    const mid = lossAt(hold, LOSS.pull / 2).dist;
    expect(mid).toBeGreaterThan(4);
    expect(mid).toBeLessThan(6.4);
    let last = 4;
    for (let t = 0; t <= LOSS.pull; t += 0.05) {
      const d = lossAt(hold, t).dist;
      expect(d).toBeGreaterThanOrEqual(last - 1e-9); // (never swings back in)
      last = d;
    }
    expect(lossAt(hold, LOSS.pull).dist).toBeCloseTo(6.4, 9);
    expect(lossAt(hold, 5).dist).toBeCloseTo(6.4, 9);
  });

  it('drifts slowly round the wreck, at the drift’s rate', () => {
    const hold = lossHold(chase());
    expect(LOSS.drift).toBeGreaterThan(0);
    expect(LOSS.drift).toBeLessThanOrEqual(0.15); // (slow: under 9° a second)
    expect(lossAt(hold, 2).yaw - lossAt(hold, 1).yaw).toBeCloseTo(LOSS.drift, 9);
    expect(lossAt(hold, 0).yaw).toBeCloseTo(0.7, 9);
  });

  it('with motion reduced is a cut: at the hold from the first frame, on the wreck, and still', () => {
    const hold = lossHold(chase(), { reduced: true });
    for (const t of [0, 0.1, 0.6, 3]) {
      const a = lossAt(hold, t);
      expect(a.dist).toBeCloseTo(6.4, 9);
      expect(a.yaw).toBeCloseTo(0.7, 9);
      expect(a.k).toBe(1);
    }
  });

  it('as a view: from the chase’s own picture at the first frame to the wreck at the middle, at the hold', () => {
    const c = chase();
    const hold = lossHold(c);
    const first = lossView(hold, 0, wreck);
    // (no jump: the first frame is the chase’s, its roll levelled)
    expect(first.target.distanceTo(c.target)).toBeLessThan(1e-9);
    expect(first.dist).toBeCloseTo(4, 9);
    const level = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0.7, 0, 'YXZ'));
    expect(first.quat.angleTo(level)).toBeLessThan(1e-6);
    // (then on the wreck, 1.6 times as far off, the camera going round it)
    const later = lossView(hold, 3, wreck);
    expect(later.target.distanceTo(wreck)).toBeLessThan(1e-9);
    expect(eyeOf(later).distanceTo(wreck)).toBeCloseTo(6.4, 6);
    const e = new THREE.Euler().setFromQuaternion(later.quat, 'YXZ');
    expect(e.y).toBeCloseTo(0.7 + LOSS.drift * 3, 6);
    expect(e.x).toBeCloseTo(-0.2, 6);
    expect(e.z).toBeCloseTo(0, 6);
  });

  it('keeps one view record of its own, filled in place, and takes nothing from the chase’s after', () => {
    const c = chase();
    const hold = lossHold(c);
    c.target.set(99, 99, 99);
    c.dist = 50;
    const a = lossView(hold, 0, wreck);
    expect(a.target.x).toBeCloseTo(1, 9);
    expect(lossView(hold, 1, wreck)).toBe(a);
  });

  it('runs the clock at half for 0.6 s, from the table’s row, and not at all with motion reduced', () => {
    expect(lossSlow({})).toEqual({ scale: 0.5, ms: 600 });
    expect(lossSlow({})).toEqual(feelOf('lost', 1, {}).slow);
    expect(lossSlow({ reduced: true })).toEqual({ scale: 1, ms: 0 });
    expect(lossSlow({ pause: 0 })).toEqual({ scale: 1, ms: 0 }); // (the pause turned off takes the slow)
  });
});
