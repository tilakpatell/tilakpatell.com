// A hand on a saber's hilt, for a rig with finger bones (Mixamo's names: the
// owner's Seven Forms figures, public/models/seven-forms/). Ported from the
// owner's own duel game (its rig's hands, poseHand and gripWorld), which is
// how its clips were drawn holding a blade.
//
// The hand's frame is read once off the rest pose from where its bones
// stand, so it holds whatever way the rig's bones are rolled: `f` from the
// wrist to the middle finger's knuckle, `k` across the knuckles from the
// little finger to the index, `n` out of the palm; `L` the wrist to the
// knuckle. Each finger joint curls about `k`, the way that brings its tip
// toward the palm; the thumb is laid round the grip once, by CCD toward a
// point beside the index's knuckle, and kept as its closed pose. A hilt held
// in the hand lies along `k` canted toward `f` by GRIP.cant (a hammer grip:
// the blade out past the thumb and index), its middle GRIP.along of the way
// to the knuckles and GRIP.depth of a hand into the palm.
//
//   GRIP: { fingers (° each joint closes, first to third), pinky (its share more), relax (of a full
//     curl, the hand open), along, depth (of L), cant (°), thumbLimit (° from rest) }
//   FINGERS: the four fingers' names
//   handOf(bones, side) → hand | null   bones: name → Bone (bare names: 'RightHand', 'RightHandIndex1', …),
//     in the rest pose with their world matrices current; null without the middle finger's bones
//     hand: { side, bone, L, f, k, n (unit, in the hand bone's own frame), joints, thumb }
//   poseHand(hand, t)   t: 0 open (relaxed) … 1 closed on the grip; sets the finger bones from their rest
//   gripWorld(hand, out = { at, dir, palm }) → out   where the hilt's middle is and the way its blade points
//     (world), and out of the palm; read after the arm is posed and the world matrices are current
//   gripSocket(hand, gripOffset, out) → { at, emitter, dir, palm }   exact closed-fist palm socket & emitter origin

import * as T from 'three';

export const GRIP = Object.freeze({ fingers: Object.freeze([42, 64, 54]), pinky: 1.05, relax: 0.24, along: 0.88, depth: 0.185, cant: 14, thumbLimit: 95 });
export const FINGERS = Object.freeze(['Index', 'Middle', 'Ring', 'Pinky']);

const _q = new T.Quaternion();
const _p = new T.Quaternion();
const _a = new T.Vector3();
const _b = new T.Vector3();
const _c = new T.Vector3();
const at = (bone, out = new T.Vector3()) => bone.getWorldPosition(out);

