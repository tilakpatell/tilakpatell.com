// The things that come out of the Curve Rift's portal, built (portalSpill.js
// throws them about; portalSpillPlan.js says which and where): somebody's
// couch, a telly still on, a flask of something green, a pickle, a blue box
// with a red button on it, a mailbox; and those out of the way home by the
// Citadel: a plumbus, a box of Simple Rick's wafers, a dropped portal gun. Each is the site's own, put together
// from plain shapes, drawn as the portal is: flat colour in two or three
// tones, inked round its outline (the outline is the same shape again, a
// little bigger and inside out, in the one geometry: one draw a thing).
//
// PROPS[kind]() → a geometry about one unit across, centred, with its
// colours on it (`color`), for a material that takes them and nothing else.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const INK = new THREE.Color('#06240f'); // the portal's own dark green, nearly black
const LINE = 0.028; // how wide the outline is, in the thing's units
const LIGHT = new THREE.Vector3(-0.45, 0.8, 0.4).normalize(); // where its painted light comes from, in its own frame
const TONES = [
  [0.35, 1], // lit
  [-0.25, 0.74], // turned away
  [-2, 0.5], // in its own shade
];

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

// One shape of a thing, in its place, painted `colour` in flat tones by how
// each face stands to the light, with its outline. `glow`: it is lit from
// inside (a screen, a liquid, a button): one tone, over the bloom's threshold.
function piece(geo, colour, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], glow = 0, line = LINE } = {}) {
  m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...turn)), new THREE.Vector3(...scale));
  const flat = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
  geo.dispose();
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  const pos = flat.getAttribute('position');
  const nor = flat.getAttribute('normal');
  const c = new THREE.Color(colour);
  const col = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const facing = n.fromBufferAttribute(nor, i).dot(LIGHT);
    const k = glow ? glow : TONES.find(([least]) => facing >= least)[1];
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // (its faces' normals stay on it: the tones above are its drawing, and the light of the portal it came out of
  // falls on it by these, portalSpill.js)
  if (!line) return [flat];
  // its outline: the same points pushed out along the shape's own rounded
  // normals (so it has no gaps at the corners), wound the other way
  const round = new THREE.BufferGeometry();
  round.setAttribute('position', pos.clone());
  const welded = mergeVertices(round, 1e-4);
  round.dispose();
  welded.computeVertexNormals();
  const shell = welded.toNonIndexed();
  welded.dispose();
  const sp = shell.getAttribute('position');
  const sn = shell.getAttribute('normal');
  const out = new Float32Array(sp.count * 3);
  const ink = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i += 3) {
    // (the triangle's second and third corners swapped: inside out)
    [i, i + 2, i + 1].forEach((from, to) => {
      out.set([sp.getX(from) + sn.getX(from) * line, sp.getY(from) + sn.getY(from) * line, sp.getZ(from) + sn.getZ(from) * line], (i + to) * 3);
      ink.set([INK.r, INK.g, INK.b], (i + to) * 3);
    });
  }
  shell.dispose();
  const edge = new THREE.BufferGeometry();
  edge.setAttribute('position', new THREE.BufferAttribute(out, 3));
  edge.setAttribute('color', new THREE.BufferAttribute(ink, 3));
  // (the line faces no way at all: no light falls on ink)
  edge.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sp.count * 3), 3));
  return [flat, edge];
}

// The pieces merged into one geometry, centred, its longest side one unit.
function thing(pieces) {
  const all = pieces.flat();
  const geo = mergeGeometries(all);
  for (const g of all) g.dispose();
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  const mid = geo.boundingBox.getCenter(new THREE.Vector3());
  const k = 1 / Math.max(size.x, size.y, size.z);
  geo.translate(-mid.x, -mid.y, -mid.z).scale(k, k, k);
  geo.computeBoundingSphere();
  return geo;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r1, r2, h, sides = 10) => new THREE.CylinderGeometry(r1, r2, h, sides);

