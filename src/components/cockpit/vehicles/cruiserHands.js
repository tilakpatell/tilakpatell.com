// Your arms in the cruiser: a lab coat’s sleeves from shoulders out of
// sight, a shirt’s cuff in each, and a cartoon’s hand at each wrist, every
// hand closed round what it holds (./cruiser.js and its node twin build them
// the same way, from here). The arms are rigged: a sleeve is one shape from
// the shoulder to the wrist on three bones, the upper arm’s, the forearm’s
// and the hand’s, handed from one to the next over the elbow and the wrist
// (so it bends there like cloth, not like pipes jointed with balls); the
// hands are the hand bones’ own, and the gun rides the right one. The two
// arms are three skinned meshes on one skeleton, coat, shirt and skin: three
// draws and three ink lines for both. A hand is a palm, three fingers and a
// thumb, the way the show draws one, curled round a bar of the radius it’s
// made for, so set on that bar it wraps it: the wheel’s rim in the left, the
// throttle’s handle or the portal gun’s grip in the right.
//
//   gripHand(skin, kit, { r, side, slant }) → Mesh: the hand, its wrist at
//     the origin, the fingers along +z, the back of the hand +y; the bar it
//     holds runs through `mesh.userData.grip` (a hand-space point) along
//     `userData.along`: x, or turned `slant` about y (a diagonal grip)
//   riderArms({ ship, M, kit, eye, who }) → { arms, pose(a, w), grip(a, P,
//     A, back, roll), aim(a, w, dir, up), meshes, skeleton }: the two arms
//     (each { side, hand, upper, fore, e, w, pole }, `hand` the hand’s bone,
//     its frame gripHand’s), dressed as `who` (WEAR: Rick’s lab coat over a
//     shirt’s cuff, in M.coat, M.shirt and M.skin; Morty’s short-sleeved
//     T-shirt and bare arms, in M.tee and M.mortySkin);
//     `grip` closes a hand on a bar through P along A, the back of the hand
//     towards `back`, the knuckles in line with the forearm, and bends the
//     arm to it, the elbow where the forearm comes square to the bar; `aim` puts the wrist at w pointing along dir (the gun hand)
//   onRim(wheel, angle, P, A, back): a wheel’s rim where a hand takes it
//   elbow(S, W, a, b, pole, out), squareElbow(S, W, A, pole, a, b, out, lean),
//     setBetween(mesh, a, b), UP: the bones’ maths
//
// Everything is in the ship’s space (the arms are its children).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft } from './rvHands';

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

// The way to bend an elbow for a hand on a bar along `A`: of the ways round
// the shoulder–wrist line from `pole` (the arm’s natural one, out and down)
// to 70° either side, the one that brings the forearm nearest the slope to
// the bar its hand holds it at (`lean`, the forearm’s share along A: 0 for
// a hand square to its bar, more for one that takes it diagonally), so the
// wrist needn’t bend sideways (a hand can’t much: its fingers are curled
// round the bar); held to the natural way the more the further it turns,
// and the elbow kept well below the shoulder (in the ship’s up, +y, as the
// arms are). Found among 5° steps, then closed in on (golden sections), so
// it moves smoothly as the bar does.
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _e = new THREE.Vector3();
const _f = new THREE.Vector3();
const _t = new THREE.Vector3();
const STEP = (5 * Math.PI) / 180;
const GOLD = (Math.sqrt(5) - 1) / 2;
export function squareElbow(S, W, A, pole, a, b, out, lean = 0) {
  _t.subVectors(W, S).normalize();
  _a.copy(pole).addScaledVector(_t, -pole.dot(_t)).normalize();
  _b.crossVectors(_t, _a);
  const way = (psi, to) => to.copy(_a).multiplyScalar(Math.cos(psi)).addScaledVector(_b, Math.sin(psi));
  const cost = (psi) => {
    elbow(S, W, a, b, way(psi, _f), _e);
    _f.subVectors(W, _e).normalize();
    // (and never up past the shoulder: a wing, not an arm)
    return Math.abs(_f.dot(A) - lean) + 0.3 * psi * psi + 8 * Math.max(0, _e.y - S.y + 0.14);
  };
  let at = 0;
  let least = Infinity;
  for (let k = -14; k <= 14; k++) {
    const c = cost(k * STEP);
    if (c < least) [least, at] = [c, k * STEP];
  }
  let lo = at - STEP;
  let hi = at + STEP;
  for (let i = 0; i < 14; i++) {
    const m1 = hi - GOLD * (hi - lo);
    const m2 = lo + GOLD * (hi - lo);
    if (cost(m1) < cost(m2)) hi = m2;
    else lo = m1;
  }
  return way((lo + hi) / 2, out);
}

