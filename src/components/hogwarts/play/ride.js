// Sitting a figure on a broom, properly (the design’s §4.6): astride the
// shaft, leant forward as far as the arms need to reach the handle, both
// hands on it with the left ahead of the right, the feet back on the
// stirrups (which slide along the shaft and swing down to wherever the feet
// are), the head kept up to see where it’s going. It goes over whatever clip
// the figure is on ('drive': sat, the hands out), each frame after its
// animator has posed it: lib/three/ik.js’s two-bone reach on Meshy’s
// skeleton, every target measured off the body it is given, so the smallest
// first-year and the tallest each sit as they should. Getting on and off
// (rules/ride.js’s partsOf, play/broom.js’s stage) blends it from standing
// by the broom to riding it: the hips from the ground’s stance to the seat,
// the feet from the floor to the stirrups, the hands onto the broom as it
// comes to them.
//
// The seat’s frame is the parent of the figure’s group (play/you.js’s, put
// where the broom’s seat is; play/others.js’s, the broom’s own). Its origin
// is on the shaft’s line at the seat, +z the handle’s way, +x the rider’s
// left, y up. The broom (play/props.js’s, its stirrups its parts) may be
// anywhere in it, as it is while you get on.
//
//   RIDING → the parts of one sat riding (rules/ride.js’s partsOf)
//   HELD → where the broom is in the seat’s frame, held at your right side: { at, tilt }; HOLD the grip along it
//   baseFor(ride) → the clip under the pose: 'drive' sat, null stood
//   seatOn(fig, { broom, ride }) → the body it measured ({ arm, leg, back, hips (stood), … }),
//     null until the figure has loaded. ride: { phase, parts, ground (m from the seat down to
//     the floor) }, or null for riding
//   leanFor(body, hipY) → radians forward from upright: shoulders a little over half an arm above the handle
//   gripAlong(shoulder, reach, x) → z along the shaft (the broom’s frame) of a grip `reach` from the shoulder
//   stirrupFor(peg) → { z, angle }: where a stirrup’s clamp slides to and how far it swings from
//     folded, for its peg to be at `peg` or as near as it can (the broom’s frame)
//   pegOf(side, z, angle) → where that peg is (side 1 the left)
//   bodyOf(fig) → the body measured (its bones by name, `spine` lowest first, limb lengths), null till loaded

import * as THREE from 'three';
import { aimBone, reach, rotateWorld } from '../../../lib/three/ik';
import { BROOM_FORM, STIRRUP_DROP, shaftR, shaftY } from './props';

const F = BROOM_FORM;
export const RIDING = Object.freeze({ held: 1, under: 1, astride: 1, lift: 1, crouch: 0, left: 1, right: 1 });
// (held by the shaft at your right side, the handle a little up, the hand just ahead of where you sit)
export const HELD = Object.freeze({ at: [-0.2, 0, 0.15], tilt: -0.2 });
export const HOLD = -0.15;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const top = (z) => shaftY(z) + shaftR(z);

// sat as soon as you begin to sit, getting on; stood as soon as you begin to stand, getting off
export function baseFor(ride) {
  if (!ride) return 'drive';
  const a = ride.parts?.astride ?? 1;
  return ride.phase === 'dismount' ? (a >= 1 ? 'drive' : null) : a > 0 ? 'drive' : null;
}

export function leanFor({ arm, back }, hipY, gripY = 0.04) {
  return clamp(Math.acos(clamp((0.55 * arm + gripY - hipY) / (back * 0.95), -1, 1)), 0.35, 1.05);
}

// (solved along the shaft, its lift toward the handle and all; a shoulder too high to reach down
// from takes the nearest it can, the arm straight)
export function gripAlong(S, R, x = 0) {
  let z = S.z + R * 0.7;
  for (let i = 0; i < 4; i++) {
    const dy = S.y - top(z);
    const dx = S.x - x;
    z = S.z + Math.sqrt(Math.max(R * R - dx * dx - dy * dy, (0.2 * R) ** 2));
  }
  return clamp(z, F.seat + 0.18, F.tip - 0.06);
}

