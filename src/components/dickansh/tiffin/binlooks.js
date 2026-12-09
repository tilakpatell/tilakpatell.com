// How each thing a cook works with looks in its bin (./bins.js), drawn as a
// counter-service cooking game draws its toppings: big, bright pieces in a
// thick chocolate outline (the HUD's, ./tiffin.css), each thing
// its own shape so it's known at a glance: onion in rings, green chillies
// whole, karam a red heap with dried chillies on it, ghee a golden pool (its
// spoon seen as it's taken out), the chicken in drumsticks, prawns curled, the fish whole, the
// tomatoes with their stalks, the leaves in sprigs.
//
// LOOKS: id → { pile? (a maker: that part stacked over the pan and dropped in till it's full,
//   scripts/tiffin-bins-bake.mjs; no bed under it but what's poured, or one hidden by it),
//   fill?: { c, dome, wet?, level? } (a heap or a pool filling the bin, its bed),
//   parts: [[maker, colour(s), count, scale?]] (pieces strewn over it) }
// pieceGeo(maker, scale) → [{ geo, slot }] (a piece's parts, slot 0 its
//   main colour, 1 its second), centred, resting on y = 0, in metres
// outlineGeo(geo, w) → the same, swollen w along its normals (drawn behind, in the outline)

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { skin } from './binskins';

const PI = Math.PI;
// a drumstick's meat, [radius, along]: from the bone out to its round end
const DRUM = [[0.0032, 0], [0.005, 0.005], [0.008, 0.012], [0.0108, 0.02], [0.0122, 0.027], [0.0118, 0.033], [0.0088, 0.0385], [0.0042, 0.0415], [0, 0.0422]];
const sphere = (r, sx = 1, sy = 1, sz = 1, seg = 20) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz);
const plain = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  return n;
};
const merge = (...gs) => mergeGeometries(gs.map(plain));

// a body swept along a gentle curve, fat near its stalk end, pointed at its tip
function pod(len, r, bend = 0.25) {
  const T = 28;
  const R = 12;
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

// a sheet seen from both sides (a leaf lands either way up), its underside a hair below
function twoSided(g, gap = 0.0005) {
  const top = plain(g);
  const under = top.clone();
  const p = under.attributes.position;
  // (each triangle wound the other way, so it faces down)
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)];
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  under.translate(0, -gap, 0);
  under.computeVertexNormals();
  top.computeVertexNormals();
  return mergeGeometries([top, under]);
}

// a leaf: a pointed oval, cupped along its midrib and arched, fine enough across
// for its veins (./binskins.js), its stalk
function leafShape(len, w) {
  const g = new THREE.PlaneGeometry(len, 2 * w, 16, 8).rotateX(-PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / len + 0.5;
    const half = w * Math.pow(Math.sin(PI * Math.min(1, u * 1.04)), 0.7) * (1 - 0.25 * u);
    const z = (p.getZ(i) / w) * half;
    p.setXYZ(i, p.getX(i), 0.0016 + 0.0028 * Math.pow(z / w, 2) + 0.002 * Math.sin(PI * u), z);
  }
  return merge(twoSided(g), new THREE.CylinderGeometry(0.0006, 0.0006, 0.006, 6).rotateZ(PI / 2).translate(-len / 2 - 0.0025, 0.0016, 0));
}

// a coriander leaflet: round, its edge in lobes, a little domed
function lobed(r) {
  const g = new THREE.CircleGeometry(r, 24, 0, PI * 2).rotateX(-PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const d = Math.hypot(x, z) / r;
    const k = 1 + 0.16 * Math.cos(Math.atan2(z, x) * 7);
    p.setXYZ(i, x * k, 0.0018 + 0.0012 * (1 - d * d), z * k);
  }
  return twoSided(g, 0.0004);
}

