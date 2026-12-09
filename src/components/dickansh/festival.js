// What a festival day adds to the gateway's courtyard (./gateway.js): a
// toran of mango leaves strung across the arch's doorway, a banana plant
// tied either side of it (no South Indian doorway is dressed without the
// two), the temple's brass flag mast with its bells, and a tiffin cart
// under a striped awning with a dosa on the tawa and filter coffee in steel
// tumblers. Shapes only, each a few boxes and cones in one painted mesh; the
// cart's board is one of ./signs.js's.
//
// build({ arch }) → { group, ready, dispose } (`arch`: the doorway's
//   { halfWidth, lintel }, metres)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORDS, paintSign } from './signs';
import { tint } from './terrace';
import { rng } from './textures';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, seg = 12) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y + h / 2, z);

// a banana leaf, its foot at the origin, reaching out along x: a blade
// widest past its middle and coming to a point, folded up a little either
// side of its midrib, rising and then arching over by `droop`; its corners
// shared, so it shades as one bent surface, the midrib a paler line and the
// edges darker, as a leaf is
function bananaLeaf(len, droop, hex) {
  const ALONG = 10;
  const ACROSS = 4; // (each side of the midrib: two)
  const c = new THREE.Color(hex);
  const pos = [];
  const col = [];
  const idx = [];
  for (let j = 0; j <= ALONG; j++) {
    const u = j / ALONG;
    const half = 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7;
    // (up off the stem, over, and down: a quadratic arch)
    const x = u * len * (1 - 0.18 * droop * u);
    const y = len * (0.5 * u - (0.55 + droop) * u * u) * 0.6;
    for (let i = 0; i <= ACROSS; i++) {
      const v = i / ACROSS - 0.5;
      pos.push(x, y + Math.abs(v) * half * 0.35, v * 2 * half);
      const k = 1.12 - Math.abs(v) * 0.5;
      col.push(c.r * k, c.g * k, c.b * k);
      if (i < ACROSS && j < ALONG) {
        const a = j * (ACROSS + 1) + i;
        const b = a + ACROSS + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const ARCH_FRONT = 1.42; // the arch's face, where its garlands hang
const PLANTS = [
  [-4.9, 1.0],
  [4.9, 1.0],
];
const MAST = { x: -8.8, z: 10.5, h: 9.5 };
const CART = { x: 8.6, z: 11, turn: -0.6 };

export function build({ arch }) {
  const group = new THREE.Group();
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const r = rng(303);
  const matte = [];
  const metal = [];

  // the toran: a string, and mango leaves hung from it point down, green and a few gone yellow
  const TORAN = { y: arch.lintel - 0.04, half: arch.halfWidth - 0.1, leaves: 26 };
  matte.push(tint(new THREE.CylinderGeometry(0.012, 0.012, TORAN.half * 2, 5).rotateZ(Math.PI / 2).translate(0, TORAN.y, ARCH_FRONT), 0xc9b98a));
  for (let i = 0; i < TORAN.leaves; i++) {
    const x = -TORAN.half + ((i + 0.5) / TORAN.leaves) * TORAN.half * 2;
    const len = 0.34 + r() * 0.1;
    const leaf = new THREE.ConeGeometry(0.06, len, 5).rotateX(Math.PI).scale(1, 1, 0.18);
    matte.push(tint(leaf.rotateZ((r() - 0.5) * 0.25).translate(x, TORAN.y - len / 2, ARCH_FRONT), i % 6 === 2 ? 0xb9a52a : i % 2 ? 0x2f7a2a : 0x3f9232));
  }

  // the banana plants: a stem of sheaths, long leaves arching off its top, and a bunch
  for (const [px, pz] of PLANTS) {
    matte.push(tint(cyl(0.11, 0.17, 2.7, px, 0, pz, 10), 0x7f9a4a), tint(cyl(0.2, 0.24, 0.3, px, 0, pz, 10), 0x5a4a2a));
    const LEAVES = 7;
    for (let i = 0; i < LEAVES; i++) {
      const a = (i / LEAVES) * Math.PI * 2 + r() * 0.5;
      const len = 1.5 + r() * 0.5;
      const droop = 0.35 + r() * 0.45;
      // (a leaf: a blade folded a little along its midrib, rising off the stem's top and arching over)
      matte.push(bananaLeaf(len, droop, i % 3 ? 0x3d8f33 : 0x57a53c).rotateY(a).translate(px, 2.65, pz));
    }
    matte.push(tint(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1.5, 1).translate(px + 0.22, 2.2, pz + 0.12), 0xc8b432), tint(new THREE.ConeGeometry(0.09, 0.3, 6).rotateX(Math.PI).translate(px + 0.22, 1.82, pz + 0.12), 0x6a2a4a));
  }

  // the flag mast: a stone foot, the brass shaft, three arms of bells near its top
  matte.push(tint(box(1.5, 0.5, 1.5, MAST.x, 0.25, MAST.z), 0xb9a48a), tint(box(1.1, 0.35, 1.1, MAST.x, 0.675, MAST.z), 0xc9b59a));
  metal.push(cyl(0.16, 0.22, MAST.h, MAST.x, 0.85, MAST.z, 16), new THREE.ConeGeometry(0.2, 0.7, 12).translate(MAST.x, 0.85 + MAST.h + 0.35, MAST.z));
  for (let k = 0; k < 3; k++) {
    const y = 0.85 + MAST.h - 0.9 - k * 0.75;
    const reach = 0.9 - k * 0.12;
    metal.push(box(reach * 2, 0.06, 0.1, MAST.x, y, MAST.z), new THREE.TorusGeometry(0.21, 0.04, 6, 16).rotateX(Math.PI / 2).translate(MAST.x, y + 0.12, MAST.z));
    for (const s of [-1, 1]) metal.push(new THREE.ConeGeometry(0.09, 0.16, 8, 1, true).translate(MAST.x + s * (reach - 0.06), y - 0.14, MAST.z));
  }

  // the tiffin cart: a wooden counter on wheels under a striped awning
  const cart = [];
  const tin = [];
  cart.push(tint(box(2.4, 0.12, 1.1, 0, 0.95, 0), 0x8a5a2c), tint(box(2.3, 0.6, 1.0, 0, 0.6, 0), 0x2d6a8a));
  for (const sx of [-1, 1]) {
    cart.push(tint(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16).rotateZ(Math.PI / 2).translate(sx * 1.24, 0.34, 0.1), 0x3a2414));
    for (const sz of [-1, 1]) cart.push(tint(cyl(0.035, 0.035, 1.5, sx * 1.12, 1.0, sz * 0.48, 6), 0xb08a4a));
  }
  // (the awning: red and white, sloping to the front)
  const STRIPES = 8;
  for (let i = 0; i < STRIPES; i++) cart.push(tint(new THREE.BoxGeometry(2.7 / STRIPES, 0.03, 1.5).rotateX(0.18).translate(-1.35 + ((i + 0.5) * 2.7) / STRIPES, 2.52, 0.05), i % 2 ? 0xf3ead8 : 0xc0202c));
  // the tawa, a dosa on it and one folded on a leaf; idlis; the coffee
  cart.push(tint(cyl(0.42, 0.42, 0.05, -0.55, 1.01, 0, 24), 0x1c1c1e), tint(cyl(0.36, 0.36, 0.012, -0.55, 1.06, 0, 24), 0xd9a04a));
  cart.push(tint(box(0.6, 0.012, 0.36, 0.35, 1.016, 0.2), 0x2f7a2a), tint(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0.35, 1.03, 0.2), 0xd29a40));
  for (const [ix, iz] of [
    [0.25, -0.25],
    [0.4, -0.2],
    [0.33, -0.36],
  ])
    cart.push(tint(new THREE.SphereGeometry(0.07, 10, 6).scale(1, 0.45, 1).translate(ix, 1.05, iz), 0xf6f2e6));
  tin.push(cyl(0.2, 0.2, 0.02, 0.33, 1.012, -0.28, 20));
  for (const [tx, tz] of [
    [0.85, -0.2],
    [0.98, -0.05],
    [0.9, 0.22],
  ])
    tin.push(cyl(0.05, 0.04, 0.11, tx, 1.01, tz, 12), cyl(0.07, 0.06, 0.05, tx, 1.01, tz, 12));
  const turned = (list, out) => list.forEach((g) => out.push(g.rotateY(CART.turn).translate(CART.x, 0, CART.z)));
  turned(cart, matte);
  turned(tin, metal);

  const painted = new THREE.Mesh(keep(mergeGeometries(matte)), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  painted.castShadow = true;
  painted.receiveShadow = true;
  const brass = new THREE.Mesh(keep(mergeGeometries(metal)), keep(new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.9, roughness: 0.3 })));
  brass.castShadow = true;
  [...matte, ...metal].forEach((g) => g.dispose());
  group.add(painted, brass);

  // the cart's board, along the awning's front edge
  const boardMat = keep(new THREE.MeshStandardMaterial({ color: 0xc0202c, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.6, 0.6)), boardMat);
  const stall = new THREE.Group();
  stall.position.set(CART.x, 0, CART.z);
  stall.rotation.y = CART.turn;
  board.position.set(0, 2.1, 0.78);
  stall.add(board);
  group.add(stall);
  const ready = paintSign({
    w: 1024,
    h: 236,
    bg: '#c0202c',
    edge: '#ffe08a',
    lines: [
      { ...WORDS.tiffin, y: 96, size: 104, stroke: '#4a060c' },
      { en: 'HOT DOSA  ·  IDLI  ·  FILTER COFFEE', y: 186, size: 36, color: '#fff1c4', weight: 600 },
    ],
  })
    .then((tex) => {
      keep(tex);
      boardMat.color.set(0xffffff);
      boardMat.map = tex;
      boardMat.emissiveMap = tex;
      boardMat.emissiveIntensity = 0.35;
      boardMat.needsUpdate = true;
    })
    .catch(() => {});

  return {
    group,
    ready,
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
