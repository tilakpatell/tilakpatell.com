// The things the wand, the broom and the lessons handle: the knockables
// Leviosa lifts (a feather, a stone, a chair, a pumpkin), a brazier for
// Incendio, a chest for Alohomora, the wand itself, and the props the cast
// lane is making as models (a broom, the Snitch, the Quaffle, a Bludger, a
// cauldron, a Mandrake pot, Buckbeak). Until a model is in, each is drawn
// here from the house’s materials, the boats’ way (world/boats.js): painted
// parts merged into one geometry a prop. A model in, its row below names
// its file, and the prop is that model from then on: the swap is one line.
//
//   PROPS → { [kind]: { glb, make } }
//   makeProp(kind, { house, rt, tint }) → a THREE.Group (the stand-in at once;
//     the model swapped in when it comes), with userData.kind and, where a
//     part moves, userData.parts (the Snitch’s wings, the chest’s lid, the
//     brazier’s fire’s seat, the Mandrake’s root, the broom’s stirrups)
//   BROOM_FORM, shaftY(z), shaftR(z), STIRRUP_DROP → the broom’s shape, for the
//     rider sat on it (play/ride.js)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { lumpy } from '../../../lib/three/grain';

// a part plain (position and normal) and painted one colour, as world/boats.js paints
function paint(g, colour) {
  const p = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(p.attributes)) if (name !== 'position' && name !== 'normal') p.deleteAttribute(name);
  if (!p.attributes.normal) p.computeVertexNormals();
  const c = new THREE.Color().setStyle(colour, THREE.SRGBColorSpace);
  const a = new Float32Array(p.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  p.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return p;
}
const merged = (parts) => mergeGeometries(parts.map(([g, c]) => paint(g, c)));
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);

const mats = new WeakMap();
// one house material for every stand-in (vertex colours), one a house
function woodOf(house) {
  if (!mats.has(house)) mats.set(house, house?.material ? house.material({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
  return mats.get(house);
}
const mesh = (g, house, cast = true) => {
  const m = new THREE.Mesh(g, woodOf(house));
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
};

// The stand-ins, each standing on y = 0 (or, held things, about its grip)

function feather(house) {
  // a quill: a long vane either side of the shaft, curving a little
  const vane = new THREE.PlaneGeometry(0.06, 0.3, 1, 6);
  const pos = vane.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.02 * Math.sin((pos.getY(i) + 0.15) * 6));
  return mesh(merged([[at(vane, 0, 0.17, 0, -Math.PI / 2), '#f2efe6'], [at(new THREE.CylinderGeometry(0.003, 0.004, 0.36, 4), 0, 0.17, 0, -Math.PI / 2), '#d8cfb8']]), house, false);
}

function stone(house) {
  const g = lumpy(0.18, { detail: 2, amount: 0.28, seed: 3 }).scale(1, 0.72, 0.9).translate(0, 0.13, 0);
  return mesh(merged([[g, '#77746c']]), house);
}

function chair(house) {
  const parts = [[new THREE.BoxGeometry(0.46, 0.05, 0.44).translate(0, 0.46, 0), '#6b4a30']];
  for (const [x, z] of [
    [-0.2, -0.19],
    [0.2, -0.19],
    [-0.2, 0.19],
    [0.2, 0.19],
  ])
    parts.push([new THREE.BoxGeometry(0.045, 0.46, 0.045).translate(x, 0.23, z), '#563a24']);
  for (const x of [-0.2, 0.2]) parts.push([new THREE.BoxGeometry(0.045, 0.5, 0.045).translate(x, 0.72, 0.19), '#563a24']);
  parts.push([new THREE.BoxGeometry(0.42, 0.18, 0.03).translate(0, 0.86, 0.19), '#6b4a30']);
  return mesh(merged(parts), house);
}

function pumpkin(house, { size = 0.5 } = {}) {
  // ridged: a sphere pushed in along its ribs
  const g = new THREE.SphereGeometry(size, 24, 14);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const k = 1 - 0.06 * Math.abs(Math.cos(a * 5)) ** 0.5;
    p.setXYZ(i, v.x * k, v.y * 0.72, v.z * k);
  }
  g.computeVertexNormals();
  g.translate(0, size * 0.72, 0);
  return mesh(merged([[g, '#d8762a'], [new THREE.CylinderGeometry(0.03, 0.05, 0.14, 6).translate(0, size * 1.44 + 0.05, 0), '#4f5a2a']]), house);
}

function brazier(house) {
  // a wrought-iron fire basket on three splayed legs: a ring round them low down, the bowl’s rim
  // and its bars, the grate with its coals; the fire’s seat at the rim
  const IRON = '#24221f';
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new THREE.CylinderGeometry(0.022, 0.03, 1.2, 6).translate(0, 0.6, 0).rotateZ(0.17).rotateY(-a);
    parts.push([leg.translate(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3), IRON]);
    parts.push([new THREE.SphereGeometry(0.045, 6, 5).scale(1, 0.5, 1).translate(Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3), IRON]);
  }
  parts.push([new THREE.TorusGeometry(0.2, 0.014, 5, 16).rotateX(Math.PI / 2).translate(0, 0.45, 0), IRON]);
  parts.push([new THREE.CylinderGeometry(0.3, 0.15, 0.26, 14, 1, true).translate(0, 1.2, 0), '#2c2925']);
  parts.push([new THREE.CylinderGeometry(0.16, 0.16, 0.03, 14).translate(0, 1.08, 0), '#2c2925']);
  parts.push([new THREE.TorusGeometry(0.3, 0.024, 6, 18).rotateX(Math.PI / 2).translate(0, 1.33, 0), IRON]);
  parts.push([new THREE.TorusGeometry(0.225, 0.016, 5, 16).rotateX(Math.PI / 2).translate(0, 1.2, 0), IRON]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push([new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4).rotateZ(-0.5).rotateY(-a).translate(Math.cos(a) * 0.235, 1.2, Math.sin(a) * 0.235), IRON]);
  }
  // the coals heaped in it, the hot ones in the middle
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = i < 3 ? 0.05 : 0.15;
    parts.push([lumpy(0.07 + (i % 3) * 0.015, { detail: 1, amount: 0.3, seed: i + 1 }).rotateY(a).translate(Math.cos(a) * r, 1.17 + (i < 3 ? 0.08 : 0.02), Math.sin(a) * r), i < 3 ? '#5a2a18' : '#2a1f1a']);
  }
  const group = new THREE.Group();
  group.add(mesh(merged(parts), house));
  const seat = new THREE.Object3D();
  seat.position.set(0, 1.28, 0);
  group.add(seat);
  group.userData.parts = { fire: seat };
  return group;
}

