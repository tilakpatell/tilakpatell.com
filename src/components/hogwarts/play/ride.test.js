import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BROOM_FORM, STIRRUP_DROP, makeProp, shaftR, shaftY } from './props';
import { HOLD, RIDING, baseFor, gripAlong, leanFor, pegOf, seatOn, stirrupFor } from './ride';

// a body on Meshy's skeleton as the school's first-years are proportioned (student-a's, measured in
// the world): facing +z, its left +x, stood on y = 0, arms hanging
function body({ k = 1 } = {}) {
  const group = new THREE.Group();
  const bones = {};
  const bone = (name, parent, [x, y, z]) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x * k, y * k, z * k);
    (parent ? bones[parent] : group).add(b);
    bones[name] = b;
  };
  // (Meshy's back chained as its rig has it, named top down: Spine02 the lowest)
  bone('Hips', null, [0, 0.63, 0]);
  bone('Spine02', 'Hips', [0, 0.06, 0]);
  bone('Spine01', 'Spine02', [0, 0.07, 0]);
  bone('Spine', 'Spine01', [0, 0.07, 0]);
  bone('neck', 'Spine', [0, 0.07, 0]);
  bone('Head', 'neck', [0, 0.06, 0]);
  for (const [s, x] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    bone(`${s}Arm`, 'Spine', [x * 0.09, 0.05, 0]);
    bone(`${s}ForeArm`, `${s}Arm`, [0, -0.154, 0]);
    bone(`${s}Hand`, `${s}ForeArm`, [0, -0.153, 0]);
    bone(`${s}UpLeg`, 'Hips', [x * 0.08, -0.03, 0]);
    bone(`${s}Leg`, `${s}UpLeg`, [0, -0.262, 0]);
    bone(`${s}Foot`, `${s}Leg`, [0, -0.219, 0]);
    bone(`${s}ToeBase`, `${s}Foot`, [0, -0.06, 0.09]);
  }
  return { group, bones, bone: (n) => bones[n] ?? null };
}

const HOUSE = { material: (o) => new THREE.MeshLambertMaterial(o) };
// the broom’s seat as play/broom.js makes it: a group, the broom in it with its seat at the origin
function seat({ at = [0, 0, 0], yaw = 0 } = {}) {
  const frame = new THREE.Group();
  frame.position.set(...at);
  frame.rotation.y = yaw;
  const broom = makeProp('broom', { house: HOUSE });
  broom.position.z = -BROOM_FORM.seat;
  frame.add(broom);
  return { frame, broom };
}
const at = (b, frame) => frame.worldToLocal(b.getWorldPosition(new THREE.Vector3()));

describe('the broom’s shape', () => {
  it('a stirrup comes under its peg: straight down as far as the arm goes, swung back above that', () => {
    const peg = pegOf(1, -0.45, 0);
    expect(peg.y).toBeCloseTo(-STIRRUP_DROP);
    expect(stirrupFor(peg)).toEqual({ z: expect.closeTo(-0.45, 6), angle: expect.closeTo(0, 6) });
    // (a peg wanted higher swings back; where it lands is where it was wanted, inside the slide)
    const want = new THREE.Vector3(0.1, -0.2, -0.62);
    const st = stirrupFor(want);
    expect(st.angle).toBeGreaterThan(0.5);
    const got = pegOf(1, st.z, st.angle);
    expect(got.y).toBeCloseTo(-0.2);
    expect(got.z).toBeCloseTo(-0.62);
    // (a peg wanted under the seat, further forward than a trailing arm’s clamp may go: the arm leans forward to it)
    const under = new THREE.Vector3(0.1, -0.26, -0.28);
    const lean = stirrupFor(under);
    expect(lean.angle).toBeLessThan(0);
    expect(pegOf(1, lean.z, lean.angle).distanceTo(under)).toBeLessThan(1e-6);
    // (never slid past the seat or into the brush)
    expect(stirrupFor(new THREE.Vector3(0, -0.29, 2)).z).toBeLessThan(BROOM_FORM.seat);
    expect(stirrupFor(new THREE.Vector3(0, -0.29, -2)).z).toBeGreaterThan(BROOM_FORM.bound);
  });
  it('a grip a reach from the shoulder, on the handle ahead of the seat and short of its end', () => {
    const S = new THREE.Vector3(0.08, 0.24, -0.1);
    const z = gripAlong(S, 0.33);
    expect(z).toBeGreaterThan(BROOM_FORM.seat);
    expect(z).toBeLessThan(BROOM_FORM.tip);
    const g = new THREE.Vector3(0, shaftY(z) + shaftR(z), z);
    expect(g.distanceTo(new THREE.Vector3(0, S.y, S.z))).toBeCloseTo(Math.hypot(0.33, 0) * Math.cos(Math.asin(0.08 / 0.33)), 1);
    // (a shoulder too high to reach down from still gives a grip on the handle)
    expect(gripAlong(new THREE.Vector3(0, 3, 0), 0.3)).toBeLessThanOrEqual(BROOM_FORM.tip);
  });
  it('the lean: forward, more for short arms, never folded flat', () => {
    const short = leanFor({ arm: 0.3, back: 0.26 }, 0.1);
    const long = leanFor({ arm: 0.42, back: 0.3 }, 0.12);
    expect(short).toBeGreaterThan(long);
    expect(long).toBeGreaterThan(0.35);
    expect(short).toBeLessThanOrEqual(1.05);
  });
});

