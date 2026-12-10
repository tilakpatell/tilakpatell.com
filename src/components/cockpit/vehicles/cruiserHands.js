// Your arms in the cruiser: two sleeves from shoulders out of sight, a cuff
// and a cartoon's hand at each wrist, every hand closed round what it holds
// (./cruiser.js and its node twin build them the same way, from here). A
// hand is one shape, palm, four fingers and a thumb merged, so it's one
// draw and its ink line one more; its fingers are curled round a bar of the
// radius it's made for, so set on that bar they wrap it: the wheel's rim in
// the left, the throttle's handle or the portal gun's grip in the right.
//
//   gripHand(skin, kit, { r, side }) → Mesh: the hand, its wrist at the
//     origin, the fingers along +z, the back of the hand +y; the bar it
//     holds runs along x through `mesh.userData.grip` (a hand-space point)
//   riderArms({ ship, M, kit, eye }) → { arms, pose(a, w, …), grip(a, P, A,
//     back, roll), aim(a, w, dir, up) }: the two arms; `grip` closes a hand
//     on a bar through P along A, the back of the hand towards `back`, the
//     knuckles in line with the forearm, and bends the arm to it; `aim` puts
//     the wrist at w pointing along dir (the gun hand)
//   elbow(S, W, a, b, pole, out), setBetween(mesh, a, b), UP: the bones' maths
//
// Everything is in the ship's space (the arms are its children).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const UP = new THREE.Vector3(0, 1, 0);

// Two bones, shoulder to wrist: where the elbow goes, bent towards `pole`.
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
export function elbow(S, W, a, b, pole, out) {
  _d.subVectors(W, S);
  const len = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, _d.length()));
  _d.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return out.copy(S).addScaledVector(_d, x).addScaledVector(_p, h);
}

// A length of sleeve between two points: a cylinder stood on its end, set
// between them each frame.
export function setBetween(mesh, a, b) {
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  _d.subVectors(b, a);
  mesh.scale.set(1, Math.max(0.001, _d.length()), 1);
  mesh.quaternion.setFromUnitVectors(UP, _d.normalize());
}

// the hand's sizes: the palm's thickness, where along it the bar sits, the
// fingers' thickness, and each finger's length, the thumb's side first
const PALM_T = 0.028;
const BAR_Z = 0.066;
const FINGER = 0.0088;
const LENGTHS = [0.068, 0.074, 0.068, 0.056];

// A hand closed round a bar of radius `r` (a right hand's thumb is on +x).
export function gripHand(skin, { roundedBox, tubeAlong }, { r = 0.02, side = 'r' } = {}) {
  const sx = side === 'r' ? 1 : -1;
  // (a millimetre clear of the palm and the fingers, so the bar is never in them)
  const G = new THREE.Vector3(0, -(PALM_T / 2 + r + 0.001), BAR_Z);
  const around = (rad, phi, x) => [x, G.y + rad * Math.cos(phi), G.z + rad * Math.sin(phi)];
  // (the kit's rounded box grows by its bevel: 0.07 wide and PALM_T thick once it's on)
  const parts = [roundedBox(0.07 - 0.0108, PALM_T - 0.0108, 0.08, 0.006).translate(0, 0, 0.045)];
  // the fingers: from inside the palm, over the bar and round under it
  const R = r + FINGER + 0.001;
  LENGTHS.forEach((len, i) => {
    const x = sx * (0.0255 - i * 0.017);
    const from = 0.45;
    const to = from + len / R;
    const pts = [[x, -0.004, 0.06]];
    for (let k = 0; k <= 6; k++) pts.push(around(R, from + ((to - from) * k) / 6, x));
    parts.push(tubeAlong(pts, FINGER, { segs: 14, radial: 8 }));
    parts.push(new THREE.SphereGeometry(FINGER, 8, 6).translate(...around(R, to, x)));
  });
  // the thumb: from the heel of the palm, round the back of the bar to meet
  // the first finger's tip underneath
  const T = r + 0.0108;
  const thumb = [[sx * 0.03, -0.004, 0.026], ...[4.55, 4.15, 3.75].map((phi, k) => around(T, phi, sx * (0.033 - k * 0.004)))];
  parts.push(tubeAlong(thumb, 0.0098, { segs: 12, radial: 8 }));
  parts.push(new THREE.SphereGeometry(0.0098, 8, 6).translate(...around(T, 3.75, sx * 0.025)));
  const geo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => (g.deleteAttribute('uv'), g)));
  for (const g of parts) g.dispose();
  const mesh = new THREE.Mesh(geo, skin);
  mesh.userData.grip = G;
  return mesh;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _g = new THREE.Vector3();