// Where on a wheel’s rim (radius `R` in the wheel’s own space, its plane
// xy, facing +z) a hand holds it at `angle` (from three o’clock): the rim’s
// middle there, its way along, and the way the back of the hand faces (out
// from the hub and back towards you), in the wheel’s parent’s space.
const _r = new THREE.Vector3();
export function onRim(wheel, angle, P, A, back, R = 0.17) {
  wheel.updateMatrix();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  P.set(c, s, 0).multiplyScalar(R).applyMatrix4(wheel.matrix);
  A.set(-s, c, 0).applyQuaternion(wheel.quaternion);
  back.copy(_r.set(c * 0.5, s * 0.5, 0.85)).applyQuaternion(wheel.quaternion);
}

// A length of tube between two points: a cylinder stood on its end, set
// between them (the node twin’s cables use it).
export function setBetween(mesh, a, b) {
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  _d.subVectors(b, a);
  mesh.scale.set(1, Math.max(0.001, _d.length()), 1);
  mesh.quaternion.setFromUnitVectors(UP, _d.normalize());
}

// the hand’s sizes: the palm’s thickness, where along it the bar sits, the
// fingers’ thickness, and each finger’s length, the thumb’s side first
const PALM_T = 0.028;
const BAR_Z = 0.066;
const FINGER = 0.0104;
const LENGTHS = [0.072, 0.076, 0.066];
const WRIST = 0.025;
const BEVEL = 0.0066;

// A hand closed round a bar of radius `r` (a right hand’s thumb is on +x).
export function gripHand(skin, { roundedBox, tubeAlong }, { r = 0.02, side = 'r', slant = 0 } = {}) {
  const sx = side === 'r' ? 1 : -1;
  // (a millimetre clear of the palm and the fingers, so the bar is never in
  // them; more for a slanted grip, whose finger roots and thumb cross it)
  const gap = 0.001 + 0.003 * Math.abs(Math.sin(slant));
  const G = new THREE.Vector3(0, -(PALM_T / 2 + r + gap), BAR_Z);
  // the bar’s way across the palm (slanted about the back of the hand’s
  // normal, the way a rim lies diagonally in a hand that holds it), and the
  // way round it towards the fingertips’ side
  const along = new THREE.Vector3(Math.cos(slant), 0, -Math.sin(slant));
  const out = new THREE.Vector3(Math.sin(slant), 0, Math.cos(slant));
  const around = (rad, phi, t) => G.clone().addScaledVector(along, t).addScaledVector(out, rad * Math.sin(phi)).setY(G.y + rad * Math.cos(phi)).toArray();
  const on = (x, z) => x * along.x + (z - G.z) * along.z; // (a point on the palm, along the bar)
  // (the kit’s rounded box grows by its bevel, 0.9 of it a side: 0.068 wide
  // and PALM_T thick once it’s on)
  const parts = [roundedBox(0.068 - 1.8 * BEVEL, PALM_T - 1.8 * BEVEL, 0.078, BEVEL).translate(0, 0, 0.045)];
  // the wrist, from inside the cuff to the heel of the palm
  parts.push(new THREE.CylinderGeometry(WRIST, WRIST * 1.04, 0.07, 14, 1, true).rotateX(Math.PI / 2).scale(1.12, 0.82, 1).translate(0, -0.002, -0.022));
  // the fingers, three: from inside the palm, over the bar and round under it
  const R = r + FINGER + gap;
  LENGTHS.forEach((len, i) => {
    const x = sx * (0.0215 - i * 0.0215);
    const from = 0.45;
    const to = from + len / R;
    const pts = [[x, -0.004, 0.06]];
    const t = on(x, 0.06);
    for (let k = 0; k <= 6; k++) pts.push(around(R, from + ((to - from) * k) / 6, t));
    parts.push(tubeAlong(pts, FINGER, { segs: 14, radial: 8 }));
    parts.push(new THREE.SphereGeometry(FINGER, 8, 6).translate(...around(R, to, t)));
  });
  // the thumb: from the heel of the palm, round the back of the bar to meet
  // the first finger’s tip underneath
  const T = r + 0.0102 + gap;
  const thumb = [[sx * 0.03, -0.004, 0.026], ...[4.55, 4.15, 3.75].map((phi, k) => around(T, phi, on(sx * (0.033 - k * 0.004), 0.026)))];
  parts.push(tubeAlong(thumb, 0.0102, { segs: 12, radial: 8 }));
  parts.push(new THREE.SphereGeometry(0.0102, 8, 6).translate(...around(T, 3.75, on(sx * 0.025, 0.026))));
  const geo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => (g.deleteAttribute('uv'), g)));
  for (const g of parts) g.dispose();
  const mesh = new THREE.Mesh(geo, skin);
  mesh.userData.grip = G;
  mesh.userData.along = along;
  mesh.userData.slant = slant;
  return mesh;
}

