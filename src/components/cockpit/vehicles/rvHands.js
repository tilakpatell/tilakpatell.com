// Your hands, closed round the RV’s wheel: built from code, a right hand
// shaped round a bar in its own frame and mirrored for the left, so the
// driver (./rvDriver.js) can lay one on the rim at ten to two and the other
// on the shifter’s knob. Shared by ./rv.js and its node twin (./rvNodes.js):
// three’s own geometry only, the material handed in.
//
// The hand’s frame: the wrist at the origin, +y toward the fingers, +z the
// back of the hand, the thumb toward −x (a right hand; the left is the
// mirror). The bar it holds lies under the palm across it, a little skewed
// as a held rod is (from the heel of the hand up to between the thumb and
// the first finger): BAR. Each finger curls round it joint by joint, each
// bone laid along the line that just clears the bar (`wrap`), the thumb
// along its near side; so whatever the bar’s radius, nothing passes into it.
//
//   GRIP: { at, dir, r } the bar in the hand’s frame (dir from the heel to
//     the thumb’s side)
//   handGeometry({ left, r, curve }) → BufferGeometry (position, normal,
//     uv, color), with two morphs: [0] a squeeze (the fingers in tight, the
//     hand rolled over the bar, the thumb pressed), [1] a tap (the first
//     finger lifted off it); the same shape for either hand, mirrored for the
//     left; `curve` { R, toward }: the bar bent round a wheel’s rim, `R`
//     away `toward` (a direction in the hand’s frame)
//   bothHands(left, right) → the two as one geometry, one draw: skinned,
//     the left whole on bone 0 and the right on bone 1, each in its own
//     frame; three morphs: [0] the left’s squeeze, [1] the right’s, [2] the
//     right’s tap
//   loft(rings, { around }) → an indexed tube through rings
//     ({ c, x, z, w, d, p, below? } each: a centre, its two axes, the half
//     width and depth, how square), uv round and along; the driver’s
//     sleeves, body and legs are lofted the same way, and the cruiser’s
//     hands (./cruiserHands.js)
//   wrap(start, lens, radii, c, clear, lift) → a finger’s joints closed
//     round a bar; mirrorX(g) → a non-indexed geometry mirrored, still
//     facing out (both the cruiser’s hands’ too)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;
const SKEW = 0.42; // the bar’s skew across the palm (radians)
export const GRIP = { at: new V3(0, 0.072, -0.03), dir: new V3(-Math.cos(SKEW), Math.sin(SKEW), 0), r: 0.0135 };

// skin, in the working (linear) space: the back of the hand, the knuckles a
// little warmer, the palm paler, the nails
const SKIN = new THREE.Color(0xc4977a);
const KNUCKLE = new THREE.Color(0xb27f68);
const PALM = new THREE.Color(0xd3aa90);
const NAIL = new THREE.Color(0xe6cbc0);
// where skin folds into itself and the light can’t reach: the webs between
// the fingers, the creases across their joints, the fold of the palm into
// the fingers
const FOLD = new THREE.Color(0x8a5846);
// the tendons’ ridges on the back of the hand, catching the light
const TENDON = new THREE.Color(0xd0a487);

// the fingers, first to little: across the palm (x), the knuckle’s reach
// (y), each bone’s length, its thickness, how far it’s turned in toward
// the middle finger
const FINGERS = [
  { x: -0.0262, y: 0.087, len: [0.042, 0.025, 0.02], r: 0.0086, splay: 0.05 },
  { x: -0.0078, y: 0.09, len: [0.046, 0.028, 0.021], r: 0.009, splay: 0 },
  { x: 0.0106, y: 0.086, len: [0.043, 0.027, 0.02], r: 0.0084, splay: -0.04 },
  { x: 0.0272, y: 0.077, len: [0.034, 0.02, 0.018], r: 0.0074, splay: -0.09 },
];
// the joints’ furthest bend (knuckle, middle, last)
const BEND = [1.75, 1.95, 1.3];