function chest(house) {
  // planked oak in iron: bands round it, studs at the corners, a lock plate and its hasp, a ring at each end
  const OAK = '#5a3c25';
  const IRON = '#2a2622';
  const body = [[new THREE.BoxGeometry(0.8, 0.42, 0.5).translate(0, 0.21, 0), OAK]];
  for (const y of [0.14, 0.28]) body.push([new THREE.BoxGeometry(0.806, 0.008, 0.506).translate(0, y, 0), '#3a2617']);
  for (const x of [-0.27, 0.27]) body.push([new THREE.BoxGeometry(0.06, 0.43, 0.52).translate(x, 0.215, 0), IRON]);
  body.push([new THREE.BoxGeometry(0.84, 0.05, 0.54).translate(0, 0.025, 0), IRON]);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) for (const y of [0.08, 0.36]) body.push([new THREE.SphereGeometry(0.018, 6, 4).translate(x * 0.27, y, z * 0.262), '#8a8478']);
    body.push([new THREE.TorusGeometry(0.06, 0.012, 5, 10).rotateY(Math.PI / 2).translate(x * 0.415, 0.24, 0), IRON]);
    body.push([new THREE.BoxGeometry(0.02, 0.05, 0.08).translate(x * 0.405, 0.3, 0), IRON]);
  }
  body.push([new THREE.BoxGeometry(0.12, 0.14, 0.02).translate(0, 0.33, 0.258), '#b08a3a']);
  body.push([new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8).rotateX(Math.PI / 2).translate(0, 0.32, 0.268), '#1c1a18']);
  const lidParts = [
    [new THREE.CylinderGeometry(0.25, 0.25, 0.8, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 1).translate(0, 0, 0.25), '#6a4830'],
    [new THREE.BoxGeometry(0.82, 0.04, 0.52).translate(0, 0.012, 0.25), IRON],
    [new THREE.BoxGeometry(0.05, 0.1, 0.02).translate(0, 0.0, 0.512), '#b08a3a'],
  ];
  for (const x of [-0.27, 0.27]) lidParts.push([new THREE.CylinderGeometry(0.256, 0.256, 0.06, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 1).translate(x, 0, 0.25), IRON]);
  const group = new THREE.Group();
  group.add(mesh(merged(body), house));
  // the lid hinged along the back edge
  const lid = new THREE.Group();
  lid.position.set(0, 0.42, -0.25);
  lid.add(mesh(merged(lidParts), house));
  group.add(lid);
  group.userData.parts = { lid };
  return group;
}

