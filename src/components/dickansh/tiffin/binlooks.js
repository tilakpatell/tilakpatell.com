// How each thing a cook works with looks in its bin (./bins.js), drawn as a
// counter-service cooking game draws its toppings: big, bright pieces in a
// thick chocolate outline (the HUD's, ./tiffin.css), each thing
// its own shape so it's known at a glance: onion in rings, green chillies
// whole, karam a red heap with dried chillies on it, ghee a golden pool with
// its spoon, the chicken in drumsticks, prawns curled, the fish whole, the
// tomatoes with their stalks, the leaves in sprigs.
//
// LOOKS: id → { fill?: { c, dome, wet? } (a heap or a pool filling the bin),
//   parts: [[maker, colour(s), count, scale?]] (pieces strewn over it) }
// pieceGeo(maker, scale) → [{ geo, slot }] (a piece's parts, slot 0 its
//   main colour, 1 its second), centred, resting on y = 0, in metres
// outlineGeo(geo, w) → the same, swollen w along its normals (drawn behind, in the outline)

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const PI = Math.PI;
const sphere = (r, sx = 1, sy = 1, sz = 1, seg = 14) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz);
const plain = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  return n;
};
const merge = (...gs) => mergeGeometries(gs.map(plain));

// a body swept along a gentle curve, fat near its stalk end, pointed at its tip
function pod(len, r, bend = 0.25) {
  const T = 18;
  const R = 8;
  const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((u) => new THREE.Vector3((u - 0.5) * len, 0, Math.sin(u * PI) * bend * len * 0.3)));
  const g = new THREE.TubeGeometry(curve, T, r, R, false);
  const p = g.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i <= T; i++) {
    const u = i / T;
    const k = u < 0.15 ? 0.7 + u * 2 : 1 - Math.pow((u - 0.15) / 0.85, 1.8) * 0.92;
    curve.getPointAt(u, c);
    for (let j = 0; j <= R; j++) {
      const n = i * (R + 1) + j;
      p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k);
    }
  }
  // (its stalk end closed with a cap)
  const cap = sphere(r * 0.7, 1, 1, 1, 10).translate(-len / 2, 0, 0);
  return merge(g, cap).translate(0, r, 0);
}

// a leaf: a pointed oval, thin, its stalk
function leafShape(len, w) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.45, w, len, 0);
  s.quadraticCurveTo(len * 0.45, -w, 0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: false, curveSegments: 8 }).rotateX(-PI / 2).translate(-len / 2, 0.001, 0);
}

// the fish: a body and a tail, rounded
function fishShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.03, 0);
  s.quadraticCurveTo(-0.005, 0.016, 0.02, 0.004);
  s.lineTo(0.032, 0.012);
  s.lineTo(0.03, -0.012);
  s.lineTo(0.02, -0.004);
  s.quadraticCurveTo(-0.005, -0.016, -0.03, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 10 }).rotateX(-PI / 2).translate(0, 0.004, 0);
}

