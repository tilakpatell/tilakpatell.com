// You, in the pilot's seat: the 2017 game's own figure (Han, in the Falcon)
// on its whole skeleton, sat by the game's driver's clip
// (as Chewie is: ./crew.js's loadGameCrew, its light cut only), seen out of
// its own eyes. Its head is folded away to nothing (the bone scaled down:
// the game's people come with the head joined into the body, so it can't be
// hidden by its parts, lib/three/firstPerson's way; a part that is all head,
// a helmet or its visor, isn't drawn at all), it's moved so its eyes
// are where the vehicle's eye is, and from then on the camera rides its eyes
// (scene.js's `eyeAt`), so its back bending in towards the console takes the
// view in with it. Its hands go where the vehicle says each frame, by
// two-bone IK (lib/three/ik's reach) from where the clip left them: on the
// yoke, the levers.
//
//   loadPilot(kind, { eye, hips, face, clip, meshy }) → pilot, or null where
//     the figure won't load (the cockpit is as it was without one). `meshy`:
//     { name, file, clip, height } sits a Meshy-rigged figure instead of the
//     game's (./crew.js's loadCrew: `name`'s clip, played on `file`, another
//     figure on the same bone names, as Rick sits on Walt's): the RV's driver,
//     the cruiser's Rick. Its arms are bent by the same IK, by the same bones.
//   pilot.set({ lean, left, right }): this frame's lean (0…1 in, under 0
//     back; the vehicle's ./hands.js) and where each hand's grip goes
//     ({ at: Vector3, w: 0…1 }, or null to leave it to the clip). With
//     `grip: { axis, back, curl }` the hand closes round a handle: `at` on
//     its line, `axis` along it from the forefinger to the little finger,
//     `back` about the way from it to the wrist (toward the shoulder if not
//     given; then the forearm's own line, from the elbow the arm bends to),
//     `curl` radians more on each finger's joints than the clip's (a
//     squeeze). The clip's own curled fingers are measured once and fitted
//     round the line, the hand at the clip's angle to the forearm; a figure
//     with no finger bones holds as without it. `feet: { left, right }`
//     puts each foot on a pedal the same way ({ at: the ankle, w, pole: which
//     way the knee goes, toe: the way the foot points }), null leaving the
//     legs to the clip
//   pilot.update(dt); pilot.eyeAt(out) → out, the eyes now; pilot.dispose()
//   headOnly(mesh, under) → whether every vertex of a skinned part is on
//     the bones of `under` (a Set: the head and all below it)

import * as THREE from 'three';
import { loadCrew, loadGameCrew, nudgeWorld } from './crew';
import { aimBone, reach, setWorldQuaternion } from '../../lib/three/ik';
import { detailLevel } from '../../lib/detail';

// the eyes, from the head bone: ahead of it and a little up (the bone is at
// the skull's base), so the folded head is behind the camera's near plane
const AHEAD = 0.11;
const UP = 0.06;
// the lean, all the way in, shared down the back from the small of it
const LEAN = 0.3;
const BACK = [
  ['Spine', 0.4],
  ['Spine1', 0.35],
  ['Spine2', 0.25],
];
// the wrist sits this far short of where the grip is, back along the forearm
const PALM = 0.075;

const ACROSS = new THREE.Vector3(1, 0, 0);
const FWD = new THREE.Vector3(0, 0, -1);
const UPV = new THREE.Vector3(0, 1, 0);
const SIDES = {
  left: ['LeftArm', 'LeftForeArm', 'LeftHand', new THREE.Vector3(-0.7, -1, 0.35)],
  right: ['RightArm', 'RightForeArm', 'RightHand', new THREE.Vector3(0.7, -1, 0.35)],
};
// (the legs: the knees up and a little out unless the vehicle says)
const LEGS = {
  left: ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', new THREE.Vector3(-0.3, 1, -0.5)],
  right: ['RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', new THREE.Vector3(0.3, 1, -0.5)],
};