// the wand: about 28 cm, its tip at +z, its grip at the origin
export function wandGeometry(wood = '#5a3d27') {
  return merged([
    [new THREE.CylinderGeometry(0.004, 0.0075, 0.24, 7).rotateX(Math.PI / 2).translate(0, 0, 0.13), wood],
    [new THREE.CylinderGeometry(0.0095, 0.009, 0.07, 8).rotateX(Math.PI / 2).translate(0, 0, -0.015), '#3a271a'],
    [new THREE.SphereGeometry(0.0105, 8, 6).translate(0, 0, -0.05), '#3a271a'],
    [new THREE.TorusGeometry(0.0092, 0.0018, 4, 10).translate(0, 0, 0.02), '#2c1f15'],
  ]);
}

// The broom, in its own frame: the shaft along +z (its handle forward), the
// seat `seat` metres along it (play/broom.js sets the prop that far ahead of
// the rider’s frame, so the seat is the frame’s origin), the brush bound at
// its tail. A racing broom’s, after the films’ shape and not any one of
// theirs: a long tapered shaft of polished wood that lifts a little toward
// the handle, brass at its tip and its binding, and a brush of birch drawn
// tight at the binding, swelling to a teardrop and trimmed ragged at the
// tail. The stirrups ride clamps on the shaft just ahead of the brush and
// fold back along it (play/ride.js sets where they stand and how far they
// swing down: under the rider’s own feet).
export const BROOM_FORM = Object.freeze({
  seat: -0.3, // the seat, along the shaft
  tail: -0.72, // where the shaft goes into the binding
  tip: 0.6, // the handle’s end (a first-year’s broom: the hands a hand’s breadth or two short of it)
  bound: -0.66, // where the brush is bound
  brush: 0.64, // its length behind the binding
  arm: 0.32, // a stirrup’s arm, clamp to peg
  peg: 0.1, // the peg’s middle, out from the shaft
  folded: 1.42, // radians: a stirrup folded back along the shaft
});

// the shaft’s height over its line and its radius at z (in the broom’s frame): straight under the
// rider, lifting toward the handle, a little thicker at the brush than at the tip
export const shaftY = (z) => (z > 0.1 ? 0.05 * ((z - 0.1) / (BROOM_FORM.tip - 0.1)) ** 2 : 0);
export const shaftR = (z) => 0.0225 + (0.0165 - 0.0225) * Math.min(1, Math.max(0, (z - BROOM_FORM.tail) / (BROOM_FORM.tip - BROOM_FORM.tail)));

// how far under its clamp a stirrup’s peg stands, the arm leaning out to it
export const STIRRUP_DROP = BROOM_FORM.arm * Math.cos(Math.atan2(BROOM_FORM.peg - 0.02, BROOM_FORM.arm));

// the brush’s radius t of the way back from its binding: tight at the binding, a teardrop, the tail a little in
const brushR = (t) => 0.028 + 0.092 * (1 - (1 - t) ** 2.2) * (1 - 0.42 * t ** 3);