// a clamp slides between the brush’s binding and the seat; the arm swings from straight down by as
// much as the peg is short of the arm’s full drop, trailing back from a clamp ahead of the peg, or,
// where no clamp can be that far forward (a short leg’s foot under the seat), leaning forward to it
const SLIDE = [F.bound + 0.09, F.seat - 0.035];
export function stirrupFor(peg) {
  const swing = Math.acos(clamp(-peg.y / STIRRUP_DROP, 0, 1));
  const run = STIRRUP_DROP * Math.sin(swing);
  if (peg.z + run <= SLIDE[1]) return { z: clamp(peg.z + run, SLIDE[0], SLIDE[1]), angle: swing };
  return { z: clamp(peg.z - run, SLIDE[0], SLIDE[1]), angle: -swing };
}
export const pegOf = (side, z, angle, out = new THREE.Vector3()) => out.set(side * F.peg, -STIRRUP_DROP * Math.cos(angle), z - STIRRUP_DROP * Math.sin(angle));

const NAMES = ['Hips', 'Spine', 'Spine01', 'Spine02', 'neck', 'Head'];
for (const s of ['Left', 'Right']) NAMES.push(`${s}Arm`, `${s}ForeArm`, `${s}Hand`, `${s}UpLeg`, `${s}Leg`, `${s}Foot`, `${s}ToeBase`);
const bodies = new WeakMap();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

// its limbs measured once (a bone’s length is the same in every pose), the rest in proportion to
// its legs as the school’s six stand: hips 1.3 legs up, the ankle a fifth of one, the seat of the
// pelvis a sixth under its hips. The back is the bones from the hips up to the neck, lowest
// first, as the rig chains them (Meshy’s names them top down: Spine02 is the lowest)
export function bodyOf(fig) {
  const had = bodies.get(fig);
  if (had) return had;
  const bone = {};
  for (const n of NAMES) {
    bone[n] = fig.bone?.(n) ?? null;
    if (!bone[n]) return null;
  }
  const spine = [];
  for (let o = bone.neck.parent; o && o !== bone.Hips; o = o.parent) spine.unshift(o);
  fig.group.updateMatrixWorld(true);
  const d = (a, b) => bone[a].getWorldPosition(_a).distanceTo(bone[b].getWorldPosition(_b));
  const arm = d('LeftArm', 'LeftForeArm') + d('LeftForeArm', 'LeftHand');
  const thigh = d('LeftUpLeg', 'LeftLeg');
  const shin = d('LeftLeg', 'LeftFoot');
  const leg = thigh + shin;
  const body = { bone, spine, arm, thigh, shin, leg, back: (d('Hips', 'LeftArm') + d('Hips', 'RightArm')) / 2, hips: 1.3 * leg, ankle: 0.2 * leg, pelvis: 0.16 * leg, palm: 0.16 * arm };
  bodies.set(fig, body);
  return body;
}

const ax = { left: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3() };
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const _g = new THREE.Vector3();
const _f = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const SIDES = [
  ['Left', 1],
  ['Right', -1],
];
const lerp = (a, b, k) => a + (b - a) * k;

