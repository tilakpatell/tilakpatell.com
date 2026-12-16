// The things that come out of the Curve Rift's portal, built (portalSpill.js
// throws them about; portalSpillPlan.js says which and where): somebody's
// couch, a telly still on, a flask of something green, a pickle, a blue box
// with a red button on it, a mailbox; and those out of the way home by the
// Citadel: a plumbus, a box of Simple Rick's wafers, a dropped portal gun.
// Each is the site's own, modelled from its parts with their edges rounded
// (a hard edge catches no light), and made as a thing that is there (the
// photoreal rule, docs/health/RULES.md): every part its own surface, its
// colour, how rough it is, whether it is metal, and whether it is lit from
// inside (a screen, a liquid, a button), for a physical material that the
// sun, the sky and the portal's green light; the wear (portalSpillWear.js)
// is laid over all of it. Rick and Morty's style stays in what the things
// are and their colours, never in the light.
//
// PROPS[kind]() → a geometry about one unit across, centred, with its
// colours (`color`), its surfaces (`surface`: roughness, metalness, glow) and
// its faces' normals and UVs on it. METRES[kind]: how long it really is, its
// longest side, which is the size it is drawn at (portalSpill.js).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// how long each thing really is, in metres, its longest side
export const METRES = Object.freeze({ couch: 2.1, telly: 0.72, flask: 0.42, pickle: 0.16, box: 0.5, mailbox: 1.3, plumbus: 0.62, wafers: 0.24, portalgun: 0.38 });

// the surfaces the parts are made of: [roughness, metalness]
const FABRIC = [0.92, 0];
const WOOD = [0.62, 0];
const PAINT = [0.48, 0.05];
const PLASTIC = [0.38, 0];
const GLASS = [0.06, 0];
const METAL = [0.32, 1];
const SKIN = [0.55, 0]; // a pickle's, a plumbus's

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

// One part of a thing, in its place, its colour and its surface on every
// point. `glow`: it is lit from inside, this much of its own colour.
function piece(geo, colour, surface, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], glow = 0 } = {}) {
  m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...turn)), new THREE.Vector3(...scale));
  const part = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
  geo.dispose();
  // (its own smooth normals, turned with it: a rounded edge shades round)
  const n = part.getAttribute('position').count;
  const c = new THREE.Color(colour);
  const col = new Float32Array(n * 3);
  const sur = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    sur.set([surface[0], surface[1], glow], i * 3);
  }
  part.setAttribute('color', new THREE.BufferAttribute(col, 3));
  part.setAttribute('surface', new THREE.BufferAttribute(sur, 3));
  return part;
}

// The parts merged into one geometry, centred, its longest side one unit.
function thing(parts) {
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  const mid = geo.boundingBox.getCenter(new THREE.Vector3());
  const k = 1 / Math.max(size.x, size.y, size.z);
  geo.translate(-mid.x, -mid.y, -mid.z).scale(k, k, k);
  geo.computeBoundingSphere();
  return geo;
}

// (a box with its edges rounded by a fraction of its smallest side; a rod round enough to hold a highlight)
const box = (w, h, d, round = 0.12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * round);
const rod = (r1, r2, h, sides = 18) => new THREE.CylinderGeometry(r1, r2, h, sides);