// the fish, lying on its side: a smooth body narrowing to its tail, the tail
// fanned, a fin along its back (−z)
function fishShape() {
  const body = new THREE.SphereGeometry(0.012, 32, 18);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const u = x / 0.012; // (−1 its nose, 1 where it narrows to the tail)
    const taper = u > 0 ? 1 - 0.62 * u * u : 1 - 0.18 * u * u;
    p.setXYZ(i, x * 2.4, y * 0.42 * taper, z * taper * (z < 0 ? 0.95 : 1.05));
  }
  body.computeVertexNormals();
  const fan = (pts) => twoSided(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), 4).rotateX(PI / 2), 0.0006);
  const tail = fan([
    [0.026, 0],
    [0.04, -0.011],
    [0.037, 0],
    [0.04, 0.011],
  ]);
  const fin = fan([
    [-0.008, -0.009],
    [0.012, -0.006],
    [0.002, -0.014],
  ]);
  return merge(body, tail, fin).translate(0, 0.0052, 0);
}

// a pan, inside: what the bake (scripts/tiffin-bins-bake.mjs) and the bins (./bins.js) share
export const W = 0.15; // a pan across
export const D = 0.12; // and deep
export const H = 0.07; // and tall: a deep hotel pan, as a make-line has
export const WALL = 0.004;
export const FILL = H - 0.009; // a heap's or a pool's level in its pan: freshly stocked, just under the rim
export const FULL = 1.8; // more of every small loose piece, piled in layers (one spoon stays one)
export const SMALL = 0.02; // (a piece this size or less comes heaped in more of)
export const THIN = new Set(['seed', 'peppercorn', 'grain', 'split', 'strand', 'shred', 'crumb', 'crystal']); // (too small to outline, or to settle)
// what the bake drops in and lets settle: not specks too small to, nor a ladle (it stands in its pool, held)
export const settles = (maker) => !THIN.has(maker) && maker !== 'spoon';

export const FLOOR = 0.003; // the pan's floor, inside

// what's under a pan's pieces at (x, z): its bed, or the pan's own floor
export const bedOf = (look) => (look?.fill ? heightOf(look.fill.dome, look.fill.level) : () => FLOOR);

// a heap's height over the pan's floor at (x, z)
export const heightOf =
  (dome, level = FILL) =>
  (x, z) => {
    const nx = (2 * x) / (W - 2 * WALL);
    const nz = (2 * z) / (D - 2 * WALL);
    return level + dome * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz);
  };