export const PROPS = {
  // somebody's couch: three seats, fat arms, in a brown nobody chose on purpose
  couch: () =>
    thing([
      piece(box(1.5, 0.3, 0.66), '#a4612f', { at: [0, 0.2, 0] }),
      piece(box(1.5, 0.52, 0.2), '#a4612f', { at: [0, 0.56, -0.26], turn: [-0.14, 0, 0] }),
      ...[-1, 1].map((s) => piece(box(0.24, 0.5, 0.74), '#8b4f24', { at: [s * 0.84, 0.3, 0] })),
      ...[-1, 0, 1].map((s) => piece(box(0.44, 0.12, 0.46), '#d29a55', { at: [s * 0.47, 0.4, 0.06], line: 0 })),
      ...[-1, 1].flatMap((s) => [-1, 1].map((f) => piece(box(0.1, 0.1, 0.1), '#3a2414', { at: [s * 0.8, 0, f * 0.26], line: 0 }))),
    ]),
  // a telly, still on: the screen lit the portal's green, rabbit ears up
  telly: () =>
    thing([
      piece(box(1, 0.78, 0.7), '#7a5536'),
      piece(box(0.66, 0.52, 0.04), '#9dff8a', { at: [-0.1, 0.02, 0.36], glow: 2.6, line: 0 }),
      ...[0.16, -0.06].map((y) => piece(rod(0.05, 0.05, 0.05), '#d8cfa8', { at: [0.37, y, 0.36], turn: [Math.PI / 2, 0, 0], line: 0 })),
      ...[-1, 1].map((s) => piece(rod(0.015, 0.015, 0.7, 6), '#c9ccd4', { at: [s * 0.2, 0.7, 0], turn: [0, 0, -s * 0.5], line: 0.016 })),
      ...[-1, 1].flatMap((s) => [-1, 1].map((f) => piece(rod(0.04, 0.03, 0.12, 6), '#3a2414', { at: [s * 0.38, -0.44, f * 0.24], line: 0 }))),
    ]),
  // a flask: whatever is in it glows
  flask: () =>
    thing([
      piece(rod(0.13, 0.42, 0.62, 14), '#6dff7d', { at: [0, 0.31, 0], glow: 2.2 }),
      piece(rod(0.12, 0.13, 0.36, 14), '#d6efe6', { at: [0, 0.8, 0] }),
      piece(rod(0.17, 0.17, 0.06, 14), '#eefaf4', { at: [0, 1.0, 0], line: 0 }),
      piece(rod(0.42, 0.4, 0.05, 14), '#d6efe6', { at: [0, -0.02, 0], line: 0 }),
    ]),
  // a pickle. Just a pickle
  pickle: () =>
    thing([
      piece(new THREE.CapsuleGeometry(0.2, 0.8, 4, 12), '#5d9a36', { turn: [0, 0, 0.5], scale: [1, 1, 0.92] }),
      ...[
        [0.1, 0.3, 0.17],
        [-0.16, 0.02, 0.16],
        [0.14, -0.2, 0.15],
        [-0.02, -0.42, 0.14],
        [-0.26, 0.36, 0.1],
      ].map((at) => piece(new THREE.IcosahedronGeometry(0.05, 1), '#447a26', { at, line: 0 })),
    ]),
  // a blue box with a red button on it. Nobody should press it
  box: () =>
    thing([
      piece(box(0.8, 0.7, 0.8), '#3f8fd4'),
      piece(box(0.86, 0.1, 0.86), '#2f6fae', { at: [0, 0.4, 0] }),
      piece(rod(0.16, 0.18, 0.12, 12), '#ff4a3a', { at: [0, 0.5, 0], glow: 2.4, line: 0 }),
      piece(box(0.5, 0.3, 0.02), '#d7ecff', { at: [0, 0, 0.41], line: 0 }),
    ]),
  // a mailbox, post and all, flag up
  mailbox: () =>
    thing([
      piece(rod(0.05, 0.05, 1.0, 6), '#6b4a2c', { at: [0, -0.2, 0] }),
      piece(box(0.4, 0.3, 0.74), '#c9ccd4', { at: [0, 0.44, 0] }),
      piece(rod(0.2, 0.2, 0.74, 10), '#c9ccd4', { at: [0, 0.59, 0], turn: [Math.PI / 2, 0, 0] }),
      piece(box(0.03, 0.26, 0.08), '#ff4a3a', { at: [0.22, 0.62, 0.2], line: 0 }),
      piece(box(0.03, 0.08, 0.2), '#ff4a3a', { at: [0.22, 0.75, 0.14], line: 0 }),
    ]),
  // a plumbus: everyone has one. Pink, its fleeb on top, its grumbo below
  plumbus: () =>
    thing([
      piece(new THREE.SphereGeometry(0.34, 11, 8), '#f39ab6', { scale: [1, 0.78, 0.86] }),
      piece(new THREE.SphereGeometry(0.15, 8, 6), '#ffc4d6', { at: [0, 0.32, 0] }),
      piece(rod(0.05, 0.05, 0.16, 8), '#e27da0', { at: [0, 0.48, 0], line: 0.02 }),
      piece(new THREE.SphereGeometry(0.07, 8, 6), '#ffe0ea', { at: [0, 0.58, 0], line: 0 }),
      piece(rod(0.07, 0.1, 0.62, 10), '#d96f95', { at: [0, -0.5, 0] }),
      piece(new THREE.TorusGeometry(0.12, 0.035, 6, 14), '#c75a83', { at: [0, -0.3, 0], turn: [Math.PI / 2, 0, 0], line: 0 }),
      ...[-1, 1].map((s) => piece(new THREE.SphereGeometry(0.09, 6, 4), '#e98aab', { at: [s * 0.36, -0.02, 0.04], line: 0.02 })),
    ]),
  // a box of Simple Rick's wafers: its blue wrapper, its yellow label, a wafer showing at the torn end
  wafers: () =>
    thing([
      piece(box(1, 0.2, 0.44), '#2f6fd6'),
      piece(box(0.46, 0.21, 0.3), '#ffd84a', { at: [-0.08, 0.005, 0], line: 0 }),
      piece(box(0.18, 0.12, 0.36), '#e3b46e', { at: [0.56, 0, 0], line: 0.02 }),
      ...[-0.04, 0.04].map((y) => piece(box(0.18, 0.012, 0.37), '#a8763c', { at: [0.56, y, 0], line: 0 })),
    ]),
  // a portal gun somebody dropped: its body, its grip, and the green glass on top lit
  portalgun: () =>
    thing([
      piece(box(0.62, 0.22, 0.24), '#d9dde3'),
      piece(box(0.16, 0.36, 0.2), '#b8bec8', { at: [-0.14, -0.26, 0], turn: [0, 0, 0.22] }),
      piece(rod(0.09, 0.11, 0.18, 12), '#8e96a3', { at: [0.38, 0, 0], turn: [0, 0, Math.PI / 2] }),
      piece(rod(0.06, 0.06, 0.04, 12), '#9dff8a', { at: [0.48, 0, 0], turn: [0, 0, Math.PI / 2], glow: 2.6, line: 0 }),
      piece(new THREE.CapsuleGeometry(0.07, 0.3, 3, 10), '#7dff9a', { at: [0.02, 0.2, 0], turn: [0, 0, Math.PI / 2], glow: 2.4 }),
      ...[-0.12, 0.16].map((x) => piece(box(0.05, 0.12, 0.17), '#9aa2ae', { at: [x, 0.2, 0], line: 0 })),
    ]),
};