export function handOf(bones, side) {
  const bone = bones[`${side}Hand`];
  const named = (part) => bones[`${side}Hand${part}`];
  if (!bone || !named('Middle1') || !named('Index1') || !named('Pinky1')) return null;
  const wrist = at(bone);
  const middle = at(named('Middle1'));
  const L = middle.distanceTo(wrist);
  const f = middle.clone().sub(wrist).normalize();
  const k = at(named('Index1')).sub(at(named('Pinky1')));
  k.addScaledVector(f, -k.dot(f)).normalize();
  // (out of the palm: the right hand's across × along, the left's the other way)
  const n = side === 'Right' ? k.clone().cross(f) : f.clone().cross(k);
  n.normalize();
  const inv = bone.getWorldQuaternion(new T.Quaternion()).invert();
  const local = (v) => v.clone().applyQuaternion(inv);
  const hand = { side, bone, L, f: local(f), k: local(k), n: local(n), joints: [], thumb: [] };
  // each finger joint curls about k, the way that takes its next joint toward the palm
  for (const finger of FINGERS) {
    for (let j = 1; j <= 3; j++) {
      const b = named(`${finger}${j}`);
      const next = named(`${finger}${j + 1}`);
      if (!b || !next) continue;
      const from = at(b);
      const reach = at(next).sub(from);
      const turned = reach.clone().applyAxisAngle(k, 0.3).sub(reach);
      const sign = turned.dot(n) >= 0 ? 1 : -1;
      const axis = k.clone().multiplyScalar(sign).applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
      hand.joints.push({ bone: b, axis, rest: b.quaternion.clone(), finger, j });
    }
  }
  // the thumb laid round the grip once (CCD toward a point beside the index's knuckle), its closed pose kept
  const thumbs = [1, 2, 3, 4].map((j) => named(`Thumb${j}`)).filter(Boolean);
  if (thumbs.length >= 3) {
    const goal = wrist.clone().addScaledVector(f, (GRIP.along + 0.04) * L).addScaledVector(n, (GRIP.depth + 0.13) * L).addScaledVector(k, 0.21 * L);
    const tip = thumbs[thumbs.length - 1];
    const chain = thumbs.slice(0, thumbs.length === 4 ? 3 : 2);
    const rest = chain.map((b) => b.quaternion.clone());
    const limit = T.MathUtils.degToRad(GRIP.thumbLimit);
    for (let pass = 0; pass < 24; pass++) {
      for (let w = chain.length - 1; w >= 0; w--) {
        const joint = chain[w];
        bone.updateWorldMatrix(false, true);
        const to = at(tip, _a).sub(at(joint, _b)).normalize();
        const want = _c.copy(goal).sub(at(joint, _b)).normalize();
        let angle = Math.acos(T.MathUtils.clamp(to.dot(want), -1, 1));
        if (angle < 1e-4) continue;
        angle = Math.min(angle, 0.25);
        const axis = to.clone().cross(want).normalize().applyQuaternion(joint.parent.getWorldQuaternion(_q).invert());
        joint.quaternion.premultiply(_p.setFromAxisAngle(axis, angle));
        if (joint.quaternion.angleTo(rest[w]) > limit) joint.quaternion.copy(rest[w]).rotateTowards(joint.quaternion.clone(), limit);
      }
    }
    chain.forEach((b, w) => {
      hand.thumb.push({ bone: b, rest: rest[w], closed: b.quaternion.clone() });
      b.quaternion.copy(rest[w]);
    });
    bone.updateWorldMatrix(false, true);
  }
  return hand;
}

export function poseHand(hand, t) {
  if (!hand) return;
  const r = T.MathUtils.lerp(GRIP.relax, 1, t);
  for (const th of hand.thumb) th.bone.quaternion.copy(th.rest).slerp(th.closed, r);
  for (const j of hand.joints) {
    const full = GRIP.fingers[j.j - 1] * (j.finger === 'Pinky' ? GRIP.pinky : 1);
    const angle = T.MathUtils.degToRad(T.MathUtils.lerp(GRIP.relax * full, full, t));
    j.bone.quaternion.copy(j.rest).premultiply(_p.setFromAxisAngle(j.axis, angle));
  }
}

export function gripWorld(hand, out = { at: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }) {
  const q = hand.bone.getWorldQuaternion(_q);
  const c = T.MathUtils.degToRad(GRIP.cant);
  out.dir.copy(hand.k).multiplyScalar(Math.cos(c)).addScaledVector(hand.f, Math.sin(c)).applyQuaternion(q).normalize();
  out.palm.copy(hand.n).applyQuaternion(q);
  // (in metres, whatever the bone's own scale: the offset is turned by the hand, not scaled by it)
  out.at.copy(hand.f).multiplyScalar(GRIP.along * hand.L).addScaledVector(hand.n, GRIP.depth * hand.L).applyQuaternion(q).add(at(hand.bone, _a));
  return out;
}

export function gripSocket(hand, gripOffset = 0.135, out = { at: new T.Vector3(), emitter: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }) {
  gripWorld(hand, out);
  out.emitter.copy(out.at).addScaledVector(out.dir, gripOffset);
  return out;
}