export const PROPS = {
  // somebody's couch: three seats, fat arms, in a brown nobody chose on purpose, on dark wooden feet
  couch: () =>
    thing([
      piece(box(1.5, 0.3, 0.66, 0.3), '#8a4f26', FABRIC, { at: [0, 0.2, 0] }),
      piece(box(1.5, 0.52, 0.2, 0.4), '#8a4f26', FABRIC, { at: [0, 0.56, -0.26], turn: [-0.14, 0, 0] }),
      ...[-1, 1].map((s) => piece(box(0.24, 0.5, 0.74, 0.4), '#74401d', FABRIC, { at: [s * 0.84, 0.3, 0] })),
      ...[-1, 0, 1].map((s) => piece(box(0.44, 0.14, 0.5, 0.45), '#b07a3f', FABRIC, { at: [s * 0.47, 0.41, 0.06] })),
      ...[-1, 1].flatMap((s) => [-1, 1].map((f) => piece(rod(0.04, 0.03, 0.1, 10), '#2f1c0f', WOOD, { at: [s * 0.8, 0.0, f * 0.26] }))),
    ]),
  // a telly, still on: a wooden cabinet, its screen lit the portal's green, two knobs, rabbit ears up
  telly: () =>
    thing([
      piece(box(1, 0.78, 0.7), '#6a4a2e', WOOD),
      piece(box(0.7, 0.56, 0.03, 0.1), '#141614', GLASS, { at: [-0.1, 0.02, 0.35] }),
      piece(box(0.64, 0.5, 0.02, 0.1), '#8cf07c', GLASS, { at: [-0.1, 0.02, 0.36], glow: 3 }),
      ...[0.16, -0.06].map((y) => piece(rod(0.05, 0.05, 0.05), '#c9c3a2', PLASTIC, { at: [0.37, y, 0.36], turn: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].map((s) => piece(rod(0.012, 0.012, 0.7, 8), '#c4c8cf', METAL, { at: [s * 0.2, 0.7, 0], turn: [0, 0, -s * 0.5] })),
      piece(new THREE.SphereGeometry(0.07, 14, 10), '#2b2b2b', PLASTIC, { at: [0, 0.4, 0], scale: [1.4, 0.6, 1] }),
      ...[-1, 1].flatMap((s) => [-1, 1].map((f) => piece(rod(0.04, 0.03, 0.12, 10), '#2f1c0f', WOOD, { at: [s * 0.38, -0.44, f * 0.24] }))),
    ]),
  // a flask: thick glass, whatever is in it glowing
  flask: () =>
    thing([
      piece(rod(0.13, 0.42, 0.62, 24), '#5df06d', GLASS, { at: [0, 0.31, 0], glow: 2.4 }),
      piece(rod(0.12, 0.13, 0.36, 24), '#cfe6dd', GLASS, { at: [0, 0.8, 0] }),
      piece(new THREE.TorusGeometry(0.135, 0.025, 8, 24), '#e6f4ee', GLASS, { at: [0, 0.99, 0], turn: [Math.PI / 2, 0, 0] }),
      piece(rod(0.42, 0.4, 0.05, 24), '#cfe6dd', GLASS, { at: [0, -0.02, 0] }),
    ]),
  // a pickle. Just a pickle, warty and wet
  pickle: () =>
    thing([
      piece(new THREE.CapsuleGeometry(0.2, 0.8, 6, 18), '#4f8a2c', SKIN, { turn: [0, 0, 0.5], scale: [1, 1, 0.92] }),
      ...[
        [0.1, 0.3, 0.17],
        [-0.16, 0.02, 0.16],
        [0.14, -0.2, 0.15],
        [-0.02, -0.42, 0.14],
        [-0.26, 0.36, 0.1],
        [0.18, 0.08, -0.12],
        [-0.08, -0.22, -0.16],
      ].map((at) => piece(new THREE.IcosahedronGeometry(0.045, 1), '#3c6e1f', SKIN, { at })),
    ]),
  // a blue box with a red button on it, a label on its face. Nobody should press it
  box: () =>
    thing([
      piece(box(0.8, 0.7, 0.8), '#2f74b4', PAINT),
      piece(box(0.86, 0.1, 0.86), '#245a8c', PAINT, { at: [0, 0.4, 0] }),
      piece(rod(0.2, 0.2, 0.05), '#9aa1a8', METAL, { at: [0, 0.465, 0] }),
      piece(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#e8352a', PLASTIC, { at: [0, 0.47, 0], scale: [1, 0.6, 1], glow: 1.2 }),
      piece(box(0.5, 0.3, 0.01, 0.1), '#d9e6f0', PLASTIC, { at: [0, 0, 0.405] }),
    ]),
  // a mailbox, galvanised steel on a wooden post, flag up
  mailbox: () =>
    thing([
      piece(box(0.1, 1.0, 0.1, 0.15), '#5b3e24', WOOD, { at: [0, -0.2, 0] }),
      piece(box(0.4, 0.3, 0.74, 0.08), '#a9adb3', METAL, { at: [0, 0.44, 0] }),
      piece(rod(0.2, 0.2, 0.74, 24), '#a9adb3', METAL, { at: [0, 0.59, 0], turn: [Math.PI / 2, 0, 0] }),
      piece(box(0.03, 0.26, 0.06, 0.2), '#c92c22', PAINT, { at: [0.22, 0.62, 0.2] }),
      piece(box(0.03, 0.08, 0.2, 0.2), '#c92c22', PAINT, { at: [0.22, 0.75, 0.14] }),
    ]),
  // a plumbus: everyone has one. Pink, its fleeb on top, its grumbo below
  plumbus: () =>
    thing([
      piece(new THREE.SphereGeometry(0.34, 22, 16), '#e588a6', SKIN, { scale: [1, 0.78, 0.86] }),
      piece(new THREE.SphereGeometry(0.15, 16, 12), '#f3b3c7', SKIN, { at: [0, 0.32, 0] }),
      piece(rod(0.05, 0.05, 0.16, 12), '#d06d91', SKIN, { at: [0, 0.48, 0] }),
      piece(new THREE.SphereGeometry(0.07, 14, 10), '#f7d4df', SKIN, { at: [0, 0.58, 0] }),
      piece(rod(0.07, 0.1, 0.62, 16), '#c9628a', SKIN, { at: [0, -0.5, 0] }),
      piece(new THREE.TorusGeometry(0.12, 0.035, 8, 20), '#b54f77', SKIN, { at: [0, -0.3, 0], turn: [Math.PI / 2, 0, 0] }),
      ...[-1, 1].map((s) => piece(new THREE.SphereGeometry(0.09, 12, 8), '#dc7e9f', SKIN, { at: [s * 0.36, -0.02, 0.04] })),
    ]),
  // a box of Simple Rick's wafers: its blue wrapper, its yellow label, a wafer showing at the torn end
  wafers: () =>
    thing([
      piece(box(1, 0.2, 0.44, 0.08), '#2a62c2', PLASTIC),
      piece(box(0.46, 0.205, 0.3, 0.05), '#f0c93c', PLASTIC, { at: [-0.08, 0.002, 0] }),
      piece(box(0.18, 0.12, 0.36, 0.1), '#d3a560', WOOD, { at: [0.56, 0, 0] }),
      ...[-0.04, 0.04].map((y) => piece(box(0.18, 0.012, 0.37, 0.2), '#94652f', WOOD, { at: [0.56, y, 0] })),
    ]),
  // a portal gun somebody dropped: its body, its grip, and the green glass on top lit
  portalgun: () =>
    thing([
      piece(box(0.62, 0.22, 0.24), '#c9ced6', PLASTIC),
      piece(box(0.16, 0.36, 0.2), '#a7aeb9', PLASTIC, { at: [-0.14, -0.26, 0], turn: [0, 0, 0.22] }),
      piece(rod(0.09, 0.11, 0.18), '#868d98', METAL, { at: [0.38, 0, 0], turn: [0, 0, Math.PI / 2] }),
      piece(rod(0.06, 0.06, 0.04), '#8cf07c', GLASS, { at: [0.48, 0, 0], turn: [0, 0, Math.PI / 2], glow: 3 }),
      piece(new THREE.CapsuleGeometry(0.07, 0.3, 4, 16), '#6ff08c', GLASS, { at: [0.02, 0.2, 0], turn: [0, 0, Math.PI / 2], glow: 2.6 }),
      ...[-0.12, 0.16].map((x) => piece(box(0.05, 0.12, 0.17), '#8d95a1', METAL, { at: [x, 0.2, 0] })),
    ]),
};