// A bone: a pill from `a` to `b`, `r0` thick at a and `r1` at b, flattened
// a little across `side` (its width), coloured by `tint(dorsal, along)`.
function bone(a, b, r0, r1, side, tint, { radial = 12, caps = 4 } = {}) {
  const len = a.distanceTo(b);
  const pts = [];
  for (let i = 0; i <= caps; i++) {
    const t = -Math.PI / 2 + (i / caps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(t) * r0, Math.sin(t) * r0));
  }
  for (let i = 0; i <= caps; i++) {
    const t = (i / caps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(t) * r1, len + Math.sin(t) * r1));
  }
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  const g = new THREE.LatheGeometry(pts, radial);
  // across the hand a shade wider than it is deep
  g.scale(1.06, 1, 0.9);
  const y = new V3().subVectors(b, a).normalize();
  const x = side.clone().sub(y.clone().multiplyScalar(side.dot(y))).normalize();
  const z = new V3().crossVectors(x, y);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a));
  paint(g, (p, n) => tint(n.dot(DORSAL), Math.max(0, Math.min(1, new V3().subVectors(p, a).dot(new V3().subVectors(b, a)) / (len * len))), n, x));
  return g;
}
const DORSAL = new V3(0, 0, 1);

// colour each vertex of `g` by `at(position, normal)` → Color
function paint(g, at) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const c = new Float32Array(p.count * 3);
  const P = new V3();
  const N = new V3();
  for (let i = 0; i < p.count; i++) {
    const col = at(P.fromBufferAttribute(p, i), N.fromBufferAttribute(n, i));
    c[i * 3] = col.r;
    c[i * 3 + 1] = col.g;
    c[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

const _c = new THREE.Color();
// a finger’s skin: the back of it darker in the creases over each joint,
// its inside folded deeper at them; a bone’s root shadowed where it leaves
// the hand (`root`), deepest in the webs at its sides (n against `side`)
const crease = (along) => Math.max(0, 1 - Math.min(along, 1 - along) * 5);
const tintOf = (root) => (dorsal, along, n, side) => {
  _c.copy(dorsal > 0.2 ? SKIN : PALM).lerp(KNUCKLE, dorsal > 0.2 ? 0.55 * crease(along) : 0);
  if (dorsal < -0.2) _c.lerp(FOLD, 0.42 * crease(along));
  if (root) {
    const web = Math.abs(n?.dot(side) ?? 0);
    _c.lerp(FOLD, (0.22 + 0.4 * web) * Math.max(0, 1 - along / 0.3) * (dorsal > 0.5 ? 0.35 : 1));
  }
  return _c;
};
const fingerTint = tintOf(false);
const rootTint = tintOf(true);

// A finger’s joints, closed round a bar: in its own plane (y along the
// hand, z out of its back; `c` the bar’s centre there), each bone laid
// along the line from its joint that just clears the bar (its tangent, on
// the side the finger curls), so the bones hug it and none passes in.
// `clear` is the bar’s radius and the gap; `lift`, a turn up off it.
export function wrap(start, lens, radii, c, clear, lift = 0) {
  const joints = [start.clone()];
  let dir = new THREE.Vector2(1, 0); // (y, z): straight out along the hand
  let at = start.clone();
  lens.forEach((len, i) => {
    const s = clear + radii[i];
    const w = at.clone().sub(c);
    const D = w.length();
    let want;
    if (D <= s + 1e-4) want = dir.clone().rotateAround(new THREE.Vector2(), -0.6);
    else {
      // the tangent point a quarter turn on, clockwise (curling in)
      const b = Math.acos(s / D);
      const t = w.clone().normalize().rotateAround(new THREE.Vector2(), -b).multiplyScalar(s).add(c);
      want = t.sub(at).normalize();
    }
    // (no joint bent past its furthest, nor back past straight)
    const turn = Math.atan2(dir.x * want.y - dir.y * want.x, dir.dot(want));
    const bend = Math.max(-BEND[i], Math.min(0.05, turn)) + (i === 0 ? lift : 0);
    dir = dir.rotateAround(new THREE.Vector2(), bend);
    at = at.clone().add(dir.clone().multiplyScalar(len));
    joints.push(at);
  });
  return joints;
}

// The hand round the bar: the palm lofted from the wrist to the knuckles,
// the fingers wrapped, the thumb along the bar’s near side, the knuckles’
// heads and the nails. `gap` is how far the fingers stand off the bar,
// `roll` turns the whole hand over it, `lift` raises the first finger.
function rightHand({ r = GRIP.r, gap = 0.0026, roll = 0, lift = 0, press = 0 } = {}) {
  const parts = [];
  // the bar where each finger’s plane cuts it (x = the finger’s)
  const barAt = (x) => {
    const s = x / GRIP.dir.x;
    return new V3().copy(GRIP.at).addScaledVector(GRIP.dir, s);
  };
  // (the skew stretches the bar’s cut a little along the finger)
  const clear = r / Math.cos(SKEW) ** 0.5 + gap;
  for (const [k, f] of FINGERS.entries()) {
    const c3 = barAt(f.x);
    const c = new THREE.Vector2(c3.y, c3.z);
    const radii = [f.r, f.r * 0.93, f.r * 0.86];
    const pts = wrap(new THREE.Vector2(f.y, -0.003), f.len, radii, c, clear, k === 0 ? lift : 0);
    // back into the hand’s frame, the finger turned in a little toward the middle
    const j = pts.map((p) => new V3(f.x + Math.sin(f.splay) * (p.x - f.y), p.x, p.y));
    for (let i = 0; i < 3; i++) parts.push(bone(j[i], j[i + 1], radii[i] * (i ? 0.98 : 1.05), radii[i] * 0.92, new V3(1, 0, 0), i ? fingerTint : rootTint));
    // the nail, on the back of the last bone toward its tip
    const tip = j[3].clone().lerp(j[2], 0.32);
    const along = new V3().subVectors(j[3], j[2]).normalize();
    const out = new V3(1, 0, 0).cross(along).normalize();
    parts.push(nail(tip.addScaledVector(out, radii[2] * 0.78), along, out, radii[2]));
    // the knuckle’s head, standing up over the joint on the back of the
    // hand, its crown catching the light and its sides falling into the
    // dips between the heads
    const head = new V3(j[0].x, j[0].y - 0.0068, j[0].z + 0.0083);
    parts.push(
      paint(new THREE.SphereGeometry(f.r * 1.02, 14, 10).scale(1.3, 1.2, 0.74).translate(head.x, head.y, head.z), (p, n) =>
        _c.copy(SKIN).lerp(TENDON, 0.55 * Math.max(0, n.z) ** 2).lerp(KNUCKLE, 0.45 * Math.abs(n.x) * Math.max(0, n.z + 0.3)),
      ),
    );
  }
  // the thumb: from its root by the wrist, along the bar’s near side, its
  // tip curled a little round it (pressed in on the squeeze)
  {
    const near = new V3(0, -0.9, -0.35).normalize(); // (off the bar toward the wrist, a little under)
    const side = new V3().crossVectors(GRIP.dir, near).normalize();
    const curls = [0.12, 0.55 + press * 0.12, 1.05 + press * 0.2];
    const lie = (s, k, curl) => {
      const off = near.clone().applyAxisAngle(GRIP.dir, -curl).multiplyScalar(r + gap + k);
      return new V3().copy(GRIP.at).addScaledVector(GRIP.dir, s).add(off);
    };
    const root = new V3(-0.019, 0.02, -0.012);
    const rr = [0.0118, 0.0106, 0.0098];
    const j = [root, lie(0.028, rr[0] - press * 0.002, curls[0]), lie(0.05, rr[1] - press * 0.002, curls[1]), lie(0.068, rr[2] - press * 0.002, curls[2])];
    for (let i = 0; i < 3; i++) parts.push(bone(j[i], j[i + 1], rr[i], rr[i] * 0.94, side, fingerTint));
    const along = new V3().subVectors(j[3], j[2]).normalize();
    const out = near.clone().applyAxisAngle(GRIP.dir, -curls[2]);
    out.addScaledVector(along, -out.dot(along)).normalize();
    parts.push(nail(j[3].clone().lerp(j[2], 0.3).addScaledVector(out, rr[2] * 0.8), along, out, rr[2] * 1.05));
  }
  // the palm: lofted from inside the cuff to the knuckles, cupped round the
  // bar, the ball of the thumb full on its side
  const rings = [];
  for (const [y, w, d0, d1, cx] of [
    [-0.024, 0.021, 0.013, 0.013, 0.001],
    [-0.012, 0.028, 0.018, 0.017, 0.001],
    [0.012, 0.033, 0.017, 0.02, 0.0],
    [0.035, 0.039, 0.016, 0.021, -0.001],
    [0.06, 0.042, 0.015, 0.018, 0],
    [0.08, 0.043, 0.0135, 0.014, 0.0005],
    [0.092, 0.04, 0.008, 0.008, 0.001],
  ]) {
    // (its end slanted with the knuckles: the first finger’s furthest out)
    rings.push({ c: new V3(cx, y, 0), x: new V3(1, 0, 0), z: new V3(0, 0, 1), w, d: d0, below: d1, p: 2.6, cup: y > 0 ? 0.25 : 0, thenar: y > 0 && y < 0.07 ? Math.sin((y / 0.07) * Math.PI) : 0, slant: new V3(0, -0.19 * Math.max(0, Math.min(1, (y - 0.035) / 0.045)), 0) });
  }
  const palm = loft(rings, { around: 30 });
  paint(palm, (p, n) => {
    _c.copy(n.z > -0.1 ? SKIN : PALM).lerp(KNUCKLE, n.z > 0.3 && p.y > 0.07 ? 0.3 : 0);
    if (n.z > 0.3) {
      // the four tendons fanning from the wrist to the knuckles, a ridge
      // each and a shallow groove between
      const k = THREE.MathUtils.clamp(p.y / 0.085, 0, 1);
      const d = Math.min(...FINGERS.map((f) => Math.abs(p.x - f.x * (0.45 + 0.55 * k))));
      const fade = THREE.MathUtils.smoothstep(p.y, 0.008, 0.03) * (1 - THREE.MathUtils.smoothstep(p.y, 0.068, 0.084));
      _c.lerp(TENDON, 0.5 * Math.exp(-((d / 0.0026) ** 2)) * fade).lerp(KNUCKLE, 0.18 * THREE.MathUtils.smoothstep(d, 0.0035, 0.007) * fade);
    } else if (n.z < -0.1) {
      // inside: the fold into the fingers, the hollow, the crease round the
      // ball of the thumb
      const fold = THREE.MathUtils.smoothstep(p.y, 0.07, 0.09);
      const hollow = Math.exp(-(((p.x - 0.004) / 0.013) ** 2 + ((p.y - 0.05) / 0.02) ** 2));
      const thenar = Math.exp(-(((p.x + 0.012 + (p.y - 0.03) * 0.25) / 0.0035) ** 2)) * THREE.MathUtils.smoothstep(p.y, 0.005, 0.03) * (1 - THREE.MathUtils.smoothstep(p.y, 0.06, 0.075));
      _c.lerp(FOLD, Math.min(0.7, 0.55 * fold + 0.25 * hollow + 0.35 * thenar));
    }
    return _c;
  });
  parts.push(palm);
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  // the whole hand rolled over the bar (the squeeze’s knuckles forward)
  if (roll) g.applyMatrix4(new THREE.Matrix4().makeTranslation(GRIP.at.x, GRIP.at.y, GRIP.at.z).multiply(new THREE.Matrix4().makeRotationAxis(GRIP.dir, roll)).multiply(new THREE.Matrix4().makeTranslation(-GRIP.at.x, -GRIP.at.y, -GRIP.at.z)));
  return g;
}

// a nail: a thin shell on a fingertip’s back, `along` the finger, facing `out`
function nail(at, along, out, r) {
  const g = new THREE.SphereGeometry(r * 0.78, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, 0.24, 1.25);
  const x = new V3().crossVectors(out, along).normalize();
  g.applyMatrix4(new THREE.Matrix4().makeBasis(x, out, along).setPosition(at));
  return paint(g, () => NAIL);
}

// A loft through rings: each { c, x, z, w, d, below, p, cup, thenar, slant }
// (the centre, the across and out axes, the half width, the half depth out
// and in, a superellipse’s power; a palm’s cupping, its thumb’s ball, and a
// lean along the loft by how far across). An
// indexed grid, `around` columns, closed round; uv u round and v along
// (by distance), normals smooth.
export function loft(rings, { around = 16 } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  let run = 0;
  const P = new V3();
  rings.forEach((R, i) => {
    if (i) run += R.c.distanceTo(rings[i - 1].c);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const k = 2 / (R.p ?? 2);
      let px = Math.sign(ca) * Math.abs(ca) ** k * R.w;
      let pz = Math.sign(sa) * Math.abs(sa) ** k * (sa < 0 ? (R.below ?? R.d) : R.d);
      // (a palm’s edges curl under, round what it holds; its thumb’s ball bulges under the thumb’s side)
      if (R.cup) pz -= R.cup * (px / R.w) ** 2 * R.w * 0.35;
      if (R.thenar && sa < 0 && ca < 0) pz -= R.thenar * 0.009 * (-ca) * -sa;
      P.copy(R.c).addScaledVector(R.x, px).addScaledVector(R.z, pz);
      if (R.slant) P.addScaledVector(R.slant, px);
      pos.push(P.x, P.y, P.z);
      uv.push(j / around, run);
    }
  });
  const cols = around + 1;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < around; j++) {
      const a = i * cols + j;
      const b = a + cols;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (the seam round each ring shares one normal, so it doesn’t show)
  const n = g.attributes.normal;
  for (let i = 0; i < rings.length; i++) {
    const a = i * cols;
    const b = a + around;
    const x = n.getX(a) + n.getX(b);
    const y = n.getY(a) + n.getY(b);
    const z = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

// mirror a non-indexed geometry across x, its triangles turned back to face out
export function mirrorX(g) {
  g.scale(-1, 1, 1);
  for (const key of ['position', 'normal', 'uv', 'color']) {
    const a = g.attributes[key];
    if (!a) continue;
    const s = a.itemSize;
    for (let t = 0; t < a.count; t += 3)
      for (let k = 0; k < s; k++) {
        const v = a.array[(t + 1) * s + k];
        a.array[(t + 1) * s + k] = a.array[(t + 2) * s + k];
        a.array[(t + 2) * s + k] = v;
      }
  }
  return g;
}

// Bend a hand made round a straight bar round a curved one (the rim): what
// holds the bar drawn in toward the curve’s centre (`R` away `toward`, in
// the hand’s frame) by as far as the curve falls from the straight there,
// so the thumb’s tip and the little finger lie on the rim as the middle
// does; the back of the hand and the wrist, off the bar, left as they are.
function bendRound(g, dir, R, toward) {
  const p = g.attributes.position;
  const v = new V3();
  const d = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    d.subVectors(v, GRIP.at);
    const s = d.dot(dir);
    const off = d.addScaledVector(dir, -s).length();
    const k = 1 - THREE.MathUtils.smoothstep(off, 0.035, 0.065);
    if (k <= 0) continue;
    v.addScaledVector(toward, k * (R - Math.sqrt(Math.max(0, R * R - s * s))));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export function handGeometry({ left = false, r = GRIP.r, curve = null } = {}) {
  const dir = GRIP.dir.clone();
  if (left) dir.x = -dir.x;
  const make = (o) => {
    const g = rightHand({ r, ...o });
    if (left) mirrorX(g);
    return curve ? bendRound(g, dir, curve.R, curve.toward) : g;
  };
  const base = make({});
  const squeeze = make({ gap: -0.0004, roll: 0.07, press: 1 });
  // (only the right hand taps: the left keeps its grip)
  const tap = left ? base.clone() : make({ lift: 0.5, gap: 0.0026 });
  base.morphAttributes.position = [squeeze.attributes.position, tap.attributes.position];
  base.morphAttributes.normal = [squeeze.attributes.normal, tap.attributes.normal];
  base.morphTargetsRelative = false;
  base.computeBoundingSphere();
  return base;
}

export function bothHands(left, right) {
  // (each hand’s shapes in the three slots: its own where it has one, else as it rests)
  const slots = (g, own) => {
    for (const key of ['position', 'normal']) g.morphAttributes[key] = own.map((i) => (i < 0 ? g.attributes[key] : g.morphAttributes[key][i]).clone());
  };
  slots(left, [0, -1, -1]);
  slots(right, [-1, 0, 1]);
  const g = mergeGeometries([left, right]);
  const n = left.attributes.position.count;
  const index = new Uint16Array(g.attributes.position.count * 4);
  const weight = new Float32Array(g.attributes.position.count * 4);
  for (let i = 0; i < g.attributes.position.count; i++) {
    index[i * 4] = i < n ? 0 : 1;
    weight[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  left.dispose();
  right.dispose();
  return g;
}