// a little hash, so every broom’s twigs fall the same way
const jit = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function shaftParts() {
  const F = BROOM_FORM;
  const len = F.tip - F.tail;
  const g = new THREE.CylinderGeometry(1, 1, len, 16, 28).rotateX(Math.PI / 2).translate(0, 0, F.tail + len / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const r = shaftR(z);
    p.setXYZ(i, p.getX(i) * r, p.getY(i) * r + shaftY(z), z);
  }
  g.computeVertexNormals();
  const brass = '#b08a3e';
  const ring = (z, r, l, colour) => [new THREE.CylinderGeometry(r, r, l, 16).rotateX(Math.PI / 2).translate(0, shaftY(z), z), colour];
  return [
    [g, '#5b3a22'],
    // the handle’s end: a turned knob, and a brass ferrule behind it
    [new THREE.SphereGeometry(0.0185, 16, 12).scale(1, 1, 1.25).translate(0, shaftY(F.tip), F.tip + 0.004), '#3e2715'],
    ring(F.tip - 0.075, shaftR(F.tip - 0.075) + 0.0022, 0.018, brass),
    ring(F.tip - 0.105, shaftR(F.tip - 0.105) + 0.0016, 0.006, brass),
    // the collar where the shaft goes into the brush
    [new THREE.CylinderGeometry(0.03, 0.026, 0.05, 16).rotateX(Math.PI / 2).translate(0, 0, F.bound + 0.03), brass],
  ];
}

// the brush: a core so it reads full, and over it the twigs, each a strand from the binding to the
// ragged tail, following the teardrop at its own depth in the bundle with a little curl of its own;
// bound in brass at the binding and once in iron a hand back
function brushParts(n = 64) {
  const F = BROOM_FORM;
  const zAt = (t) => F.bound - t * F.brush;
  const parts = [];
  const core = [new THREE.Vector2(0, zAt(0) + 0.01)];
  for (let k = 0; k <= 14; k++) core.push(new THREE.Vector2(brushR(k / 14) * 0.8, zAt(k / 14)));
  core.push(new THREE.Vector2(0, zAt(1) + 0.02));
  parts.push([new THREE.LatheGeometry(core, 16).rotateX(Math.PI / 2), '#4e3a24']);
  const shades = ['#8a6a3a', '#a27e4a', '#6e5230', '#b9925a'];
  for (let i = 0; i < n; i++) {
    const a0 = i * 2.39996;
    const depth = 0.5 + 0.5 * Math.sqrt((i + 0.5) / n); // (the outer ones the most: they’re what is seen)
    const reach = 0.9 + jit(i, 1) * 0.14; // (the tail trimmed ragged)
    const curl = (jit(i, 2) - 0.5) * 0.5;
    const g = new THREE.CylinderGeometry(0.0042, 0.0018, 1, 5, 8, true); // faceted: a twig a few millimetres across, seen as a line
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const t = (0.5 - p.getY(v)) * reach;
      const a = a0 + curl * t;
      const r = brushR(Math.min(1, t)) * depth;
      p.setXYZ(v, Math.cos(a) * r + p.getX(v), Math.sin(a) * r + p.getZ(v), zAt(t));
    }
    g.computeVertexNormals();
    parts.push([g, shades[i % shades.length]]);
  }
  const band = (t, extra, l, colour) => [new THREE.CylinderGeometry(brushR(t) + extra, brushR(t) + extra, l, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, zAt(t)), colour];
  parts.push(band(0.035, 0.004, 0.035, '#b08a3e'), band(0.17, 0.003, 0.022, '#3a3a40'));
  return parts;
}

// a stirrup, about its clamp on the shaft (side 1 the broom’s left, +x): a ring round the shaft, an
// iron arm down to a peg that stands out from it, the peg’s end turned up so a foot stays on it
function stirrupGeometry(side) {
  const F = BROOM_FORM;
  const r = shaftR(F.bound + 0.1) + 0.004;
  const arm = new THREE.CylinderGeometry(0.0065, 0.0075, F.arm, 12).translate(0, -F.arm / 2, 0);
  // (leaning out from the clamp to the peg)
  arm.rotateZ(side * Math.atan2(F.peg - 0.02, F.arm)).translate(side * 0.02, 0, 0);
  const foot = -STIRRUP_DROP;
  return merged([
    [new THREE.TorusGeometry(r, 0.0045, 8, 16), '#3a3a40'],
    [arm, '#3a3a40'],
    [new THREE.CylinderGeometry(0.009, 0.009, 0.075, 12).rotateZ(Math.PI / 2).translate(side * F.peg, foot, 0), '#3a3a40'],
    [new THREE.CylinderGeometry(0.006, 0.006, 0.03, 12).translate(side * (F.peg + 0.038), foot + 0.013, 0), '#3a3a40'],
  ]);
}
// a first-year’s school hat, blown off: a soft point leaning over a wide brim (play/air.js’s finds)
function hat(house) {
  const cone = new THREE.ConeGeometry(0.2, 0.46, 12, 4, true).translate(0, 0.25, 0);
  const pos = cone.attributes.position;
  // (the point flops over a little, the higher the more)
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, pos.getY(i) - 0.1) / 0.38;
    pos.setX(i, pos.getX(i) + k * k * 0.12);
  }
  return mesh(merged([[cone, '#1d1b22'], [new THREE.CylinderGeometry(0.36, 0.38, 0.025, 16).translate(0, 0.02, 0), '#1d1b22'], [new THREE.CylinderGeometry(0.205, 0.205, 0.05, 12, 1, true).translate(0, 0.06, 0), '#5a4a3a']]), house);
}