// A hand round a handle (the game's rig: lib/three/walrusRig's fingers). The
// seat's clip already closes the fingers round a grip of its own; where that
// grip's line runs, in the hand's frame, is the circle its finger joints lie
// on: { at (from the wrist to the line's middle), across (forefinger to
// little finger), back (from the line to the wrist), fore (the forearm's
// line into the wrist), rolls (the forearm's twist bones, as they rest),
// fingers (their first three joints, as the clip closed them) }, or null
const CURLED = ['Index', 'Middle', 'Ring', 'Pinky'];
const ROLLS = [
  ['ForeArmRoll', 0.25],
  ['ForeArmRoll1', 0.5],
  ['ForeArmRoll2', 0.8],
];
// (the rig's bones lie along their own x and its fingers close about their own z)
const BONE_X = new THREE.Vector3(1, 0, 0);
const BONE_Z = new THREE.Vector3(0, 0, 1);
const twistOf = (q) => 2 * Math.atan2(q.x, q.w);
const wrapped = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// (the share of a hand's turn about the forearm that the forearm takes)
const FORE_ROLL = 0.6;
function measureGrip(b, S) {
  const hand = b[`${S}Hand`];
  const chains = CURLED.map((f) => [1, 2, 3, 4].map((i) => b[`${S}Hand${f}${i}`]));
  if (!hand || chains.some((c) => c.some((x) => !x))) return null;
  hand.updateWorldMatrix(true, true);
  const origin = hand.getWorldPosition(new THREE.Vector3());
  const unturn = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
  const pts = chains.map((c) => c.map((x) => x.getWorldPosition(new THREE.Vector3()).sub(origin).applyQuaternion(unturn)));
  const across = pts[3][0].clone().sub(pts[0][0]).normalize();
  const e1 = pts[1][0].clone().projectOnPlane(across).normalize();
  const e2 = new THREE.Vector3().crossVectors(across, e1);
  // (the circle by least squares, x² + y² + Dx + Ey + F = 0, in the plane across the fingers)
  const m = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0);
  const s = [0, 0, 0];
  let mid = 0;
  for (const p of pts.flat()) {
    const x = p.dot(e1);
    const y = p.dot(e2);
    const row = [x, y, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m.elements[j * 3 + i] += row[i] * row[j];
      s[i] -= row[i] * (x * x + y * y);
    }
    mid += p.dot(across) / 16;
  }
  const [D, E] = new THREE.Vector3(...s).applyMatrix3(m.invert()).toArray();
  const at = e1.clone().multiplyScalar(-D / 2).addScaledVector(e2, -E / 2).addScaledVector(across, mid);
  const back = at.clone().projectOnPlane(across).negate().normalize();
  const rolls = ROLLS.map(([n, k]) => b[`${S}${n}`] && [b[`${S}${n}`], b[`${S}${n}`].quaternion.clone(), k]).filter(Boolean);
  const fingers = chains.flatMap((c) => c.slice(0, 3)).map((x) => [x, x.quaternion.clone()]);
  // (and the forearm's line into the wrist, as the clip holds it: the hand kept at that angle to it)
  const fore = origin.clone().sub(hand.parent.getWorldPosition(new THREE.Vector3())).applyQuaternion(unturn).projectOnPlane(across).normalize();
  return { at, across, back, fore, rolls, fingers };
}

export function headOnly(mesh, under) {
  const idx = mesh.geometry?.attributes.skinIndex;
  const w = mesh.geometry?.attributes.skinWeight;
  const on = mesh.skeleton?.bones;
  if (!idx || !w || !on || !idx.count) return false;
  for (let i = 0; i < idx.count; i++) for (let k = 0; k < 4; k++) if (w.getComponent(i, k) > 0.01 && !under.has(on[idx.getComponent(i, k)])) return false;
  return true;
}