describe('sat on the broom', () => {
  it('sat riding, stood off it, standing up as soon as you begin to get off', () => {
    expect(baseFor(null)).toBe('drive');
    expect(baseFor({ phase: 'ride', parts: RIDING })).toBe('drive');
    expect(baseFor({ phase: 'mount', parts: { ...RIDING, astride: 0 } })).toBe(null);
    expect(baseFor({ phase: 'mount', parts: { ...RIDING, astride: 0.1 } })).toBe('drive');
    expect(baseFor({ phase: 'dismount', parts: { ...RIDING, astride: 0.9 } })).toBe(null);
  });
  it('nothing until the figure has loaded', () => {
    const { frame, broom } = seat();
    const fig = { group: new THREE.Group(), bone: () => null };
    frame.add(fig.group);
    expect(seatOn(fig, { broom })).toBe(null);
  });
  for (const [name, k] of [
    ['a small first-year', 0.87],
    ['a tall one', 1.4],
  ])
    it(`riding, ${name}: hips on the shaft, leant forward, both hands on the handle, the feet on the stirrups`, () => {
      const { frame, broom } = seat({ at: [12, 30, -4], yaw: 0.8 });
      const fig = body({ k });
      frame.add(fig.group);
      const got = seatOn(fig, { broom });
      expect(got.leg).toBeCloseTo(0.481 * k, 3);
      const b = fig.bones;
      // the hips just over the shaft at the seat
      const hips = at(b.Hips, frame);
      expect(hips.y).toBeCloseTo(shaftR(BROOM_FORM.seat) + got.pelvis, 3);
      expect(Math.abs(hips.z)).toBeLessThan(1e-6);
      // leant forward as far as its arms want: the neck that far ahead of the hips, the hands ahead of the shoulders
      const neck = at(b.neck, frame);
      expect(Math.abs(Math.atan2(neck.z - hips.z, neck.y - hips.y) - leanFor(got, hips.y))).toBeLessThan(0.03);
      for (const s of ['Left', 'Right']) {
        const hand = at(b[`${s}Hand`], frame);
        const shoulder = at(b[`${s}Arm`], frame);
        expect(hand.z).toBeGreaterThan(shoulder.z);
        // (each wrist a palm off the handle’s top, over it)
        const z = hand.z + BROOM_FORM.seat;
        expect(hand.y - (shaftY(z) + shaftR(z))).toBeLessThan(got.palm + 0.02);
        expect(hand.y).toBeGreaterThan(0);
        expect(Math.abs(hand.x)).toBeLessThan(0.08 * k);
      }
      // the left ahead of the right
      expect(at(b.LeftHand, frame).z).toBeGreaterThan(at(b.RightHand, frame).z);
      // the feet back on their stirrups, the ankle over each peg, the knees ahead of the hips
      broom.updateMatrixWorld(true);
      broom.userData.parts.stirrups.forEach((pivot, i) => {
        expect(pivot.rotation.x).toBeLessThan(BROOM_FORM.folded);
        const peg = pegOf(i === 0 ? 1 : -1, pivot.position.z, pivot.rotation.x).applyMatrix4(broom.matrixWorld);
        const foot = b[`${i === 0 ? 'Left' : 'Right'}Foot`].getWorldPosition(new THREE.Vector3());
        expect(foot.distanceTo(peg)).toBeLessThan(got.ankle + 0.06);
        // (the feet a little behind the hips, the knees well ahead of them and higher than the feet)
        expect(frame.worldToLocal(foot).z).toBeLessThan(0.02);
        const knee = at(b[`${i === 0 ? 'Left' : 'Right'}Leg`], frame);
        expect(knee.z).toBeGreaterThan(0.1 * k);
        expect(knee.y).toBeGreaterThan(frame.worldToLocal(foot.clone()).y + 0.05);
      });
    });
  it('getting on: stood on the floor under the seat, the right hand on the broom held at your side', () => {
    const { frame, broom } = seat();
    const fig = body();
    frame.add(fig.group);
    // (the broom held at your right, as play/broom.js puts it before it comes under you)
    broom.position.set(-0.2, 0, 0.15);
    broom.rotation.set(-0.2, 0, 0);
    const ground = 0.55;
    seatOn(fig, { broom, ride: { phase: 'mount', parts: { held: 1, under: 0, astride: 0, lift: 0, crouch: 0, left: 0, right: 1 }, ground } });
    expect(fig.group.position.y).toBeCloseTo(-ground);
    broom.updateMatrixWorld(true);
    const grip = new THREE.Vector3(-0.008, shaftY(HOLD) + shaftR(HOLD) + 0.006, HOLD).applyMatrix4(broom.matrixWorld);
    const hand = fig.bones.RightHand.getWorldPosition(new THREE.Vector3());
    expect(hand.distanceTo(grip)).toBeLessThan(0.07);
    // the stirrups still folded along the shaft
    for (const pivot of broom.userData.parts.stirrups) expect(pivot.rotation.x).toBeCloseTo(BROOM_FORM.folded);
  });
});