// the arm’s bones’ lengths, and where the shoulders are from your eyes (out
// of sight, a little ahead of them, as you lean to the wheel)
const UPPER = 0.32;
const FORE = 0.3;
const POLE = { l: new THREE.Vector3(-1, -0.6, 0.3), r: new THREE.Vector3(1, -0.7, 0.3) };
// how diagonally each hand takes its bar: the left the wheel’s rim (as a
// hand on a wheel does, the rim across the palm from the first knuckle to
// the heel), the right square to the throttle’s handle and the gun’s grip
const SLANT = { l: -0.5, r: 0 };
// the hand’s frame as it binds: its fingers on along the arm (+y), its back −z
const HAND_BIND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

// A sleeve as it binds, straight up +y from the shoulder (0) to the wrist
// (UPPER + FORE): rings [y, half width, half depth], the shoulder’s end
// closed (a look down at your hands may see it), the cuff’s lip turned back
// inside.
const COAT_RINGS = [
  [-0.07, 0.004, 0.004],
  [-0.064, 0.024, 0.023],
  [-0.045, 0.047, 0.045],
  [-0.015, 0.057, 0.055],
  [0.06, 0.06, 0.057],
  [0.2, 0.056, 0.053],
  [UPPER - 0.03, 0.053, 0.05],
  [UPPER + 0.03, 0.051, 0.048],
  [UPPER + 0.15, 0.049, 0.046],
  [UPPER + FORE - 0.04, 0.05, 0.047],
  [UPPER + FORE - 0.006, 0.052, 0.049],
  [UPPER + FORE, 0.05, 0.047],
  [UPPER + FORE - 0.004, 0.045, 0.042],
  [UPPER + FORE - 0.03, 0.044, 0.041],
];
// the shirt’s cuff inside it, round the wrist
const SHIRT_RINGS = [
  [UPPER + FORE - 0.04, 0.035, 0.032],
  [UPPER + FORE + 0.008, 0.035, 0.032],
  [UPPER + FORE + 0.012, 0.031, 0.028],
  [UPPER + FORE - 0.004, 0.028, 0.025],
];
// Morty’s cut: a T-shirt’s short sleeve, its hem turned in, and the bare
// arm out of it to the wrist (into the hand’s own wrist)
const TEE_RINGS = [
  [-0.07, 0.004, 0.004],
  [-0.064, 0.026, 0.025],
  [-0.045, 0.05, 0.048],
  [-0.015, 0.06, 0.057],
  [0.06, 0.061, 0.058],
  [0.13, 0.06, 0.057],
  [0.136, 0.056, 0.053],
  [0.12, 0.053, 0.05],
];
const ARM_RINGS = [
  [0.08, 0.04, 0.038],
  [0.2, 0.037, 0.035],
  [UPPER - 0.02, 0.031, 0.03],
  [UPPER + 0.03, 0.033, 0.031],
  [UPPER + 0.14, 0.032, 0.029],
  [UPPER + FORE - 0.04, 0.027, 0.022],
  [UPPER + FORE + 0.004, 0.026, 0.02],
];
// what each driver wears, and in which of the cockpit’s materials (`M`’s
// names): the sleeve, the shirt’s cuff (if one shows) and the skin
export const WEAR = Object.freeze({
  rick: Object.freeze({ sleeve: COAT_RINGS, cuff: SHIRT_RINGS, arm: null, M: { sleeve: 'coat', cuff: 'shirt', skin: 'skin' } }),
  morty: Object.freeze({ sleeve: TEE_RINGS, cuff: null, arm: ARM_RINGS, M: { sleeve: 'tee', cuff: null, skin: 'mortySkin' } }),
});
const tube = (rings) => {
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  return loft(
    rings.map(([y, w, d]) => ({ c: new THREE.Vector3(0, y, 0), x: X, z: Z, w, d, p: 2 })),
    { around: 18 },
  ).deleteAttribute('uv');
};