export async function loadPilot(kind, { eye, hips, face = Math.PI / 2, clip = 'ride.landspeeder', meshy = null, level = null }) {
  const want = { lean: 0, left: null, right: null, feet: null };
  const head = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  // (each hand's fit round a grip, measured the first time it's asked for)
  const fitted = {};
  const gq = new THREE.Quaternion();
  const tw = new THREE.Quaternion();
  const mL = new THREE.Matrix4();
  const mW = new THREE.Matrix4();
  const [wz, wb, wc, lc] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const pose = (b) => {
    // the back first (the arms reach from where it puts the shoulders)
    for (const [name, share] of BACK) nudgeWorld(b[name], ACROSS, -LEAN * share * want.lean);
    b.Head?.scale.setScalar(1e-3);
    for (const side of ['left', 'right']) {
      const hold = want[side];
      if (!hold || hold.w <= 0) continue;
      const [u, f, h, pole] = SIDES[side];
      if (!b[u] || !b[f] || !b[h]) continue;
      b[u].getWorldPosition(shoulder);
      const S = side === 'left' ? 'Left' : 'Right';
      if (hold.grip && !(side in fitted)) fitted[side] = measureGrip(b, S);
      const g = hold.grip ? fitted[side] : null;
      if (g) {
        // the hand's turn: the clip's grip line along the handle, and the hand at the
        // clip's angle to the forearm, the forearm first taken to come from `back`
        // and then from where the arm put the elbow (twice: settled, not chased)
        wz.copy(hold.grip.axis).normalize();
        wb.copy(hold.grip.back ?? wb.copy(shoulder).sub(hold.at)).negate();
        mL.makeBasis(g.fore, lc.crossVectors(g.across, g.fore), g.across).transpose();
        for (let i = 0; i < 2; i++) {
          wb.projectOnPlane(wz).normalize();
          mW.makeBasis(wb, wc.crossVectors(wz, wb), wz).multiply(mL);
          gq.setFromRotationMatrix(mW);
          wrist.copy(g.at).applyQuaternion(gq).negate().add(hold.at);
          reach(b[u], b[f], b[h], wrist, pole, hold.w);
          b[h].getWorldPosition(wb).sub(b[f].getWorldPosition(wc));
        }
        // the turn the hand needs about the forearm's line, most of it taken by the
        // forearm itself (as the arm's two bones roll), the rest at the wrist and
        // shared down the forearm's twist bones, so the sleeve turns with the skin
        const clip = twistOf(b[h].quaternion);
        b[f].getWorldQuaternion(tw).invert().multiply(gq);
        const d = wrapped(twistOf(tw) - clip);
        b[f].quaternion.multiply(tw.setFromAxisAngle(BONE_X, d * FORE_ROLL * hold.w));
        setWorldQuaternion(b[h], gq, hold.w);
        const spread = wrapped(twistOf(b[h].quaternion) - clip);
        for (const [bone, rest, k] of g.rolls) bone.quaternion.copy(rest).multiply(tw.setFromAxisAngle(BONE_X, spread * k));
        // (the fingers from the clip's grip as it was measured, so a squeeze never gathers)
        tw.setFromAxisAngle(BONE_Z, hold.grip.curl ?? 0);
        for (const [bone, rest] of g.fingers) bone.quaternion.copy(rest).multiply(tw);
        continue;
      }
      wrist.copy(shoulder).sub(hold.at).setLength(PALM).add(hold.at);
      reach(b[u], b[f], b[h], wrist, pole, hold.w);
    }
    // the feet on their pedals, the knees bent the way asked
    for (const side of ['left', 'right']) {
      const foot = want.feet?.[side];
      if (!foot || foot.w <= 0) continue;
      const [u, l, f, toe, pole] = LEGS[side];
      reach(b[u], b[l], b[f], foot.at, foot.pole ?? pole, foot.w);
      if (foot.toe && b[toe]) aimBone(b[f], b[toe], foot.toe, foot.w);
    }
  };
  const lvl = level ?? detailLevel();
  const full = lvl === 'high' || lvl === 'ultra';
  const crew = meshy
    ? await loadCrew(meshy.name ?? kind, { file: meshy.file ?? null, clip: meshy.clip ?? 'sit', height: meshy.height, hips, face, pose })
    : await loadGameCrew(kind, { clip, hips, face, pose, full });
  if (!crew) return null;
  const { group, bones } = crew;
  if (!bones.Head) {
    crew.dispose();
    return null;
  }
  // the parts that are all head, folded with it to nothing, not drawn (nor
  // in the shadow's pass); and so those of a fuller cut when it's swapped in
  // (lib/three/walrus.js's swapBody: its parts go in beside the first's)
  const under = new Set();
  bones.Head.traverse((o) => under.add(o));
  const hide = (o) => {
    if (o.isSkinnedMesh && headOnly(o, under)) o.visible = false;
  };
  let home = null;
  group.traverse((o) => {
    hide(o);
    if (!home && o.isSkinnedMesh) home = o.parent;
  });
  const added = (e) => {
    hide(e.child);
    if (!e.child.isSkinnedMesh) return;
    const ref = home?.children.find((c) => c !== e.child && c.isSkinnedMesh);
    if (ref && !/hair|fur/i.test(e.child.material?.name ?? e.child.name)) e.child.receiveShadow = ref.receiveShadow;
  };
  home?.addEventListener('childadded', added);
  const eyesNow = (out) => {
    group.updateMatrixWorld(true);
    bones.Head.getWorldPosition(head);
    return out.copy(head).addScaledVector(FWD, AHEAD).addScaledVector(UPV, UP);
  };
  // its eyes where the vehicle's eye is, sat at rest
  crew.update(0);
  const at = eyesNow(new THREE.Vector3());
  group.position.add(new THREE.Vector3(...eye).sub(at));
  return {
    group,
    bones,
    set({ lean = 0, left = null, right = null, feet = null } = {}) {
      want.lean = lean;
      want.left = left;
      want.right = right;
      want.feet = feet;
    },
    update(dt) {
      crew.update(dt);
    },
    eyeAt: eyesNow,
    dispose() {
      home?.removeEventListener('childadded', added);
      crew.dispose();
    },
  };
}