function broom(house) {
  // the shaft and the brush in one draw; the two stirrups each on a pivot at its clamp (folded till ridden)
  const group = new THREE.Group();
  group.add(mesh(merged([...shaftParts(), ...brushParts()]), house));
  const stirrups = [1, -1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, BROOM_FORM.bound + 0.1);
    pivot.rotation.x = BROOM_FORM.folded;
    pivot.add(mesh(stirrupGeometry(side), house));
    group.add(pivot);
    return pivot;
  });
  group.userData.parts = { stirrups };
  return group;
}

// a wing of the Snitch: five feathers fanned from the root (at the origin, out along +x), each a
// blade with a thickness and a spine, so it is a wing from any side and not a card
function snitchWing() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.2;
    const len = 0.17 - Math.abs(i - 2) * 0.022;
    const f = new THREE.ConeGeometry(0.017, len, 5).rotateZ(-Math.PI / 2).scale(1, 0.14, 1).translate(len / 2 + 0.02, 0, 0);
    f.rotateY(a).rotateX((i - 2) * 0.12);
    parts.push(f);
    parts.push(new THREE.CylinderGeometry(0.0016, 0.0022, len, 4).rotateZ(-Math.PI / 2).translate(len / 2 + 0.02, 0.002, 0).rotateY(a));
  }
  parts.push(new THREE.SphereGeometry(0.012, 6, 5).translate(0.018, 0, 0));
  return mergeGeometries(parts.map((g) => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(q.attributes)) if (name !== 'position' && name !== 'normal') q.deleteAttribute(name);
    return q;
  }));
}

function snitch() {
  // gold that glows (over 1: the house bloom takes it): the ball, the band round it and the
  // sockets its wings sit in; and two wings of feathers
  const group = new THREE.Group();
  const gold = new MeshBasicNodeMaterial({ color: new THREE.Color(1, 0.78, 0.3).multiplyScalar(2.2) });
  const dark = new MeshBasicNodeMaterial({ color: new THREE.Color(0.75, 0.5, 0.14).multiplyScalar(1.2) });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), gold));
  const chase = mergeGeometries([
    new THREE.TorusGeometry(0.0455, 0.0035, 5, 20),
    new THREE.TorusGeometry(0.0455, 0.0025, 5, 20).rotateX(Math.PI / 2),
    ...[-1, 1].map((x) => new THREE.TorusGeometry(0.014, 0.004, 5, 10).rotateY(Math.PI / 2).translate(x * 0.043, 0, 0)),
  ]);
  group.add(new THREE.Mesh(chase, dark));
  const wingMat = new MeshBasicNodeMaterial({ color: new THREE.Color(1, 0.95, 0.8).multiplyScalar(1.5), side: THREE.DoubleSide });
  const wingG = snitchWing().translate(0.03, 0, 0);
  const wings = [1, -1].map((s) => {
    const w = new THREE.Mesh(wingG, wingMat);
    w.scale.x = s;
    group.add(w);
    return w;
  });
  group.userData.parts = { wings };
  return group;
}