// each vertex of a bound sleeve on its arm’s bones: the upper arm’s to the
// forearm’s over the elbow, the forearm’s to the hand’s over the wrist (a
// smooth hand-over, so the cloth bends, not breaks)
export function sleeveWeights(y) {
  const atElbow = THREE.MathUtils.smoothstep(y, UPPER - 0.07, UPPER + 0.07);
  const atWrist = THREE.MathUtils.smoothstep(y, UPPER + FORE - 0.075, UPPER + FORE - 0.012);
  return [1 - atElbow, atElbow * (1 - atWrist), atElbow * atWrist];
}

// a geometry’s skin: every vertex on bones `first`, `first + 1`, `first + 2`
// by `weights(y)` (or all on one bone)
function weigh(g, first, weights) {
  const n = g.attributes.position.count;
  const idx = new Uint16Array(n * 4);
  const w = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const share = weights(g.attributes.position.getY(k));
    for (let j = 0; j < 3; j++) {
      idx[k * 4 + j] = first + j;
      w[k * 4 + j] = share[j];
    }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
  return g;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _g = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _palm = new THREE.Vector3();

// Turn `bone` so its +y runs `from` → `to`, its +z towards `toward` (or
// `pole`, where `toward` lies along it), and stretch it to reach.
function lay(bone, from, to, toward, pole, len) {
  _y.subVectors(to, from);
  const d = _y.length();
  _y.divideScalar(d || 1);
  _z.copy(toward).addScaledVector(_y, -toward.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.copy(pole).addScaledVector(_y, -pole.dot(_y));
  _z.normalize();
  _x.crossVectors(_y, _z);
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  bone.position.copy(from);
  bone.scale.set(1, Math.max(0.5, d / len), 1);
}

export function riderArms({ ship, M, kit, eye, who = 'rick' }) {
  const wear = WEAR[who] ?? WEAR.rick;
  const mat = (k) => (k ? (M[wear.M[k]] ?? M[WEAR.rick.M[k]]) : null);
  const SHOULDER = { l: new THREE.Vector3(eye[0] - 0.21, eye[1] - 0.29, eye[2] - 0.1), r: new THREE.Vector3(eye[0] + 0.21, eye[1] - 0.29, eye[2] - 0.1) };
  const rig = new THREE.Group();
  rig.name = 'rider-arms';
  ship.add(rig);
  // each arm’s three bones, as they bind: up +y from the origin
  const sides = ['l', 'r'];
  const bones = [];
  const arms = {};
  for (const side of sides) {
    const upper = new THREE.Bone();
    const fore = new THREE.Bone();
    const hand = new THREE.Bone();
    fore.position.y = UPPER;
    hand.position.y = UPPER + FORE;
    hand.quaternion.copy(HAND_BIND);
    upper.name = `${side}-upper`;
    fore.name = `${side}-fore`;
    hand.name = `${side}-hand`;
    rig.add(upper, fore, hand);
    bones.push(upper, fore, hand);
    arms[side] = { side, upper, fore, hand, e: new THREE.Vector3(), w: new THREE.Vector3(), pole: POLE[side].clone(), slant: 0, flip: 1 };
  }
  // (bound in the rig’s own space, whatever the ship’s is just now)
  const skeleton = new THREE.Skeleton(
    bones,
    bones.map((b) => (b.updateMatrix(), b.matrix.clone().invert())),
  );
  // the shapes, both arms’ in one mesh a material: the sleeves, the shirt’s
  // cuffs (Rick’s), the skin (Morty’s bare arms, and the hands: the left made
  // for the wheel’s rim, the right for the throttle and the gun’s grip), each
  // bound to its arm’s bones
  const handBind = new THREE.Matrix4().compose(new THREE.Vector3(0, UPPER + FORE, 0), HAND_BIND, new THREE.Vector3(1, 1, 1));
  const sleeve = [];
  const cuff = [];
  const skin = [];
  sides.forEach((side, i) => {
    sleeve.push(weigh(tube(wear.sleeve), i * 3, sleeveWeights));
    if (wear.cuff) cuff.push(weigh(tube(wear.cuff), i * 3, () => [0, 0, 1]));
    if (wear.arm) skin.push(weigh(tube(wear.arm), i * 3, sleeveWeights));
    const hand = gripHand(null, kit, { r: side === 'l' ? 0.0176 : 0.022, side, slant: SLANT[side] });
    arms[side].hand.userData.grip = hand.userData.grip;
    arms[side].slant = SLANT[side];
    skin.push(weigh(hand.geometry.applyMatrix4(handBind), i * 3, () => [0, 0, 1]));
  });
  const skinned = (parts, mat) => {
    // (a hand has no index, a loft has: all of a mesh’s one way or the other)
    const mixed = parts.some((g) => !g.index) && parts.some((g) => g.index);
    const geo = mergeGeometries(mixed ? parts.map((g) => (g.index ? g.toNonIndexed() : g)) : parts);
    for (const g of parts) g.dispose();
    const mesh = new THREE.SkinnedMesh(geo, mat);
    // (the bones carry it about the cabin: its bounds as bound say nothing)
    mesh.frustumCulled = false;
    rig.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  };
  const meshes = [skinned(sleeve, mat('sleeve')), ...(cuff.length ? [skinned(cuff, mat('cuff'))] : []), skinned(skin, mat('skin'))];

  // the bones to a wrist at `w`, the hand as it’s turned: the upper arm
  // shoulder to elbow (bent out and down), the forearm elbow to wrist, both
  // rolled with the palm (so the sleeve doesn’t twist between them)
  const pose = (a, w) => {
    const S = SHOULDER[a.side];
    elbow(S, w, UPPER, FORE, a.pole, a.e);
    _palm.set(0, -1, 0).applyQuaternion(a.hand.quaternion);
    lay(a.upper, S, a.e, _palm, a.pole, UPPER);
    lay(a.fore, a.e, w, _palm, a.pole, FORE);
    a.hand.position.copy(w);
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
    // (which way along the bar the hand’s x lies, and a diagonal grip’s hand
    // turned about its back’s normal till its own way along the bar is the bar’s)
    a.flip = Math.sign(_x.dot(A)) || 1;
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    if (a.slant) a.hand.quaternion.multiply(_q.setFromAxisAngle(UP, -a.slant));
    _g.copy(a.hand.userData.grip).applyQuaternion(a.hand.quaternion);
    a.hand.position.copy(P).sub(_g);
  };
  const grip = (a, P, A, back, roll = 0) => {
    const S = SHOULDER[a.side];
    place(a, P, A, back, roll, S);
    for (let k = 0; k < 2; k++) {
      squareElbow(S, a.hand.position, A, POLE[a.side], UPPER, FORE, a.pole, -a.flip * Math.sin(a.slant));
      elbow(S, a.hand.position, UPPER, FORE, a.pole, a.e);
      place(a, P, A, back, roll, a.e);
    }
    pose(a, a.hand.position);
  };

  // the gun hand: the wrist at w, the barrel along dir, its top up
  const aim = (a, w, dir, up = UP) => {
    _z.copy(dir).normalize();
    _x.copy(up).addScaledVector(_z, -up.dot(_z)).normalize();
    if (a.side === 'l') _x.negate();
    _y.crossVectors(_z, _x);
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    a.pole.copy(POLE[a.side]);
    pose(a, w);
  };

  return { arms, pose, grip, aim, meshes, skeleton };
}