// each maker: its parts, [geo, slot]
const MAKERS = {
  ring: () => [[new THREE.TorusGeometry(0.013, 0.0042, 16, 48).rotateX(PI / 2).translate(0, 0.004, 0), 0]],
  cube: () => [[new RoundedBoxGeometry(0.014, 0.012, 0.014, 2, 0.003).translate(0, 0.006, 0), 0]],
  slab: () => [
    [new RoundedBoxGeometry(0.022, 0.014, 0.018, 4, 0.004).translate(0, 0.007, 0), 0],
    // (its fat along one side)
    [new RoundedBoxGeometry(0.0226, 0.0125, 0.0045, 2, 0.0015).translate(0, 0.0068, 0.0075), 1],
  ],
  chilli: () => [
    [pod(0.06, 0.0055), 0],
    [new THREE.CylinderGeometry(0.0018, 0.0026, 0.012, 8).rotateZ(PI / 2).translate(-0.035, 0.004, 0), 1],
  ],
  leaf: () => [[leafShape(0.03, 0.011), 0]],
  sprig: () => [
    [merge(...[0, 1, 2].map((i) => lobed(0.0062).translate(Math.cos((i * 2 * PI) / 3) * 0.006, 0, Math.sin((i * 2 * PI) / 3) * 0.006))), 0],
    [new THREE.CylinderGeometry(0.0008, 0.0008, 0.018, 8).rotateZ(PI / 2).translate(-0.012, 0.0015, 0), 0],
  ],
  // (a drumstick lying down: the meat a teardrop, fat at its end and drawn in to the bone, the bone
  // out of it white with its knuckle, so it reads as a drumstick and not a ball)
  drumstick: () => [
    [new THREE.LatheGeometry(DRUM.map(([r, y]) => new THREE.Vector2(r, y)), 16).rotateZ(-PI / 2).scale(1, 1, 0.86).translate(-0.008, 0.0105, 0), 0],
    [merge(new THREE.CylinderGeometry(0.0026, 0.003, 0.02, 10).rotateZ(PI / 2).translate(-0.016, 0.0105, 0), sphere(0.0038, 1, 1, 1, 10).translate(-0.027, 0.0105, 0.0028), sphere(0.0038, 1, 1, 1, 10).translate(-0.027, 0.0105, -0.0028)), 1],
  ],
  prawn: () => [
    [new THREE.TorusGeometry(0.011, 0.0055, 10, 28, PI * 1.35).rotateX(PI / 2).translate(0, 0.0055, 0), 0],
    [new THREE.ConeGeometry(0.006, 0.01, 12).scale(1, 1, 0.35).rotateZ(PI / 2).translate(0.014, 0.0055, -0.004), 1],
  ],
  fish: () => [
    [fishShape(), 0],
    [sphere(0.0018, 1, 0.5, 1, 8).translate(-0.02, 0.0098, -0.002), 1],
  ],
  tomato: () => [
    [sphere(0.016, 1, 0.85, 1, 24).translate(0, 0.0135, 0), 0],
    [merge(...[0, 1, 2, 3, 4].map((i) => new THREE.ConeGeometry(0.0016, 0.0065, 6).rotateZ(PI / 2).translate(0.0034, 0, 0).rotateY((i * 2 * PI) / 5).scale(1, 0.4, 1).translate(0, 0.0265, 0)), new THREE.CylinderGeometry(0.0012, 0.0014, 0.005, 8).translate(0, 0.029, 0)), 1],
  ],
  brinjal: () => [
    [sphere(0.016, 1.6, 1, 1, 28).translate(0.004, 0.016, 0), 0],
    [merge(new THREE.ConeGeometry(0.0095, 0.012, 16).rotateZ(-PI / 2).translate(-0.022, 0.016, 0), new THREE.CylinderGeometry(0.0018, 0.0022, 0.012, 10).rotateZ(PI / 2).translate(-0.033, 0.016, 0)), 1],
  ],
  // a pod tapering to its tip, five ridges along it, its cap and stalk
  okra: () => {
    const g = new THREE.CylinderGeometry(0.0016, 0.0066, 0.05, 30, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 - 0.16 * (0.5 + 0.5 * Math.cos(5 * Math.atan2(z, x)));
      p.setXYZ(i, x * k + 0.004 * Math.pow(Math.max(0, y) / 0.025, 2), y, z * k);
    }
    g.computeVertexNormals();
    return [
      [g.rotateZ(PI / 2).translate(0, 0.0066, 0), 0],
      [merge(new THREE.CylinderGeometry(0.0062, 0.0045, 0.006, 16).rotateZ(PI / 2).translate(0.028, 0.0066, 0), new THREE.CylinderGeometry(0.0016, 0.0016, 0.007, 6).rotateZ(PI / 2).translate(0.034, 0.0066, 0)), 1],
    ];
  },
  // a garlic clove: a plump crescent to a point, on its side
  clove: () => {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      pts.push(new THREE.Vector2(Math.max(0.0002, 0.0072 * Math.pow(Math.sin(PI * Math.min(1, t * 1.15)), 0.75) * (1 - 0.35 * t)), t * 0.02 - 0.01));
    }
    return [[new THREE.LatheGeometry(pts, 14).scale(1, 1, 0.8).rotateZ(PI / 2 - 0.25).translate(0, 0.006, 0), 0]];
  },
  // a root (ginger, turmeric): a body and two fingers off it, lying flat, ringed (./binskins.js),
  // its end cut to show the colour inside
  root: () => {
    const finger = (r, len, x, z, yaw) => new THREE.CapsuleGeometry(r, len, 4, 12).rotateZ(PI / 2).scale(1, 0.85, 1).rotateY(yaw).translate(x, 0, z);
    return [
      [merge(finger(0.0048, 0.024, 0, 0, 0), finger(0.0038, 0.012, 0.004, 0.006, -0.85), finger(0.0034, 0.01, -0.007, -0.005, 0.9)).translate(0, 0.0046, 0), 0],
      [new THREE.CylinderGeometry(0.0043, 0.0043, 0.0008, 14).scale(1, 1, 0.85).rotateZ(PI / 2).translate(0.0169, 0.0046, 0), 1],
    ];
  },
  // a pressed block of tamarind, its fibres along it
  tblock: () => [[new RoundedBoxGeometry(0.042, 0.013, 0.03, 4, 0.004).translate(0, 0.0065, 0), 0]],
  // a crisp of fried onion: a thin curl of a slice, browned
  crisp: () => {
    const sh = new THREE.Shape();
    const [a0, a1, R, w] = [0.15 * PI, 0.85 * PI, 0.009, 0.0016];
    sh.absarc(0, 0, R, a0, a1, false);
    sh.absarc(0, 0, R - w, a1, a0, true);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0011, bevelEnabled: false, curveSegments: 14 }).rotateX(-PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 18 * p.getX(i) * p.getX(i));
    g.computeVertexNormals();
    return [[g.translate(0, 0.0006, 0.006), 0]];
  },
  // a peanut kernel in its red skin: an oval, blunt at one end, a little flat where it split
  peanut: () => {
    const g = sphere(0.0052, 1.55, 0.85, 1, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getX(i) > 0 ? 0.88 : 1.06));
    g.computeVertexNormals();
    return [[g.translate(0, 0.0044, 0), 0]];
  },
  cashew: () => [[new THREE.TorusGeometry(0.006, 0.0032, 12, 20, PI * 1.1).rotateX(PI / 2).translate(0, 0.003, 0), 0]],
  seed: () => [[sphere(0.0022, 1, 1, 1, 6).translate(0, 0.002, 0), 0]],
  peppercorn: () => [[sphere(0.0036, 1, 1, 1, 7).translate(0, 0.0035, 0), 0]],
  grain: () => [[sphere(0.003, 2.4, 0.8, 0.8, 7).translate(0, 0.0024, 0), 0]],
  split: () => [[sphere(0.0042, 1, 0.45, 1, 8).translate(0, 0.002, 0), 0]],
  shred: () => [[new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 5).rotateZ(PI / 2).translate(0, 0.002, 0), 0]],
  // red onion sliced into half-moons: a curve of one of its layers, standing a little proud
  // (its centre the onion's, out past the slice)
  petal: () => {
    const sh = new THREE.Shape();
    const [a0, a1, R, w] = [0.12 * PI, 0.92 * PI, 0.016, 0.0026];
    sh.absarc(0, 0, R, a0, a1, false);
    sh.absarc(0, 0, R - w, a1, a0, true);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0026, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 1, curveSegments: 14 });
    return [[g.rotateX(-PI / 2).translate(0, 0.0005, 0.011), 0]];
  },

  // faceted: jaggery breaks off its block in flat planes, so a crumb of it is facets
  crumb: () => [[new THREE.IcosahedronGeometry(0.006, 0).scale(1, 0.7, 1).translate(0, 0.004, 0), 0]],
  sugarcube: () => [[new RoundedBoxGeometry(0.011, 0.011, 0.011, 2, 0.0015).translate(0, 0.0055, 0), 0]],
  block: () => [[new RoundedBoxGeometry(0.03, 0.018, 0.024, 4, 0.004).translate(0, 0.009, 0), 0]],
  shell: () => [
    [sphere(0.022, 1, 0.6, 1, 20).translate(0, 0.004, 0), 0],
    [new THREE.CylinderGeometry(0.019, 0.019, 0.002, 20).translate(0, 0.012, 0), 1],
  ],
  // a steel ladle resting in it: its cup sunk in, its handle up over the bin's side
  spoon: () => [
    [
      merge(
        new THREE.SphereGeometry(0.021, 20, 10, 0, PI * 2, PI / 2, PI / 2).translate(0.026, 0.008, 0),
        new THREE.TorusGeometry(0.021, 0.0022, 6, 28).rotateX(PI / 2).translate(0.026, 0.008, 0),
        new THREE.CapsuleGeometry(0.0034, 0.075, 4, 8).rotateZ(PI / 2 - 0.36).translate(-0.035, 0.0215, 0),
      ),
      0,
    ],
    // (full of what it's in)
    [new THREE.CircleGeometry(0.0195, 28).rotateX(-PI / 2).translate(0.026, 0.006, 0), 1],
  ],
  // crushed ice: clear chunks, square-ish, their edges worn
  ice: () => [[new RoundedBoxGeometry(0.011, 0.008, 0.0095, 2, 0.0016).translate(0, 0.004, 0), 0]],
  crystal: () => [[new THREE.BoxGeometry(0.0035, 0.0035, 0.0035).translate(0, 0.0018, 0), 0]],
  strand: () => [[new THREE.CylinderGeometry(0.0007, 0.0007, 0.014, 4).rotateZ(PI / 2).translate(0, 0.001, 0), 0]],
};