// a player on a broom, for the match: the broom, a robe sitting astride it,
// the head, and the house’s colour at the collar and on the robe’s hem
// (`tint`). The cast lane’s students on the shared skeleton, seated, take
// its place when they come.
function rider(house, { tint = '#7f0909' } = {}) {
  const robe = new THREE.ConeGeometry(0.3, 0.8, 10, 1, true).translate(0, 0.32, -0.3);
  const hem = new THREE.CylinderGeometry(0.305, 0.31, 0.07, 10, 1, true).translate(0, -0.05, -0.3);
  const shoulders = new THREE.SphereGeometry(0.17, 10, 6).scale(1.2, 0.7, 0.9).translate(0, 0.68, -0.28);
  const collar = new THREE.TorusGeometry(0.1, 0.035, 6, 12).rotateX(Math.PI / 2).translate(0, 0.78, -0.27);
  const head = new THREE.SphereGeometry(0.12, 12, 8).translate(0, 0.92, -0.26);
  const hair = new THREE.SphereGeometry(0.125, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.94, -0.28);
  // the hands on the shaft, ahead of the body
  const hands = [-0.05, 0.05].map((x) => [new THREE.SphereGeometry(0.04, 6, 4).translate(x, 0.04, 0.12), '#e0b896']);
  return mesh(
    merged([
      ...shaftParts(),
      ...brushParts(24),
      [robe, '#1e1c22'],
      [hem, tint],
      [shoulders, '#1e1c22'],
      [collar, tint],
      [head, '#e0b896'],
      [hair, '#4a3222'],
      ...hands,
    ]),
    house,
  );
}

// someone standing in their robes, for a lesson with nobody of the cast
// lane’s yet to stand there (the duel’s other side): robe, collar in the
// house’s colour (`tint`), head and hair, the wand hand out in front.
// The cast’s figures on the shared skeleton take its place when they come.
function student(house, { tint = '#1a472a' } = {}) {
  const robe = new THREE.ConeGeometry(0.3, 1.15, 12, 1, true).translate(0, 0.62, 0);
  const shoulders = new THREE.SphereGeometry(0.19, 12, 8).scale(1.15, 0.7, 0.85).translate(0, 1.16, 0);
  const collar = new THREE.TorusGeometry(0.1, 0.035, 6, 12).rotateX(Math.PI / 2).translate(0, 1.26, 0.01);
  const head = new THREE.SphereGeometry(0.115, 14, 10).translate(0, 1.38, 0.01);
  const hair = new THREE.SphereGeometry(0.12, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.4, -0.005);
  const arm = new THREE.CylinderGeometry(0.045, 0.05, 0.5, 6).rotateX(Math.PI / 2 - 0.5).translate(0.2, 1.02, 0.2);
  const hand = new THREE.SphereGeometry(0.045, 6, 4).translate(0.2, 0.9, 0.43);
  return mesh(
    merged([
      [robe, '#1e1c22'],
      [shoulders, '#1e1c22'],
      [collar, tint],
      [head, '#e6c4a6'],
      [hair, '#e8dca0'],
      [arm, '#1e1c22'],
      [hand, '#e6c4a6'],
    ]),
    house,
  );
}

const ball = (house, r, colour) => mesh(merged([[new THREE.SphereGeometry(r, 18, 12), colour]]), house);

function cauldron(house) {
  const pot = new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, Math.PI * 0.18, Math.PI * 0.82).translate(0, 0.42, 0);
  const group = new THREE.Group();
  group.add(
    mesh(
      merged([
        [pot, '#1d1d1f'],
        [new THREE.TorusGeometry(0.36, 0.035, 6, 20).rotateX(Math.PI / 2).translate(0, 0.76, 0), '#2a2a2c'],
        // (a lip turned out round the rim, a lug and a ring to lift it by at each side, a band round its belly)
        [new THREE.TorusGeometry(0.39, 0.018, 5, 20).rotateX(Math.PI / 2).translate(0, 0.785, 0), '#1d1d1f'],
        [new THREE.TorusGeometry(0.423, 0.012, 4, 22).rotateX(Math.PI / 2).translate(0, 0.44, 0), '#2a2a2c'],
        ...[-1, 1].flatMap((x) => [
          [new THREE.BoxGeometry(0.05, 0.06, 0.05).translate(x * 0.4, 0.66, 0), '#2a2a2c'],
          [new THREE.TorusGeometry(0.07, 0.012, 5, 12).rotateY(Math.PI / 2).rotateZ(x * 0.5).translate(x * 0.46, 0.6, 0), '#2a2a2c'],
        ]),
        ...[0, 1, 2].map((i) => [new THREE.CylinderGeometry(0.03, 0.04, 0.16, 6).translate(Math.cos((i * Math.PI * 2) / 3) * 0.26, 0.06, Math.sin((i * Math.PI * 2) / 3) * 0.26), '#1d1d1f']),
      ]),
      house,
    ),
  );
  // the brew’s surface, its colour the lesson’s
  const brew = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2).translate(0, 0.7, 0), new MeshBasicNodeMaterial({ color: '#2f3a40' }));
  group.add(brew);
  group.userData.parts = { brew };
  return group;
}