// each maker: its parts, [geo, slot]
const MAKERS = {
  ring: () => [[new THREE.TorusGeometry(0.013, 0.0042, 8, 22).rotateX(PI / 2).translate(0, 0.004, 0), 0]],
  cube: () => [[new RoundedBoxGeometry(0.014, 0.012, 0.014, 2, 0.003).translate(0, 0.006, 0), 0]],
  slab: () => [
    [new RoundedBoxGeometry(0.022, 0.014, 0.018, 2, 0.004).translate(0, 0.007, 0), 0],
    [new RoundedBoxGeometry(0.023, 0.004, 0.019, 1, 0.0015).translate(0, 0.009, 0), 1],
  ],
  chilli: () => [
    [pod(0.06, 0.0055), 0],
    [new THREE.CylinderGeometry(0.0018, 0.0026, 0.012, 6).rotateZ(PI / 2).translate(-0.035, 0.004, 0), 1],
  ],
  leaf: () => [[leafShape(0.03, 0.011), 0]],
  sprig: () => [
    [merge(...[0, 1, 2].map((i) => new THREE.CylinderGeometry(0.0062, 0.0062, 0.0012, 12).translate(Math.cos((i * 2 * PI) / 3) * 0.006, 0.002, Math.sin((i * 2 * PI) / 3) * 0.006))), 0],
    [new THREE.CylinderGeometry(0.0008, 0.0008, 0.018, 4).rotateZ(PI / 2).translate(-0.012, 0.0015, 0), 0],
  ],
  drumstick: () => [
    [sphere(0.016, 1.35, 0.85, 0.95).translate(0.004, 0.012, 0), 0],
    [merge(new THREE.CylinderGeometry(0.003, 0.003, 0.022, 8).rotateZ(PI / 2).translate(-0.026, 0.009, 0), sphere(0.0042).translate(-0.038, 0.009, 0.003), sphere(0.0042).translate(-0.038, 0.009, -0.003)), 1],
  ],
  prawn: () => [
    [new THREE.TorusGeometry(0.011, 0.0055, 8, 16, PI * 1.35).rotateX(PI / 2).translate(0, 0.005, 0), 0],
    [new THREE.ConeGeometry(0.006, 0.01, 4).rotateZ(PI / 2).translate(0.014, 0.005, -0.004), 1],
  ],
  fish: () => [
    [fishShape(), 0],
    [sphere(0.0025).translate(-0.022, 0.011, 0.004), 1],
  ],
  tomato: () => [
    [sphere(0.016, 1, 0.85, 1).translate(0, 0.0135, 0), 0],
    [new THREE.CylinderGeometry(0.008, 0.008, 0.002, 5).translate(0, 0.027, 0), 1],
  ],
  brinjal: () => [
    [sphere(0.016, 1.6, 1, 1).translate(0.004, 0.016, 0), 0],
    [new THREE.ConeGeometry(0.009, 0.014, 6).rotateZ(-PI / 2).translate(-0.024, 0.016, 0), 1],
  ],
  okra: () => [
    [new THREE.CylinderGeometry(0.0015, 0.007, 0.055, 5).rotateZ(PI / 2).translate(0, 0.007, 0), 0],
    [new THREE.CylinderGeometry(0.003, 0.003, 0.008, 6).rotateZ(PI / 2).translate(-0.031, 0.007, 0), 1],
  ],
  clove: () => [[sphere(0.008, 1, 1.3, 0.9).translate(0, 0.009, 0), 0]],
  knob: () => [[merge(sphere(0.009, 1.4, 0.9, 1).translate(0, 0.008, 0), sphere(0.007).translate(0.012, 0.008, 0.005), sphere(0.006).translate(-0.01, 0.007, -0.004)), 0]],
  peanut: () => [[merge(sphere(0.0058).translate(-0.004, 0.005, 0), sphere(0.0058).translate(0.004, 0.005, 0)), 0]],
  cashew: () => [[new THREE.TorusGeometry(0.006, 0.003, 6, 10, PI * 1.1).rotateX(PI / 2).translate(0, 0.003, 0), 0]],
  seed: () => [[sphere(0.0022, 1, 1, 1, 6).translate(0, 0.002, 0), 0]],
  peppercorn: () => [[sphere(0.0036, 1, 1, 1, 7).translate(0, 0.0035, 0), 0]],
  grain: () => [[sphere(0.003, 2.4, 0.8, 0.8, 7).translate(0, 0.0024, 0), 0]],
  split: () => [[sphere(0.0042, 1, 0.45, 1, 8).translate(0, 0.002, 0), 0]],
  shred: () => [[new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 5).rotateZ(PI / 2).translate(0, 0.002, 0), 0]],
  curl: () => [[new THREE.TorusGeometry(0.007, 0.0018, 5, 10, PI * 1.2).rotateX(PI / 2).translate(0, 0.002, 0), 0]],
  crumb: () => [[new THREE.IcosahedronGeometry(0.006, 0).scale(1, 0.7, 1).translate(0, 0.004, 0), 0]],
  sugarcube: () => [[new RoundedBoxGeometry(0.011, 0.011, 0.011, 1, 0.0015).translate(0, 0.0055, 0), 0]],
  block: () => [[new RoundedBoxGeometry(0.03, 0.018, 0.024, 2, 0.004).translate(0, 0.009, 0), 0]],
  shell: () => [
    [sphere(0.022, 1, 0.6, 1, 16).translate(0, 0.004, 0), 0],
    [new THREE.CylinderGeometry(0.019, 0.019, 0.002, 18).translate(0, 0.012, 0), 1],
  ],
  pod: () => [[pod(0.07, 0.0065, 0.6), 0]],
  spoon: () => [
    [sphere(0.012, 1.3, 0.35, 1, 12).translate(0.02, 0.012, 0), 0],
    [new THREE.BoxGeometry(0.06, 0.003, 0.006).rotateZ(0.35).translate(-0.016, 0.024, 0), 0],
  ],
  strand: () => [[new THREE.CylinderGeometry(0.0007, 0.0007, 0.014, 4).rotateZ(PI / 2).translate(0, 0.001, 0), 0]],
};