// how much bigger than life each piece is drawn: at a station a pan is a few centimetres across
// on the screen, and a pan of a few big pieces reads as what it is where a pan of hundreds of
// small ones reads as noise (a counter-service game's bins are drawn so)
const BIG = {
  cube: 2,
  slab: 1.8,
  chilli: 1.3,
  leaf: 1.5,
  sprig: 1.6,
  drumstick: 1.1,
  prawn: 1.6,
  fish: 1.3,
  tomato: 1.5,
  brinjal: 1.2,
  okra: 1.4,
  clove: 1.6,
  root: 1.4,
  tblock: 1.2,
  crisp: 1.8,
  peanut: 1.8,
  cashew: 1.8,
  seed: 1.6,
  peppercorn: 1.5,
  grain: 1.5,
  split: 1.5,
  shred: 1.5,
  petal: 1.6,
  sugarcube: 1.8,
  block: 1.6,
  ice: 1.8,
  crystal: 2,
  strand: 1.5,
};

// cols: the colour of each slot (one, for a piece all of one colour), painted into its surface
export function pieceGeo(maker, cols = [0xffffff]) {
  const k = BIG[maker] ?? 1;
  // (painted at its life size, so its pattern grows with it, then drawn bigger)
  return MAKERS[maker]().map(([geo, slot]) => ({ geo: skin(plain(geo), maker, slot, cols[slot] ?? cols[0]).scale(k, k, k), slot }));
}