function mandrakePot(house) {
  const group = new THREE.Group();
  group.add(
    mesh(
      merged([
        [new THREE.CylinderGeometry(0.2, 0.14, 0.3, 14).translate(0, 0.15, 0), '#a8583a'],
        [new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14).translate(0, 0.29, 0), '#3a2a1c'],
      ]),
      house,
    ),
  );
  // the root, pulled up and pushed down by the lesson
  const root = new THREE.Group();
  root.add(
    mesh(
      merged([
        [new THREE.SphereGeometry(0.08, 10, 8).scale(1, 1.3, 1), '#a88aa0'],
        [new THREE.SphereGeometry(0.05, 8, 6).translate(0, 0.12, 0), '#a88aa0'],
        ...[0, 1, 2, 3].map((i) => [new THREE.ConeGeometry(0.04, 0.22, 4).translate(0, 0.11, 0).rotateZ((i - 1.5) * 0.35).translate(0, 0.16, 0), '#4f7a3a']),
      ]),
      house,
      false,
    ),
  );
  root.position.y = 0.22;
  group.add(root);
  group.userData.parts = { root };
  return group;
}

function buckbeak(house) {
  // a stand-in only: a grey body, the eagle’s head and wings, four legs
  const parts = [
    [new THREE.SphereGeometry(0.55, 14, 10).scale(1, 0.75, 1.6).translate(0, 1.25, 0), '#8a8580'],
    [new THREE.SphereGeometry(0.26, 12, 8).translate(0, 1.95, 0.85), '#d8d2c6'],
    [new THREE.ConeGeometry(0.08, 0.24, 6).rotateX(Math.PI / 2).translate(0, 1.92, 1.15), '#c8a040'],
    [new THREE.BoxGeometry(1.6, 0.06, 0.7).translate(-0.9, 1.45, 0).rotateZ(0.25), '#7a7570'],
    [new THREE.BoxGeometry(1.6, 0.06, 0.7).translate(0.9, 1.45, 0).rotateZ(-0.25), '#7a7570'],
    [new THREE.CylinderGeometry(0.16, 0.12, 0.6, 8).rotateX(-0.6).translate(0, 1.6, 0.6), '#d0cabe'],
  ];
  for (const [x, z] of [
    [-0.25, 0.55],
    [0.25, 0.55],
    [-0.25, -0.55],
    [0.25, -0.55],
  ])
    parts.push([new THREE.CylinderGeometry(0.07, 0.05, 0.95, 6).translate(x, 0.48, z), z > 0 ? '#c8a040' : '#7a7570']);
  return mesh(merged(parts), house);
}

// What the cast lane is making as a model, and where it will be: until it
// is in, null, and the stand-in below draws it.
// (hogwarts props) Lane B’s models go in here, one line each as they land
export const PROPS = {
  feather: { glb: null, make: feather },
  stone: { glb: null, make: stone },
  chair: { glb: null, make: chair },
  pumpkin: { glb: null, make: pumpkin },
  brazier: { glb: null, make: brazier },
  chest: { glb: null, make: chest },
  broom: { glb: null, make: broom }, // (models/hogwarts/props/broom.glb)
  hat: { glb: null, make: hat }, // a first-year’s hat the wind took (play/air.js)
  snitch: { glb: null, make: snitch }, // (models/hogwarts/props/snitch.glb)
  quaffle: { glb: null, make: (h) => ball(h, 0.16, '#8a2a22') }, // (models/hogwarts/props/quaffle.glb)
  bludger: { glb: null, make: (h) => ball(h, 0.13, '#1c1c1e') }, // (models/hogwarts/props/bludger.glb)
  cauldron: { glb: null, make: cauldron }, // (models/hogwarts/props/cauldron.glb)
  mandrake: { glb: null, make: mandrakePot }, // (models/hogwarts/props/mandrake.glb)
  buckbeak: { glb: '/models/hogwarts/props/buckbeak.glb', make: buckbeak }, // (made with Meshy from words: scripts/hogwarts-cast-meshy.mjs's BEASTS)
  rider: { glb: null, make: rider }, // a student, seated on a broom: Lane B’s cast
  student: { glb: null, make: student }, // a student standing, wand out: Lane B’s cast
};