export function seatOn(fig, { broom = null, ride = null } = {}) {
  const body = bodyOf(fig);
  const frame = fig.group.parent;
  if (!body || !frame) return null;
  const w = ride?.parts ?? RIDING;
  const b = body.bone;
  frame.updateMatrixWorld(true);
  const M = frame.matrixWorld;
  ax.left.set(1, 0, 0).transformDirection(M);
  ax.up.set(0, 1, 0).transformDirection(M);
  ax.fwd.set(0, 0, 1).transformDirection(M);
  const dirOf = (x, y, z, out) => out.set(x, y, z).transformDirection(M);

  // stood on the floor under the seat, or with the hips on the shaft (the clip sits it where it likes)
  const stand = Math.min(ride?.ground ?? Infinity, 3);
  fig.group.position.set(0, -stand, 0);
  fig.group.updateMatrixWorld(true);
  if (w.astride > 0) {
    frame.worldToLocal(b.Hips.getWorldPosition(_p));
    _t.set(0, shaftR(F.seat) + body.pelvis, 0).sub(_p);
    fig.group.position.addScaledVector(_t, w.astride);
    fig.group.updateMatrixWorld(true);
    // leant forward from the hips as far as the arms want, most of it low in the back (the clip’s
    // own lean, the hips to the neck, made up to that: the bones above bend a shorter length of it,
    // so what’s left is made up low down), the head brought back up by most of what the back turned
    const lean = () => {
      b.neck.getWorldPosition(_s).sub(b.Hips.getWorldPosition(_p));
      return Math.atan2(_s.dot(ax.fwd), _s.dot(ax.up));
    };
    const was = lean();
    const goal = was + (leanFor(body, shaftR(F.seat) + body.pelvis) - was) * w.astride;
    const share = body.spine.length === 3 ? [0.5, 0.3, 0.2] : body.spine.map(() => 1 / body.spine.length);
    let turned = 0;
    body.spine.forEach((bone, i) => {
      rotateWorld(bone, ax.left, (goal - was) * share[i]);
      turned += (goal - was) * share[i];
    });
    for (let i = 0; i < 2; i++) {
      const more = goal - lean();
      rotateWorld(body.spine[0], ax.left, more);
      turned += more;
    }
    rotateWorld(b.neck, ax.left, -turned * 0.5);
    rotateWorld(b.Head, ax.left, -turned * 0.35);
  }

  if (broom) {
    broom.updateMatrixWorld(true);
    _inv.copy(broom.matrixWorld).invert();
    // the hands: the left on the handle at its reach, the right a fist and a bit behind it (or, the
    // broom at your side, holding it there)
    const R = 0.9 * body.arm + body.palm;
    const lead = gripAlong(b.LeftArm.getWorldPosition(_s).applyMatrix4(_inv), R, 0.008);
    const back = Math.min(lead - 0.3 * body.arm, gripAlong(b.RightArm.getWorldPosition(_s).applyMatrix4(_inv), R, -0.008));
    for (const [s, side] of SIDES) {
      const k = side > 0 ? w.left : w.right;
      if (k <= 0) continue;
      const z = side > 0 ? lead : lerp(HOLD, back, w.under);
      _g.set(side * 0.008, top(z) + 0.006, z).applyMatrix4(broom.matrixWorld);
      // (the wrist a palm back toward the shoulder from the grip)
      b[`${s}Arm`].getWorldPosition(_s);
      _t.copy(_s).sub(_g).normalize().multiplyScalar(body.palm).add(_g);
      // (the elbows down and out over the handle; the broom at your side, back)
      dirOf(side * lerp(0.2, 0.55, w.under), lerp(0, -0.75, w.under), lerp(-1, -0.25, w.under), _pole);
      reach(b[`${s}Arm`], b[`${s}ForeArm`], b[`${s}Hand`], _t, _pole, k);
    }
  }

  // the feet: on the floor a little apart under the hips, or on the stirrups behind
  const legs = Math.max(w.astride, w.lift);
  if (legs > 0) {
    const stirrups = broom?.userData?.parts?.stirrups ?? null;
    for (const [s, side] of SIDES) {
      _f.set(side * 0.22 * body.leg, body.ankle - stand, 0.02).applyMatrix4(M);
      if (w.lift > 0 && stirrups) {
        const pivot = stirrups[side > 0 ? 0 : 1];
        // where the foot would go, as a rider sits: the thigh down and forward along the shaft, the
        // shin back down from the knee (45° and 25° under level), and the stirrup brought under it, or
        // as near as it reaches (a long leg folds tighter, its knee still ahead)
        b[`${s}UpLeg`].getWorldPosition(_p).applyMatrix4(_inv);
        const down = 0.71 * body.thigh + 0.42 * body.shin;
        const fore = 0.71 * body.thigh - 0.91 * body.shin;
        const st = stirrupFor(_p.set(side * F.peg, _p.y - down - body.ankle, _p.z + fore + 0.035));
        pivot.position.z = lerp(F.bound + 0.1, st.z, w.lift);
        pivot.rotation.x = lerp(F.folded, st.angle, w.lift);
        // (the ankle over the peg, the ball of the foot on it)
        pegOf(side, pivot.position.z, pivot.rotation.x, _g).applyMatrix4(broom.matrixWorld);
        _g.addScaledVector(ax.up, body.ankle).addScaledVector(ax.fwd, -0.035);
        _f.lerp(_g, w.lift);
      }
      dirOf(side * 0.25, 0.3, 1, _pole);
      reach(b[`${s}UpLeg`], b[`${s}Leg`], b[`${s}Foot`], _f, _pole, legs);
      aimBone(b[`${s}Foot`], b[`${s}ToeBase`], dirOf(0, lerp(-0.05, -0.45, w.lift), 1, _t), legs);
    }
  }
  return body;
}