const _q = new THREE.Quaternion();

export function riderArms({ ship, M, kit, eye }) {
  // (out of sight, a little ahead of your eyes, as you lean to the wheel)
  const SHOULDER = { l: new THREE.Vector3(eye[0] - 0.21, eye[1] - 0.29, eye[2] - 0.1), r: new THREE.Vector3(eye[0] + 0.21, eye[1] - 0.29, eye[2] - 0.1) };
  const UPPER = 0.32;
  const FORE = 0.3;
  const POLE = { l: new THREE.Vector3(-1, -0.6, 0.3), r: new THREE.Vector3(1, -0.7, 0.3) };
  const sleeveGeo = new THREE.CylinderGeometry(0.052, 0.058, 1, 14, 1, true);
  const foreGeo = new THREE.CylinderGeometry(0.046, 0.052, 1, 14, 1, true);
  const jointGeo = new THREE.SphereGeometry(0.056, 14, 10);
  const cuffGeo = new THREE.CylinderGeometry(0.042, 0.044, 0.03, 14);
  const arm = (side, r) => {
    const g = new THREE.Group();
    const upper = new THREE.Mesh(sleeveGeo, M.coat);
    const fore = new THREE.Mesh(foreGeo, M.coat);
    const joint = new THREE.Mesh(jointGeo, M.coat);
    // (the sleeve's open end closed at the shoulder, for a look down at your hands)
    const shoulder = new THREE.Mesh(jointGeo, M.coat);
    shoulder.position.copy(SHOULDER[side]);
    shoulder.scale.setScalar(1.05);
    const cuff = new THREE.Mesh(cuffGeo, M.shirt);
    const hand = gripHand(M.skin, kit, { r, side });
    g.add(upper, fore, joint, shoulder, cuff, hand);
    ship.add(g);
    return { side, upper, fore, joint, cuff, hand, e: new THREE.Vector3(), w: new THREE.Vector3() };
  };
  // (the left made for the wheel's rim, the right for the throttle and the gun's grip)
  const arms = { l: arm('l', 0.0176), r: arm('r', 0.022) };
  const lean = new THREE.Vector3();

  // the sleeves to a wrist at `w`, the elbow bent out and down
  const pose = (a, w) => {
    const S = SHOULDER[a.side];
    elbow(S, w, UPPER, FORE, POLE[a.side], a.e);
    setBetween(a.upper, S, a.e);
    setBetween(a.fore, a.e, w);
    a.joint.position.copy(a.e);
    lean.subVectors(w, a.e).normalize();
    a.cuff.position.copy(w).addScaledVector(lean, -0.01);
    a.cuff.quaternion.setFromUnitVectors(UP, lean);
    a.w.copy(w);
  };

  // the hand on a bar: the knuckles along the forearm, square to the bar,
  // the back of the hand towards `back`, rolled `roll` about the bar; the
  // wrist where that leaves it (twice, so the forearm the knuckles follow is
  // the one the wrist ends up on)
  const place = (a, P, A, back, roll, from) => {
    _z.subVectors(P, from);
    _z.addScaledVector(A, -_z.dot(A)).normalize();
    _y.crossVectors(_z, A).normalize();
    if (_y.dot(back) < 0) _y.negate();
    if (roll) {
      _q.setFromAxisAngle(A, roll);
      _y.applyQuaternion(_q);
      _z.applyQuaternion(_q);
    }
    _x.crossVectors(_y, _z);
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    _g.copy(a.hand.userData.grip).applyQuaternion(a.hand.quaternion);
    a.hand.position.copy(P).sub(_g);
  };
  const grip = (a, P, A, back, roll = 0) => {
    place(a, P, A, back, roll, SHOULDER[a.side]);
    elbow(SHOULDER[a.side], a.hand.position, UPPER, FORE, POLE[a.side], a.e);
    place(a, P, A, back, roll, a.e);
    pose(a, a.hand.position);
  };

  // the gun hand: the wrist at w, the barrel along dir, its top up
  const aim = (a, w, dir, up = UP) => {
    _z.copy(dir).normalize();
    _x.copy(up).addScaledVector(_z, -up.dot(_z)).normalize();
    if (a.side === 'l') _x.negate();
    _y.crossVectors(_z, _x);
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    a.hand.position.copy(w);
    pose(a, w);
  };

  return { arms, pose, grip, aim };
}