export function makeProp(kind, { house = null, rt = null, tint } = {}) {
  const row = PROPS[kind];
  if (!row) throw new Error(`props: no '${kind}'`);
  const group = new THREE.Group();
  group.name = `hogwarts-${kind}`;
  const stand = row.make(house, { tint });
  group.add(stand);
  group.userData.kind = kind;
  group.userData.parts = stand.userData?.parts ?? null;
  // the model, when there is one, takes the stand-in’s place (its parts,
  // where the model names them, the same way)
  if (row.glb && rt?.assets?.gltf) {
    Promise.resolve(rt.assets.gltf(row.glb))
      .then((got) => {
        if (!got?.scene || !group.parent) return;
        const model = got.scene.clone(true);
        group.remove(stand);
        group.add(model);
        const named = (n) => model.getObjectByName(n) ?? null;
        if (group.userData.parts) for (const k of Object.keys(group.userData.parts)) group.userData.parts[k] = named(k) ?? group.userData.parts[k];
      })
      .catch(() => {});
  }
  return group;
}

// The wand’s first things, laid out beside a place (the shore by the
// jetty, until the lessons’ rooms are in): two stones, a feather on a
// chair, a pumpkin, a brazier to light, a broom on the shingle and two
// chests, one that may be opened and one of Filch’s that may not. `at` is [x, z], `yaw` the way
// the place faces; each lies on the floor there.
export function practiceSet({ at: [ax, az], yaw = 0, floorAt = () => 0, house = null, rt = null }) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // (in the place’s own frame, x to the right and z ahead: the walk’s yaw
  // looks along (−sin, −cos), as a camera’s does)
  const put = (x, z) => [ax + x * c - z * s, az - x * s - z * c];
  const rows = [
    { id: 'stone-1', kind: 'stone', x: 1.6, z: 5.6, r: 0.25, mid: 0.13 },
    { id: 'stone-2', kind: 'stone', x: 2.3, z: 6.3, r: 0.25, mid: 0.13 },
    { id: 'chair', kind: 'chair', x: 3.4, z: 4.8, r: 0.45, mid: 0.5 },
    { id: 'feather', kind: 'feather', x: 3.4, z: 4.8, r: 0.2, mid: 0.02, lift: 0.49 },
    { id: 'pumpkin', kind: 'pumpkin', x: 4.8, z: 6.8, r: 0.55, mid: 0.36 },
    { id: 'brazier', kind: 'brazier', x: -2.6, z: 5.2, r: 0.35, mid: 1.15, burns: 'brazier' },
    { id: 'chest', kind: 'chest', x: -3.9, z: 4.2, r: 0.45, mid: 0.25, locked: true, allowed: true },
    { id: 'broom', kind: 'broom', x: -1.4, z: 3.2, r: 0.5, mid: 0.06, lift: 0.12 },
    { id: 'filch-chest', kind: 'chest', x: -5.2, z: 5.6, r: 0.45, mid: 0.25, locked: true, allowed: false, why: 'Filch’s, by the padlock. It stays shut, and so had you better.' },
  ];
  return rows.map((r) => {
    const object = makeProp(r.kind, { house, rt });
    const [x, z] = put(r.x, r.z);
    object.position.set(x, floorAt(x, z) + (r.lift ?? 0), z);
    object.rotation.y = yaw + r.x * 0.7;
    // (a brazier is Incendio’s as a torch is: the rules call it one)
    return { id: r.id, kind: r.burns ? 'torch' : r.kind, object, r: r.r, mid: r.mid, locked: r.locked, allowed: r.allowed, why: r.why, fire: object.userData.parts?.fire ?? null };
  });
}