// a pan's fingerprint: its look, the pan, and each piece's size and detail; the bake
// keeps it beside where the pieces came to rest, so a look changed since is caught
// (binsettle.test.js) and baked again
export function sigOf(id) {
  const look = LOOKS[id];
  const shapes = look.parts.map(([m]) => {
    const b = new THREE.Box3();
    let n = 0;
    for (const { geo } of pieceGeo(m)) {
      geo.computeBoundingBox();
      b.union(geo.boundingBox);
      n += geo.attributes.position.count;
    }
    return [m, n, ...b.min.toArray(), ...b.max.toArray()].map((v) => (typeof v === 'number' ? Math.round(v * 1e5) : v));
  });
  const text = JSON.stringify([look, W, D, H, WALL, FILL, FULL, SMALL, shapes]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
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
const DUST = (c) => ['seed', [c], 45]; // (a powder's grain: specks of its own colour, lighter and darker)
const C = {
  onion: [0xb0408c, 0xffffff],
  red: [0xd8261a, 0x2a5a1a],
  dried: [0xa8180c, 0x6a4a1a],
  green: [0x3fa02a, 0x6a8a2a],
  leaf: [0x2f8a22, 0x2f8a22],
  darkleaf: [0x2c5a1a, 0x8a1a2a],
  drum: [0xd2622a, 0xfff4dc],
  golden: [0xe0a040, 0xfff4dc],
  prawn: [0xf27a4a, 0xd8401e],
  fish: [0x4f7c9e, 0x1a1a1a],
  steel: [0xd9dee5, 0xd9dee5],
};

export const LOOKS = {
  // ── oils, liquids and pastes: a pool, its spoon (drawn only in what's taken out: ./bins.js) or a bit of what it is ──
  oil: { fill: { c: 0xf0b822, dome: 0, wet: true }, parts: [['spoon', [0xd9dee5, 0xf0b822], 1]] },
  ghee: { fill: { c: 0xf6c844, dome: 0.006, wet: true }, parts: [['spoon', [0xd9dee5, 0xf6c844], 1]] },
  water: { fill: { c: 0x5ab8f6, dome: 0, wet: true }, parts: [] },
  milk: { fill: { c: 0xfffcf2, dome: 0, wet: true }, parts: [['spoon', [0xd9dee5, 0xfffcf2], 1]] },
  curd: { fill: { c: 0xffffff, dome: 0.016, wet: true }, parts: [['spoon', [0xd9dee5, 0xffffff], 1]] },
  saffron_milk: { fill: { c: 0xf6a83a, dome: 0, wet: true }, parts: [['strand', [0xc81e10, 0xe0301a], 12]] },
  tamarind: { fill: { c: 0x5a2410, dome: 0.006, wet: true }, parts: [['tblock', [0x84401c, 0x763818], 2]] },
  ginger_garlic: { fill: { c: 0xe8d29a, dome: 0.016 }, parts: [['clove', [0xfbf6ea], 3], ['root', [0xc8a070, 0xf4e6a8], 1], DUST(0xd8bc80)] },
  // ── powders: a heap, what it's made from on it ──
  karam: { fill: { c: 0xd02a1a, dome: 0.026 }, parts: [DUST(0xa81a10), ['chilli', C.dried, 3]] },
  chilli_powder: { fill: { c: 0xe8361e, dome: 0.026 }, parts: [DUST(0xf0603a), ['chilli', C.dried, 2]] },
  podi: { fill: { c: 0x9a5a2a, dome: 0.026 }, parts: [DUST(0x7a4220), ['split', [0xf2c440, 0xfbf4e0], 7], ['chilli', C.dried, 1]] },
  turmeric: { fill: { c: 0xf6b81a, dome: 0.026 }, parts: [DUST(0xe8a010), ['root', [0xc87a34, 0xff9a10], 3]] },
  rava: { fill: { c: 0xf2dc9a, dome: 0.022 }, parts: [['seed', [0xe6cc84, 0xf8e8b8, 0xead290], 60]] },
  sugar: { fill: { c: 0xffffff, dome: 0.022 }, parts: [['crystal', [0xffffff, 0xeef6ff], 50], ['sugarcube', [0xffffff], 4]] },
  // ── seeds and grains: a bed of them, heaped ──
  mustard: { fill: { c: 0x3a2216, dome: 0.012 }, parts: [['seed', [0x2a1810, 0x4a2c1a], 55]] },
  pepper: { fill: { c: 0x1e1814, dome: 0.012 }, parts: [['peppercorn', [0x161210, 0x2a201a], 30]] },
  cumin: { fill: { c: 0x8a6a3a, dome: 0.012 }, parts: [['grain', [0x7a5a2a, 0x9a7a44], 36]] },
  rice: { fill: { c: 0xfbf8ef, dome: 0.014 }, parts: [['grain', [0xffffff, 0xf2eee0], 45]] },
  rice_dal: { fill: { c: 0xf6efda, dome: 0.014 }, parts: [['grain', [0xffffff], 25], ['split', [0x9ac43a], 14]] },
  toor_dal: { fill: { c: 0xf2c430, dome: 0.014 }, parts: [['split', [0xf6c832, 0xe8b020], 34]] },
  peanuts: { pile: 'peanut', fill: { c: 0xb88850, dome: 0, level: H - 0.024 }, parts: [['peanut', [0xa8523a, 0xb8643f, 0x96462e], 26]] },
  tempering: { fill: { c: 0x3a2216, dome: 0.006 }, parts: [['seed', [0x2a1810], 25], ['leaf', C.leaf, 3], ['chilli', C.dried, 2], ['split', [0xfbf4e0], 6]] },
  // ── vegetables, whole or cut ──
  onion: { pile: 'petal', fill: { c: 0xe8c8d8, dome: 0, level: H - 0.02 }, parts: [['petal', [0x9a2a6e, 0xa83a7a, 0x8a2462], 30]] },
  tomato: { pile: 'tomato', parts: [['tomato', C.red, 9]] },
  green_chilli: { pile: 'chilli', parts: [['chilli', C.green, 16]] },
  chilli: { pile: 'chilli', parts: [['chilli', C.green, 16], ['root', [0xc8a070, 0xf4e6a8], 2]] },
  curry_leaves: { pile: 'leaf', fill: { c: 0x1e4a16, dome: 0, level: H - 0.016 }, parts: [['leaf', C.leaf, 30]] },
  coriander: { pile: 'sprig', fill: { c: 0x1e5a16, dome: 0, level: H - 0.016 }, parts: [['sprig', C.leaf, 30]] },
  gongura: { pile: 'leaf', fill: { c: 0x1a3a10, dome: 0, level: H - 0.016 }, parts: [['leaf', C.darkleaf, 28]] },
  brinjal: { pile: 'brinjal', parts: [['brinjal', [0x5a2a6a, 0x3a8a2a], 11]] },
  okra: { pile: 'okra', parts: [['okra', C.green, 16]] },
  coconut: { fill: { c: 0xfffcf4, dome: 0.018 }, parts: [['shred', [0xffffff, 0xf4eee0], 22], ['shell', [0x6a3a1a, 0xffffff], 1]] },
  jaggery: { pile: 'block', parts: [['block', [0x9a5a1a, 0xb06a22, 0x8a4a14], 13]] },
  fried_onion: { pile: 'crisp', fill: { c: 0xa86424, dome: 0, level: H - 0.016 }, parts: [['crisp', [0xd08a34, 0xe0a044, 0xb87028], 40]] },
  // ── meat and fish ──
  chicken: { pile: 'drumstick', over: 0.016, fill: { c: 0x9a2e16, dome: 0, level: H - 0.034 }, parts: [['drumstick', C.drum, 11]] },
  kodi: { pile: 'drumstick', over: 0.016, fill: { c: 0xa8601c, dome: 0, level: H - 0.034 }, parts: [['drumstick', C.golden, 11]] },
  mutton: { pile: 'slab', parts: [['slab', [0xa82a1e, 0xfff0e0], 20]] },
  fish: { pile: 'fish', parts: [['ice', [0xffffff, 0xd8eef8], 12], ['fish', C.fish, 7]] },
  prawns: { pile: 'prawn', parts: [['ice', [0xffffff, 0xd8eef8], 10], ['prawn', C.prawn, 22]] },
  // ── the tawa's toppings and fillings ──
  masala: { pile: 'cube', fill: { c: 0xd8a828, dome: 0, level: H - 0.022 }, parts: [['cube', [0xf6cc3a, 0xe8b42e], 14], ['seed', [0x2a1810], 8], ['leaf', C.leaf, 3]] },
  upma: { fill: { c: 0xf2e2b2, dome: 0.008 }, parts: [['seed', [0xead290, 0xf8e8b8], 36], ['cashew', [0xf0c878], 4], ['leaf', C.leaf, 2], ['seed', [0x2a1810], 7]] },
  cheese: { fill: { c: 0xffdc4a, dome: 0.008 }, parts: [['shred', [0xffd432, 0xffe470], 18]] },
};
