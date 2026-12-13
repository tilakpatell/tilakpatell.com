// The wand in your hand, seen from behind (play/you.js). The play holds it in
// the camera’s frame at your eye (play/wandfx.js), first person through and
// through, so in the picture from behind it hung in the air where your eye
// had been. For the draw, it and all it carries (the Lumos orb, the tip’s
// light) are moved from your eye to your figure: held as first person holds
// it, out from the figure’s right shoulder instead of the eye (from the head
// it was up at the mouth, behind all that hair from behind), scaled to its
// arm, the casts’ flicks and thrusts and all, and the right arm reaches it
// (lib/three/ik.js). On the broom both hands are on the handle, so the wand
// is put away and only its light comes with you. All put back after the
// draw, as the camera is.
//
//   holdWand(fig, carried, { eye, riding }) → restore(): carried, wandfx’s
//     carried() (the grip first); eye, where the camera stood at the step

import * as THREE from 'three';
import { reach } from '../../../lib/three/ik';
import { bodyOf } from './ride';

const NOTHING = () => {};
const SHOULDER = 1.1; // m: where a figure not yet loaded has its shoulder
const _h = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pole = new THREE.Vector3();

export function holdWand(fig, carried, { eye, riding = false } = {}) {
  if (!carried?.length || !eye) return NOTHING;
  const body = bodyOf(fig);
  if (body) body.bone.RightArm.getWorldPosition(_h);
  else fig.group.getWorldPosition(_h).y += SHOULDER;
  // (first person’s hold is an arm’s length from an eye at 1.45 m: a first-year’s arm is half that)
  const k = body ? Math.min(1, 1.6 * body.arm) : 0.55;
  const was = carried.map((o) => ({ o, p: o.position.clone(), seen: o.visible }));
  for (const o of carried) {
    o.position.sub(eye).multiplyScalar(k).add(_h);
    o.updateMatrixWorld(true);
  }
  const [grip] = carried;
  if (riding) grip.visible = false;
  else if (body) {
    // the wrist a palm back from the grip toward the shoulder, the elbow down and out to the right
    body.bone.RightArm.getWorldPosition(_s);
    _t.copy(_s).sub(grip.position).normalize().multiplyScalar(body.palm).add(grip.position);
    fig.group.getWorldQuaternion(_q);
    _pole.set(-0.6, -0.8, -0.1).applyQuaternion(_q);
    reach(body.bone.RightArm, body.bone.RightForeArm, body.bone.RightHand, _t, _pole, 1);
  }
  return () => {
    for (const w of was) {
      w.o.position.copy(w.p);
      w.o.visible = w.seen;
      w.o.updateMatrixWorld(true);
    }
  };
}