export function pieceGeo(maker) {
  return MAKERS[maker]().map(([geo, slot]) => ({ geo, slot }));
}

export function outlineGeo(geo, w) {
  const g = mergeVertices(plain(geo.clone()).deleteAttribute('normal'), 1e-5);
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w);
  return g;
}

// the colours, by name, bright as the HUD's
const C = {
  onion: [0xb0408c, 0xffffff],
  red: [0xd8261a, 0x2f8a2a],
  dried: [0xa8180c, 0x6a4a1a],
  green: [0x3fa02a, 0x6a8a2a],
  leaf: [0x2f8a22, 0x2f8a22],
  darkleaf: [0x2c5a1a, 0x8a1a2a],
  drum: [0xd2622a, 0xfff4dc],
  golden: [0xe0a040, 0xfff4dc],
  prawn: [0xf27a4a, 0xd8401e],
  fish: [0x7aa8c8, 0x1a1a1a],
  steel: [0xd9dee5, 0xd9dee5],
};

export const LOOKS = {
  // ── oils, liquids and pastes: a pool, its spoon or a bit of what it is ──
  oil: { fill: { c: 0xf2c232, dome: 0, wet: true }, parts: [['spoon', C.steel, 1]] },
  ghee: { fill: { c: 0xf6c844, dome: 0.004, wet: true }, parts: [['spoon', C.steel, 1]] },
  water: { fill: { c: 0x6cc4ff, dome: 0, wet: true }, parts: [] },
  milk: { fill: { c: 0xfffcf2, dome: 0, wet: true }, parts: [['spoon', C.steel, 1]] },
  curd: { fill: { c: 0xffffff, dome: 0.012 }, parts: [['spoon', C.steel, 1]] },
  saffron_milk: { fill: { c: 0xf6a83a, dome: 0, wet: true }, parts: [['strand', [0xd8261a], 10]] },
  tamarind: { fill: { c: 0x6a3014, dome: 0.008 }, parts: [['pod', [0x8a5a2a], 2]] },
  ginger_garlic: { fill: { c: 0xe8d29a, dome: 0.01 }, parts: [['clove', [0xfbf6ea], 3], ['knob', [0xd8a868], 1]] },
  // ── powders: a heap, what it's made from on it ──
  karam: { fill: { c: 0xd02a1a, dome: 0.018 }, parts: [['chilli', C.dried, 2]] },
  chilli_powder: { fill: { c: 0xe8361e, dome: 0.018 }, parts: [['chilli', C.dried, 1]] },
  podi: { fill: { c: 0x9a5a2a, dome: 0.018 }, parts: [['split', [0xf2c440], 8], ['chilli', C.dried, 1]] },
  turmeric: { fill: { c: 0xf6b81a, dome: 0.018 }, parts: [['knob', [0xe08a1a], 2]] },
  rava: { fill: { c: 0xf2dc9a, dome: 0.016 }, parts: [['seed', [0xe6cc84, 0xf8e8b8], 60]] },
  sugar: { fill: { c: 0xffffff, dome: 0.014 }, parts: [['sugarcube', [0xffffff], 4]] },
  // ── seeds and grains: a bed of them, heaped ──
  mustard: { fill: { c: 0x3a2216, dome: 0.012 }, parts: [['seed', [0x2a1810, 0x4a2c1a], 140]] },
  pepper: { fill: { c: 0x1e1814, dome: 0.012 }, parts: [['peppercorn', [0x161210, 0x2a201a], 70]] },
  cumin: { fill: { c: 0x8a6a3a, dome: 0.012 }, parts: [['grain', [0x7a5a2a, 0x9a7a44], 90]] },
  rice: { fill: { c: 0xfbf8ef, dome: 0.014 }, parts: [['grain', [0xffffff, 0xf2eee0], 110]] },
  rice_dal: { fill: { c: 0xf6efda, dome: 0.014 }, parts: [['grain', [0xffffff], 60], ['split', [0x9ac43a], 30]] },
  toor_dal: { fill: { c: 0xf2c430, dome: 0.014 }, parts: [['split', [0xf6c832, 0xe8b020], 80]] },
  peanuts: { fill: { c: 0xd8a868, dome: 0.008 }, parts: [['peanut', [0xd8a060, 0xc08a50], 26]] },
  tempering: { fill: { c: 0x3a2216, dome: 0.006 }, parts: [['seed', [0x2a1810], 60], ['leaf', C.leaf, 4], ['chilli', C.dried, 2], ['split', [0xfbf4e0], 14]] },
  // ── vegetables, whole or cut ──
  onion: { fill: { c: 0xf2dcea, dome: 0.006 }, parts: [['ring', C.onion, 14]] },
  tomato: { fill: { c: 0xd8301e, dome: 0.004 }, parts: [['tomato', C.red, 5]] },
  green_chilli: { fill: null, parts: [['chilli', C.green, 14]] },
  chilli: { fill: { c: 0xe8d29a, dome: 0.006 }, parts: [['chilli', C.green, 4], ['knob', [0xd8a868], 1]] },
  curry_leaves: { fill: null, parts: [['leaf', C.leaf, 26]] },
  coriander: { fill: null, parts: [['sprig', C.leaf, 26]] },
  gongura: { fill: null, parts: [['leaf', C.darkleaf, 24]] },
  brinjal: { fill: null, parts: [['brinjal', [0x5a2a6a, 0x3a8a2a], 7]] },
  okra: { fill: null, parts: [['okra', C.green, 14]] },
  coconut: { fill: { c: 0xfffcf4, dome: 0.012 }, parts: [['shred', [0xffffff, 0xf4eee0], 30], ['shell', [0x6a3a1a, 0xffffff], 1]] },
  jaggery: { fill: null, parts: [['block', [0x9a5a1a, 0xb06a22], 8]] },
  fried_onion: { fill: { c: 0x8a4a1a, dome: 0.006 }, parts: [['curl', [0x7a3a10, 0xa8601e], 40]] },
  // ── meat and fish ──
  chicken: { fill: { c: 0xc8401c, dome: 0.004 }, parts: [['drumstick', C.drum, 5]] },
  kodi: { fill: null, parts: [['drumstick', C.golden, 8]] },
  mutton: { fill: null, parts: [['slab', [0xa82a1e, 0xfff0e0], 12]] },
  fish: { fill: null, parts: [['fish', C.fish, 6]] },
  prawns: { fill: null, parts: [['prawn', C.prawn, 16]] },
  // ── the tawa's toppings and fillings ──
  masala: { fill: { c: 0xf2c232, dome: 0.01 }, parts: [['cube', [0xf6cc3a, 0xe8b42e], 14], ['seed', [0x2a1810], 20], ['leaf', C.leaf, 2]] },
  upma: { fill: { c: 0xf2e2b2, dome: 0.014 }, parts: [['crumb', [0xf6e8c0, 0xe8d4a0], 24], ['cashew', [0xf0d090], 4], ['leaf', C.leaf, 2]] },
  cheese: { fill: { c: 0xffdc4a, dome: 0.008 }, parts: [['shred', [0xffd432, 0xffe470], 40]] },
};
