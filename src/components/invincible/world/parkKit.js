// The parks and squares, drawn from ./parks.js's plan: the trees, bushes,
// flowers and grass are Quaternius's Stylized Nature MegaKit (CC0, out of
// public/kit/naturemega through lib/three/kit's pools, streamed by tile
// round the camera: a tile's items set as it comes within reach and freed as
// it goes); past their reach the park trees are the city's own cheap trunk
// and crown (./city.js's, in one draw), so a park seen from the air is still
// green. What is built (benches, lamps, the bandstands, the fountains, the
// ponds' rims, the stalls and their striped awnings, the playgrounds, the
// flower beds' borders, the sports ground's goals and hoops, the green
// belt's path) is code, a few shapes each in its own vertex colours, merged a
// tile at a time into one draw for each of its materials (built, water, the
// fountains' running jets, the lamps' glow, the paving), so three culls a
// tile out of view and a far one is never built. The plaza's flags wave in
// the vertex shader. The people are ./life.js's figures (a torso, a head,
// arms and legs), walking, running, sat on benches and on the grass; the
// ducks on the ponds a shape of their own.
//
//   createParks(world, { tier }) → { group, ready, update(t, camera, dt),
//     setNight(k), setDimension(d), stats, dispose() }
// It adds the plan's solid things to the map's index (./map.js's addBoxes),
// so the flying meets the bandstands, the fountains and the stalls it draws.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPool, loadKit } from '../../../lib/three/kit';
import { grain, lumpy } from '../../../lib/three/grain';
import { addBoxes } from './map';
import { PT, personAt, planParks, ptileOf, ptilesNear, sportsLayout } from './parks';

// by tier (the stage's name for the middle one is `medium`): the kit's streamed reach and its bands
// [full, LOD1]; how far the built things are drawn; how far the people go and how many at once; how
// many of each kit family's models; the far trees' crowns' detail
const TIERS = {
  low: { reach: 170, bands: [22, 70], built: 400, folk: 130, cap: 110, trees: 2, bushes: 1, flowers: 1, grass: 0, rocks: 1, streets: 1, shadows: false, crown: 0 },
  mid: { reach: 250, bands: [30, 90], built: 600, folk: 240, cap: 260, trees: 3, bushes: 2, flowers: 2, grass: 1, rocks: 2, streets: 1, shadows: true, crown: 0 },
  high: { reach: 440, bands: [55, 180], built: 900, folk: 360, cap: 420, trees: 5, bushes: 2, flowers: 3, grass: 1, rocks: 3, streets: 2, shadows: true, crown: 1 },
  ultra: { reach: 600, bands: [80, 260], built: 1300, folk: 480, cap: 600, trees: 5, bushes: 2, flowers: 3, grass: 1, rocks: 3, streets: 2, shadows: true, crown: 1 },
};
// the kit's models for each of the plan's families, and the size each is drawn at
const MODELS = {
  trees: ['CommonTree_1', 'CommonTree_3', 'CommonTree_4', 'CommonTree_2', 'CommonTree_5'],
  bushes: ['Bush_Common_Flowers', 'Bush_Large'],
  flowers: ['Flower_3_Group', 'Flower_1_Group', 'Flower_4_Group'],
  grass: ['Grass_Wispy_Tall'],
  rocks: ['Rock_Medium_1', 'Rock_Medium_3', 'Rock_Medium_2'],
  // (the street trees: the kit's smallest, light enough to line every pavement in reach)
  streets: ['CommonTree_5', 'CommonTree_3'],
};
const PAVEMENT = 0.07; // the kit pavement's top (./pavingKit.js), where a street tree stands
const SIZE = { Bush_Large: 0.7, Flower_3_Group: 0.5, Flower_1_Group: 0.62, Flower_4_Group: 0.45, Grass_Wispy_Tall: 0.75 };
const SHIRTS = [0xc94b3a, 0x3a6fb5, 0x2f8a5f, 0xe2b13c, 0x7a4fa0, 0xe8e6e0, 0x2c2f36, 0xd67b3a, 0x4fa3b8, 0xb83d6e, 0x5fb0a0, 0xf0a0b8];
const LEGS = [0x2c3a55, 0x3b3b3e, 0x6b5a45, 0x1d1f24, 0x8a7c66, 0x41556b, 0x7a3b3b];
const SKIN = [0xf2cfb4, 0xe0ac8a, 0xc68863, 0x9b6747, 0x6e4632];
// the market's awnings, in the city's own colours (none of them anyone's brand)
const AWNINGS = [0x2f7f6f, 0xd2553b, 0x2e5a9e, 0xe0a628, 0x7d3f8c, 0x3f8f3a];
const GOODS = [0xd8402c, 0xf08a24, 0x6fae3a, 0xf2d040, 0xe58fb0, 0xc89a5c];
const BLANKETS = [0xc0392b, 0x2f6fb0, 0xe8c547, 0x3e8e5a, 0xe6e2da];

// ── the shapes, each part in its own vertex colour (as ./life.js builds its cars) ──
function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const g = (geo.index ? geo.toNonIndexed() : geo).clone();
  g.scale(...s).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 8, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const disc = (r, n = 24) => new THREE.CircleGeometry(r, n).rotateX(-Math.PI / 2);
const STONE = 0xc9c2b4;
const IRON = 0x2b2f33;
const WOOD = 0x8a5a33;
const WHITE = 0xf0ede4;

// The built parts of one thing, in its own frame (facing +z): { built, water, jets, glow } lists.
function shapeOf(kind, o = {}) {
  const B = [];
  const Wt = [];
  const J = [];
  const G = [];
  if (kind === 'bench') {
    B.push(part(box(1.8, 0.07, 0.45), WOOD, [0, 0.45, 0]), part(box(1.8, 0.38, 0.06), WOOD, [0, 0.74, -0.22], [-0.12, 0, 0]));
    for (const x of [-0.8, 0.8]) B.push(part(box(0.06, 0.45, 0.42), IRON, [x, 0.225, 0]), part(box(0.06, 0.05, 0.46), IRON, [x, 0.62, 0]));
  } else if (kind === 'lamp') {
    B.push(part(cyl(0.06, 0.09, 4, 6), 0x2f3b33, [0, 2, 0]), part(cyl(0.3, 0.12, 0.18, 8), 0x2f3b33, [0, 4.1, 0]));
    G.push(part(new THREE.SphereGeometry(0.24, 8, 6), 0xffffff, [0, 3.86, 0]));
  } else if (kind === 'bandstand') {
    B.push(part(cyl(4.6, 4.8, 1, 8), 0xb8b0a2, [0, 0.5, 0], [0, Math.PI / 8, 0]), part(box(2.2, 0.5, 1.2), 0xb8b0a2, [0, 0.25, 5]));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      B.push(part(cyl(0.12, 0.12, 4.2, 6), WHITE, [Math.cos(a) * 4.2, 3.1, Math.sin(a) * 4.2]));
      const b = a + Math.PI / 8;
      if (k !== 2) B.push(part(box(3.1, 0.08, 0.08), WHITE, [Math.cos(b) * 3.9, 1.9, Math.sin(b) * 3.9], [0, -b + Math.PI / 2, 0]));
      G.push(part(new THREE.SphereGeometry(0.11, 6, 4), 0xffffff, [Math.cos(b) * 5.1, 5.05, Math.sin(b) * 5.1]));
    }
    B.push(part(cyl(5.4, 5.4, 0.25, 8), WHITE, [0, 5.25, 0], [0, Math.PI / 8, 0]), part(new THREE.ConeGeometry(5.5, 2.4, 8), 0x3f6b4f, [0, 6.6, 0], [0, Math.PI / 8, 0]), part(new THREE.SphereGeometry(0.3, 8, 6), 0xd9b44a, [0, 7.95, 0]));
  } else if (kind === 'fountain') {
    const { r, tall } = o;
    B.push(part(cyl(r, r + 0.15, 0.6, 28, true), STONE, [0, 0.3, 0]), part(new THREE.TorusGeometry(r, 0.16, 4, 28).rotateX(Math.PI / 2), STONE, [0, 0.6, 0]));
    Wt.push(part(disc(r - 0.05, 28), 0xffffff, [0, 0.48, 0]));
    if (tall) {
      B.push(part(cyl(0.35, 0.5, 1.6, 10), STONE, [0, 0.8, 0]), part(cyl(1.25, 0.35, 0.35, 16), STONE, [0, 1.75, 0]), part(cyl(0.14, 0.22, 0.8, 8), STONE, [0, 2.3, 0]), part(cyl(0.56, 0.18, 0.22, 12), STONE, [0, 2.75, 0]));
      Wt.push(part(disc(1.15, 16), 0xffffff, [0, 1.9, 0]), part(disc(0.5, 12), 0xffffff, [0, 2.84, 0]));
      J.push(part(cyl(0.05, 0.12, 1.3, 8, true), 0xffffff, [0, 3.5, 0]), part(cyl(1.18, 1.4, 1.3, 18, true), 0xffffff, [0, 1.25, 0]), part(cyl(0.53, 0.66, 0.9, 12, true), 0xffffff, [0, 2.35, 0]));
    } else {
      B.push(part(cyl(0.25, 0.35, 0.9, 8), STONE, [0, 0.45, 0]));
      J.push(part(cyl(0.05, 0.1, 1.2, 8, true), 0xffffff, [0, 1.5, 0]), part(cyl(0.35, 0.9, 0.6, 12, true), 0xffffff, [0, 0.95, 0]));
    }
  } else if (kind === 'pond') {
    Wt.push(part(disc(o.r, 40), 0xffffff, [0, 0.05, 0]));
    B.push(part(new THREE.TorusGeometry(o.r, 0.5, 4, 40).rotateX(Math.PI / 2), 0x8f8a80, [0, 0.05, 0], [0, 0, 0], [1, 0.5, 1]));
  } else if (kind === 'stall') {
    const c = AWNINGS[o.c % AWNINGS.length];
    B.push(part(box(3, 0.9, 1.1), 0x9b6b3f, [0, 0.45, 0]), part(box(3.02, 0.6, 0.04), c, [0, 0.5, 0.56]), part(box(3, 1.6, 0.05), 0x7a5232, [0, 1.6, -0.6]));
    for (const x of [-1.45, 1.45]) for (const z of [-0.55, 0.55]) B.push(part(cyl(0.04, 0.04, 2.5, 5), IRON, [x, 1.25, z]));
    // the awning: six stripes, its colour and white, sloping down over the front
    for (let k = 0; k < 6; k++) B.push(part(box(0.52, 0.04, 1.8), k % 2 ? 0xf4f0e6 : c, [-1.3 + k * 0.52, 2.45, 0.2], [0.28, 0, 0]));
    B.push(part(box(3.12, 0.22, 0.04), c, [0, 2.1, 1.08]));
    for (let k = 0; k < 3; k++) B.push(part(box(0.7, 0.2, 0.5), GOODS[(o.goods + k * 2) % GOODS.length], [-0.95 + k * 0.95, 1.0, 0.15]));
  } else if (kind === 'swings') {
    for (const x of [-2, 2]) for (const z of [-0.8, 0.8]) B.push(part(cyl(0.06, 0.06, 2.9, 6), 0xd23f2f, [x, 1.38, z * 0.55], [z > 0 ? 0.3 : -0.3, 0, 0]));
    B.push(part(cyl(0.06, 0.06, 4.2, 6), 0xd23f2f, [0, 2.75, 0], [0, 0, Math.PI / 2]));
    for (const x of [-0.9, 0.9]) {
      B.push(part(box(0.5, 0.05, 0.24), 0x222222, [x, 0.55, 0]));
      for (const s of [-0.22, 0.22]) B.push(part(box(0.02, 2.2, 0.02), 0x888888, [x + s, 1.65, 0]));
    }
  } else if (kind === 'slide') {
    B.push(part(box(1.2, 0.1, 1.2), 0x2e6fd2, [0, 1.8, -1]));
    for (const x of [-0.55, 0.55]) for (const z of [-1.55, -0.45]) B.push(part(cyl(0.05, 0.05, 2.6, 6), 0x2e6fd2, [x, 1.3, z]));
    B.push(part(box(0.7, 0.06, 3.4), 0xf2c12e, [0, 1.0, 0.95], [0.55, 0, 0]));
    for (let k = 0; k < 5; k++) B.push(part(box(0.6, 0.05, 0.08), 0xf2c12e, [0, 0.35 + k * 0.33, -1.75]));
  } else if (kind === 'frame') {
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) B.push(part(cyl(0.06, 0.06, 2.2, 6), 0x3aa655, [x, 1.1, z]));
    for (const y of [1.1, 2.2])
      for (const [p, r] of [
        [[0, y, -1.2], 0],
        [[0, y, 1.2], 0],
        [[-1.2, y, 0], Math.PI / 2],
        [[1.2, y, 0], Math.PI / 2],
      ])
        B.push(part(cyl(0.05, 0.05, 2.4, 6), y > 2 ? 0xf2c12e : 0x3aa655, p, [0, r, Math.PI / 2]));
  } else if (kind === 'seesaw') {
    B.push(part(box(0.3, 0.5, 0.3), IRON, [0, 0.25, 0]), part(box(0.3, 0.08, 3.4), 0xe07a2c, [0, 0.55, 0], [0.12, 0, 0]));
    for (const z of [-1.4, 1.4]) B.push(part(box(0.4, 0.25, 0.05), IRON, [0, 0.75 - z * 0.12, z]));
  } else if (kind === 'surface') {
    B.push(part(disc(o.r, 24), o.c ? 0xd9c48f : 0xb8483a, [0, 0.03, 0]));
  } else if (kind === 'bed') {
    B.push(part(box(o.w - 0.3, 0.12, o.d - 0.3), 0x4a3626, [0, 0.06, 0]));
    for (const s of [-1, 1]) B.push(part(box(o.w, 0.3, 0.2), STONE, [0, 0.15, (s * (o.d - 0.2)) / 2]), part(box(0.2, 0.3, o.d), STONE, [(s * (o.w - 0.2)) / 2, 0.15, 0]));
  } else if (kind === 'blanket') {
    B.push(part(box(2, 0.02, 1.5), BLANKETS[o.c % BLANKETS.length], [0, 0.02, 0]), part(box(2.01, 0.025, 0.22), 0xf6f3ea, [0, 0.022, 0]));
  } else if (kind === 'flagpole') {
    B.push(part(cyl(0.06, 0.09, 9, 8), 0xdcdcdc, [0, 4.5, 0]), part(new THREE.SphereGeometry(0.14, 8, 6), 0xd9b44a, [0, 9.1, 0]));
  } else if (kind === 'goal') {
    for (const x of [-3.66, 3.66]) B.push(part(cyl(0.06, 0.06, 2.44, 6), 0xffffff, [x, 1.22, 0]), part(cyl(0.04, 0.04, 2.7, 5), 0xdddddd, [x, 1.22, -0.9], [0.6, 0, 0]));
    B.push(part(cyl(0.06, 0.06, 7.32, 6), 0xffffff, [0, 2.44, 0], [0, 0, Math.PI / 2]));
  } else if (kind === 'hoop') {
    B.push(part(cyl(0.08, 0.1, 3.4, 6), 0x3c4148, [0, 1.7, -0.4]), part(box(0.08, 0.08, 0.9), 0x3c4148, [0, 3.35, 0.05]), part(box(1.8, 1.05, 0.05), 0xf4f4f4, [0, 3.45, 0.5]));
    B.push(part(new THREE.TorusGeometry(0.23, 0.02, 4, 14).rotateX(Math.PI / 2), 0xe0641c, [0, 3.05, 0.78]));
  } else if (kind === 'sculpture') {
    B.push(part(cyl(1.1, 1.25, 0.8, 12), STONE, [0, 0.4, 0]), part(new THREE.TorusGeometry(0.85, 0.16, 6, 20), 0x8c6a3c, [0, 1.85, 0]), part(new THREE.SphereGeometry(0.32, 10, 8), 0xb08a4c, [0, 1.85, 0]));
  }
  return { built: B, water: Wt, jets: J, glow: G };
}

// ── the paving's textures: setts (repeated), the plaza's inlay, the sports ground ──
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function settsTexture() {
  const t = canvas(256, 256, (x) => {
    x.fillStyle = '#9d968a';
    x.fillRect(0, 0, 256, 256);
    // (stone setts in staggered courses, each its own shade)
    for (let r = 0; r < 8; r++)
      for (let c = -1; c < 6; c++) {
        const v = 140 + ((r * 37 + c * 91) % 40);
        x.fillStyle = `rgb(${v + 22},${v + 14},${v})`;
        x.fillRect(c * 48 + (r % 2) * 24 + 2, r * 32 + 2, 44, 28);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function plazaTexture() {
  return canvas(1024, 1024, (x, w) => {
    const m = w / 59; // pixels a metre
    const c = w / 2;
    x.clearRect(0, 0, w, w);
    // a dark border, the four ways in in warm stone edged in gold, a gold ring and the globe at each
    x.strokeStyle = '#3d3a36';
    x.lineWidth = 0.7 * m;
    x.strokeRect(1.2 * m, 1.2 * m, w - 2.4 * m, w - 2.4 * m);
    for (let k = 0; k < 4; k++) {
      x.save();
      x.translate(c, c);
      x.rotate((k * Math.PI) / 2);
      x.fillStyle = '#8a5d42';
      x.fillRect(-3.2 * m, 17 * m, 6.4 * m, 12 * m);
      x.fillStyle = '#c9a54a';
      x.fillRect(-3.4 * m, 17 * m, 0.25 * m, 12 * m);
      x.fillRect(3.15 * m, 17 * m, 0.25 * m, 12 * m);
      x.strokeStyle = '#d8b555';
      x.lineWidth = 0.35 * m;
      x.beginPath();
      x.arc(0, 23.5 * m, 2.3 * m, 0, Math.PI * 2);
      x.stroke();
      x.beginPath();
      x.ellipse(0, 23.5 * m, 2.3 * m, 0.9 * m, 0, 0, Math.PI * 2);
      x.moveTo(0, 21.2 * m);
      x.lineTo(0, 25.8 * m);
      x.stroke();
      // fans of darker stone toward the corners
      x.fillStyle = 'rgba(70,64,58,0.35)';
      for (let f = 0; f < 5; f++) {
        x.beginPath();
        x.moveTo(24 * m, 24 * m);
        x.arc(24 * m, 24 * m, 4.5 * m, Math.PI + (f * Math.PI) / 10, Math.PI + ((f + 0.5) * Math.PI) / 10);
        x.fill();
      }
      x.restore();
    }
  });
}
function sportsTexture(g) {
  const S = sportsLayout(g);
  return canvas(1024, 512, (x, w, h) => {
    const sx = w / g.w;
    const sz = h / g.d;
    const X = (v) => (v - (g.x - g.w / 2)) * sx;
    const Z = (v) => (v - (g.z - g.d / 2)) * sz;
    x.fillStyle = '#4f7d3a';
    x.fillRect(0, 0, w, h);
    const T = S.track;
    // the track: a red stadium, its lanes, the green inside it striped where it's mown
    const lane = (r) => {
      x.beginPath();
      x.ellipse(X(T.cx + T.L / 2), Z(T.cz), r * sx, r * sz, 0, -Math.PI / 2, Math.PI / 2);
      x.ellipse(X(T.cx - T.L / 2), Z(T.cz), r * sx, r * sz, 0, Math.PI / 2, (3 * Math.PI) / 2);
      x.closePath();
    };
    lane(T.r + T.lanes * T.lane + 0.3);
    x.fillStyle = '#b5523b';
    x.fill();
    lane(T.r);
    x.fillStyle = '#55893d';
    x.fill();
    x.strokeStyle = '#f4efe6';
    x.lineWidth = 1.2;
    for (let k = 0; k <= T.lanes; k++) {
      lane(T.r + k * T.lane);
      x.stroke();
    }
    const P = S.pitch;
    for (let k = 0; k < 8; k++) {
      x.fillStyle = k % 2 ? '#5a9142' : '#62994a';
      x.fillRect(X(P.x - P.w / 2 + (k * P.w) / 8), Z(P.z - P.d / 2), (P.w / 8) * sx, P.d * sz);
    }
    x.lineWidth = 2;
    x.strokeRect(X(P.x - P.w / 2), Z(P.z - P.d / 2), P.w * sx, P.d * sz);
    x.beginPath();
    x.moveTo(X(P.x), Z(P.z - P.d / 2));
    x.lineTo(X(P.x), Z(P.z + P.d / 2));
    x.stroke();
    x.beginPath();
    x.ellipse(X(P.x), Z(P.z), 4 * sx, 4 * sz, 0, 0, Math.PI * 2);
    x.stroke();
    for (const s of [-1, 1]) x.strokeRect(X(P.x + s * (P.w / 2) - (s > 0 ? 6 : 0)), Z(P.z - 7), 6 * sx, 14 * sz);
    // the courts: blue in a green surround, their lines and keys
    for (const c of S.courts) {
      x.fillStyle = '#3c7a5a';
      x.fillRect(X(c.x - c.w / 2 - 0.8), Z(c.z - c.d / 2 - 0.8), (c.w + 1.6) * sx, (c.d + 1.6) * sz);
      x.fillStyle = '#2f5f9e';
      x.fillRect(X(c.x - c.w / 2), Z(c.z - c.d / 2), c.w * sx, c.d * sz);
      x.strokeRect(X(c.x - c.w / 2), Z(c.z - c.d / 2), c.w * sx, c.d * sz);
      x.beginPath();
      x.moveTo(X(c.x - c.w / 2), Z(c.z));
      x.lineTo(X(c.x + c.w / 2), Z(c.z));
      x.stroke();
      x.fillStyle = '#c8573c';
      for (const s of [-1, 1]) x.fillRect(X(c.x - 2.4), Z(s > 0 ? c.z + c.d / 2 - 5.8 : c.z - c.d / 2), 4.8 * sx, 5.8 * sz);
    }
  });
}
function streaks() {
  const t = canvas(32, 128, (x) => {
    x.fillStyle = '#9fc4d8';
    x.fillRect(0, 0, 32, 128);
    for (let k = 0; k < 40; k++) {
      x.fillStyle = `rgba(255,255,255,${0.35 + ((k * 37) % 60) / 100})`;
      x.fillRect((k * 13) % 32, (k * 29) % 128, 2, 10 + ((k * 7) % 22));
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1.5);
  return t;
}
// the flags' four designs side by side: the Guardians' ring and globe on navy, the city's teal
// and white with a gold star, red with a white band, and gold with the globe in navy
function flagTexture() {
  return canvas(1024, 160, (x) => {
    const globe = (cx, col) => {
      x.strokeStyle = col;
      x.lineWidth = 7;
      x.beginPath();
      x.arc(cx, 80, 44, 0, Math.PI * 2);
      x.stroke();
      x.beginPath();
      x.ellipse(cx, 80, 44, 16, 0, 0, Math.PI * 2);
      x.moveTo(cx, 36);
      x.lineTo(cx, 124);
      x.stroke();
    };
    x.fillStyle = '#1d2b4a';
    x.fillRect(0, 0, 256, 160);
    globe(128, '#e0b84a');
    x.fillStyle = '#2f8a86';
    x.fillRect(256, 0, 256, 80);
    x.fillStyle = '#f2efe6';
    x.fillRect(256, 80, 256, 80);
    x.fillStyle = '#e0b84a';
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 14 : 34;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      x.lineTo(384 + Math.cos(a) * r, 80 + Math.sin(a) * r);
    }
    x.fill();
    x.fillStyle = '#a8262f';
    x.fillRect(512, 0, 256, 160);
    x.fillStyle = '#f2efe6';
    x.save();
    x.translate(640, 80);
    x.rotate(-0.5);
    x.fillRect(-200, -18, 400, 36);
    x.restore();
    x.fillStyle = '#e0b84a';
    x.fillRect(768, 0, 256, 160);
    globe(896, '#1d2b4a');
  });
}

// a flat strip from (x, z) to (x1, z1), `w` wide, for the belt's path
function strip(p) {
  const dx = p.x1 - p.x;
  const dz = p.z1 - p.z;
  return part(box(p.w, 0.02, Math.hypot(dx, dz) + 0.6), 0x6e6452, [(p.x + p.x1) / 2, 0.03, (p.z + p.z1) / 2], [0, Math.atan2(dx, dz), 0]);
}

export function createParks(world, { tier = 'mid' } = {}) {
  const T = TIERS[tier === 'medium' ? 'mid' : tier] ?? TIERS.mid;
  const plan = planParks(world);
  addBoxes(world, plan.boxes);
  const group = new THREE.Group();
  group.name = 'parks';
  const living = new THREE.Group(); // the trees, the flowers, the people: none in the burnt or the drowned city
  living.name = 'parks-living';
  group.add(living);
  const stats = { built: 0, kit: 0, people: 0, far: 0 };
  let gone = false;

  // ── the materials ──
  const builtMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2a5560, roughness: 0.08, metalness: 0.25 });
  const jetTex = streaks();
  const jetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: jetTex, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf2efe6 });
  const paveOpts = { roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const sports = world.landmarks.find((l) => l.id === 'sports');
  const paving = {
    setts: new THREE.MeshStandardMaterial({ ...paveOpts, map: settsTexture() }),
    plaza: new THREE.MeshStandardMaterial({ ...paveOpts, map: plazaTexture(), transparent: true, depthWrite: false }),
    sports: sports ? new THREE.MeshStandardMaterial({ ...paveOpts, map: sportsTexture(sports) }) : null,
  };

  // ── the built things, a tile's merged into a draw a material when it comes within reach ──
  const shapes = new Map(); // a shape's parts, made once
  const shape = (kind, o, key = kind) => {
    if (!shapes.has(key)) shapes.set(key, shapeOf(kind, o));
    return shapes.get(key);
  };
  const M = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  const Q = new THREE.Quaternion();
  const V = new THREE.Vector3();
  const ONE = new THREE.Vector3(1, 1, 1);
  function buildTile(key) {
    const b = plan.tiles.get(key);
    const out = { built: [], water: [], jets: [], glow: [], setts: [], plaza: [], sports: [] };
    const add = (s, x, z, yaw = 0, y = 0) => {
      M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), ONE);
      for (const k of ['built', 'water', 'jets', 'glow']) for (const g of s[k]) out[k].push(g.clone().applyMatrix4(M));
    };
    for (const t of b.benches) add(shape('bench'), t.x, t.z, t.yaw);
    for (const t of b.lamps) add(shape('lamp'), t.x, t.z);
    for (const t of b.bandstands) add(shape('bandstand'), t.x, t.z);
    for (const t of b.fountains) add(shape('fountain', t, `fountain:${t.r}:${t.tall}`), t.x, t.z);
    for (const t of b.ponds) add(shape('pond', t, `pond:${t.r}`), t.x, t.z);
    for (const t of b.stalls) add(shape('stall', t, `stall:${t.c}:${t.goods}`), t.x, t.z, t.yaw);
    for (const t of b.play) add(shape(t.kind), t.x, t.z, t.yaw);
    for (const t of b.surfaces) add(shape('surface', t, `surface:${t.r}:${t.c}`), t.x, t.z);
    for (const t of b.beds) add(shape('bed', t, `bed:${t.w}:${t.d}`), t.x, t.z);
    for (const t of b.blankets) add(shape('blanket', t, `blanket:${t.c}`), t.x, t.z, t.yaw);
    for (const t of b.flags) add(shape('flagpole'), t.x, t.z);
    for (const t of b.goals) add(shape('goal'), t.x, t.z, t.yaw);
    for (const t of b.hoops) add(shape('hoop'), t.x, t.z, t.yaw);
    for (const t of b.sculptures) add(shape('sculpture'), t.x, t.z, t.yaw);
    for (const p of b.paths) out.built.push(strip(p));
    for (const p of b.pavings) {
      let g;
      if (p.r) g = new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2);
      else g = new THREE.PlaneGeometry(p.w, p.d).rotateX(-Math.PI / 2);
      // (setts by the metre, two to a texture's width; the others stretched over their ground)
      if (p.tex === 'setts') {
        const uv = g.attributes.uv;
        const pos = g.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 6, pos.getZ(i) / 6);
      }
      g.translate(p.x, p.tex === 'plaza' ? 0.035 : 0.025, p.z);
      out[p.tex].push(g);
    }
    const tile = new THREE.Group();
    tile.name = `parks:${key}`;
    const mats = { built: builtMat, water: waterMat, jets: jetMat, glow: glowMat, setts: paving.setts, plaza: paving.plaza, sports: paving.sports };
    for (const [k, list] of Object.entries(out)) {
      if (!list.length || !mats[k]) continue;
      const geo = mergeGeometries(list.map((g) => (k === 'built' || k === 'water' || k === 'jets' || k === 'glow' ? g : g.toNonIndexed())), false);
      for (const g of list) g.dispose();
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mats[k]);
      mesh.name = `parks:${k}`;
      mesh.castShadow = T.shadows && k === 'built';
      mesh.receiveShadow = k !== 'glow' && k !== 'jets';
      mesh.renderOrder = k === 'plaza' ? 1 : 0;
      tile.add(mesh);
      stats.built += geo.attributes.position.count / 3;
    }
    return tile;
  }
  const built = new Map(); // key → its tile's group
  const builtNow = new Set();

  // ── the flags on the plaza, waving ──
  const flagT = { value: 0 };
  const flagList = plan.tiles.size ? [...plan.tiles.values()].flatMap((b) => b.flags) : [];
  let flags = null;
  if (flagList.length) {
    const parts = flagList.map((f) => {
      const g = new THREE.PlaneGeometry(2.4, 1.5, 12, 3).translate(1.2, 0, 0);
      const uv = g.attributes.uv;
      const wave = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i++) {
        wave[i * 2] = uv.getX(i);
        wave[i * 2 + 1] = f.x * 0.37 + f.z * 0.21;
        uv.setX(i, (f.c + uv.getX(i)) / 4);
      }
      g.setAttribute('aWave', new THREE.BufferAttribute(wave, 2));
      M.compose(V.set(f.x, 8.1, f.z), Q.setFromAxisAngle(UP, f.yaw), ONE);
      return g.applyMatrix4(M);
    });
    const mat = new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uFlagT = flagT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aWave;\nuniform float uFlagT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  // (along the flag from the pole, the cloth rippling more toward its end)\n  transformed += normal * sin(aWave.x * 7.0 - uFlagT * 5.0 + aWave.y) * 0.16 * aWave.x;');
    };
    flags = new THREE.Mesh(mergeGeometries(parts, false), mat);
    flags.name = 'parks:flags';
    flags.castShadow = T.shadows;
    group.add(flags);
  }

  // ── the park trees past the kit's reach: the city's cheap trunk and crown, one draw ──
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
  const leaf = grain(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), 'leaf', { repeat: 2, tier });
  const greens = [0x3d6a2a, 0x4f7a2f, 0x35602c, 0x5b7d34, 0x46702b].map((c) => new THREE.Color(c));
  const farTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 4, 1, true).translate(0, 0.5, 0), bark, Math.max(1, plan.trees.length));
  const farCrowns = new THREE.InstancedMesh(lumpy(1, { detail: T.crown, seed: 7, amount: 0.18 }), leaf, Math.max(1, plan.trees.length));
  for (const m of [farTrunks, farCrowns]) {
    // (no shadow: they are past the sun's shadow box round him, and a shadow pass over thousands is for nothing)
    m.castShadow = false;
    m.receiveShadow = true;
    m.name = 'parks:far-trees';
    living.add(m);
  }
  const kitTiles = new Set(); // the tiles whose trees the kit draws now
  function writeFar() {
    let n = 0;
    for (const t of plan.trees) {
      if (kitTiles.has(ptileOf(t.x, t.z))) continue;
      const s = (t.s - 0.62) / 0.13; // (the map's own size back)
      farTrunks.setMatrixAt(n, M.compose(V.set(t.x, 0, t.z), Q.identity(), new THREE.Vector3(1, s * 0.9, 1)));
      farCrowns.setMatrixAt(n, M.compose(V.set(t.x, s * 1.75, t.z), Q.setFromAxisAngle(UP, t.id), new THREE.Vector3(s, s * (0.95 + (t.id % 5) * 0.06), s)));
      farCrowns.setColorAt(n, greens[t.id % greens.length]);
      n++;
    }
    farTrunks.count = farCrowns.count = n;
    farTrunks.instanceMatrix.needsUpdate = farCrowns.instanceMatrix.needsUpdate = true;
    if (farCrowns.instanceColor) farCrowns.instanceColor.needsUpdate = true;
    farTrunks.computeBoundingSphere();
    farCrowns.computeBoundingSphere();
    stats.far = n;
  }
  writeFar();

  // ── the kit: a pool a model, its items set a tile at a time ──
  const kit = loadKit('naturemega');
  const pools = {}; // family → [pool a model]
  const ready = kit.manifest
    .then(() => {
      if (gone) return;
      for (const [family, names] of Object.entries(MODELS)) {
        const n = T[family];
        pools[family] = names.slice(0, n).map((name) => {
          // (the trees out to past their tiles' edge, where the cheap ones take over; the small things only near)
          // (the street trees to the reach and no further: nothing stands in for them past it, as before)
          const big = family === 'trees' || family === 'streets';
          const reach = family === 'trees' ? T.reach + 300 : family === 'streets' ? T.reach + 50 : family === 'bushes' ? T.reach : T.reach * 0.6;
          const k = family === 'trees' ? 1 : family === 'streets' ? 0.7 : 0.6;
          const pool = createPool(kit, name, { bands: [T.bands[0] * k, T.bands[1] * k], reach, cap: big ? 256 : 128, shadows: T.shadows && big });
          living.add(pool.group);
          return { name, pool };
        });
      }
      kitTiles.clear();
    })
    .catch((e) => console.warn(`parks kit: ${e?.message ?? e}`));
  function setKit(key, on) {
    const b = plan.tiles.get(key);
    for (const [family, list] of Object.entries(pools)) {
      if (!list.length) continue;
      if (!on || !b) {
        for (const { pool } of list) pool.free(key);
        continue;
      }
      const by = list.map(() => []);
      for (const t of b[family]) by[t.v % list.length].push({ x: t.x, y: family === 'streets' ? PAVEMENT : 0, z: t.z, yaw: t.yaw, scale: t.s * (SIZE[list[t.v % list.length].name] ?? 1) });
      list.forEach(({ pool }, k) => pool.set(key, by[k]));
    }
  }

  // ── the people: ./life.js's figure, arms too; the ducks ──
  const cap = T.cap;
  const fig = (geo) => new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), cap);
  const torso = fig(new THREE.BoxGeometry(0.42, 0.62, 0.24).translate(0, 1.16, 0));
  const head = fig(new THREE.IcosahedronGeometry(0.13, T.crown).translate(0, 1.62, 0));
  const limbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.85, 0.16).translate(0, -0.425, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), cap * 4);
  const duckGeo = mergeGeometries([part(box(0.28, 0.2, 0.46), 0xffffff, [0, 0.1, 0]), part(box(0.16, 0.16, 0.16), 0x2f6a3a, [0, 0.28, 0.2]), part(box(0.06, 0.04, 0.1), 0xe8a030, [0, 0.27, 0.32])], false);
  const ducks = new THREE.InstancedMesh(duckGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 64);
  for (const m of [torso, head, limbs, ducks]) {
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = T.shadows && m !== ducks;
    m.name = m === ducks ? 'parks:ducks' : 'parks:people';
    living.add(m);
  }
  let crowd = true; // (nobody about in the burnt and the drowned city)
  const C = new THREE.Color();
  const AX = new THREE.Vector3(1, 0, 0);
  const LQ = new THREE.Quaternion();
  const S = new THREE.Vector3();
  const L = new THREE.Vector3();
  const BODY = new THREE.Matrix4();
  // one person's figure into slot n (y up, their own frame, then theirs placed in the world)
  function drawPerson(p, a, n, t) {
    const sit = a.pose === 'bench' ? 0.4 : a.pose === 'ground' ? 0.78 : 0;
    BODY.compose(V.set(a.x, a.y - sit * a.s, a.z), Q.setFromAxisAngle(UP, a.yaw), S.setScalar(a.s));
    torso.setMatrixAt(n, BODY);
    head.setMatrixAt(n, BODY);
    const w = a.gait === 2 ? 11 : 6.5;
    const swing = a.gait ? Math.sin(t * w + p.id) * (a.gait === 2 ? 0.85 : 0.45) : p.talk ? Math.sin(t * 1.4 + p.id) * 0.12 : 0;
    const legs = sit ? (a.pose === 'ground' ? -Math.PI / 2 : -1.3) : 0;
    for (const [k, side, hip, len, x, y] of [
      [0, 1, legs, 1, 0.1, 0.86],
      [1, -1, legs, 1, -0.1, 0.86],
      [2, -1, 0, 0.72, 0.27, 1.44],
      [3, 1, 0, 0.72, -0.27, 1.44],
    ]) {
      LQ.setFromAxisAngle(AX, hip + swing * side * (k > 1 ? 0.8 : 1));
      M.compose(L.set(x, y, 0), LQ, S.set(k > 1 ? 0.7 : 1, len, k > 1 ? 0.7 : 1));
      limbs.setMatrixAt(n * 4 + k, M.premultiply(BODY));
    }
    if (!p.coloured || p.slot !== n) {
      p.slot = n;
      torso.setColorAt(n, C.set(SHIRTS[p.look % SHIRTS.length]));
      head.setColorAt(n, C.set(SKIN[p.look % SKIN.length]));
      const leg = LEGS[(p.look >> 2) % LEGS.length];
      limbs.setColorAt(n * 4, C.set(leg));
      limbs.setColorAt(n * 4 + 1, C.set(leg));
      limbs.setColorAt(n * 4 + 2, C.set(SHIRTS[p.look % SHIRTS.length]));
      limbs.setColorAt(n * 4 + 3, C.set(SHIRTS[p.look % SHIRTS.length]));
      p.coloured = true;
      return true;
    }
    return false;
  }
  function drawPeople(x, z, t) {
    let n = 0;
    let d = 0;
    let recolour = false;
    const keys = ptilesNear(x, z, T.folk).sort((a, b) => tileDistance(a, x, z) - tileDistance(b, x, z));
    for (const key of keys) {
      const b = plan.tiles.get(key);
      if (!b) continue;
      for (const p of b.people) {
        const a = personAt(p, t);
        if (Math.abs(a.x - x) > T.folk || Math.abs(a.z - z) > T.folk) continue;
        if (p.duck) {
          if (d < 64) ducks.setMatrixAt(d++, M.compose(V.set(a.x, 0.05, a.z), Q.setFromAxisAngle(UP, a.yaw), ONE));
          continue;
        }
        if (n >= cap) continue;
        if (drawPerson(p, a, n, t)) recolour = true;
        n++;
      }
    }
    torso.count = head.count = n;
    limbs.count = n * 4;
    ducks.count = d;
    for (const m of [torso, head, limbs, ducks]) m.instanceMatrix.needsUpdate = true;
    if (recolour) for (const m of [torso, head, limbs]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    stats.people = n;
  }

  function setNight(k) {
    glowMat.color.set(0xf2efe6).lerp(new THREE.Color(0xffd9a0).multiplyScalar(3), k);
    // (the fountains lit from under the water after dark)
    jetMat.emissive.set(0x8fd0ff).multiplyScalar(k * 0.9);
  }

  const here = new THREE.Vector3();
  const eye = { position: here };
  let kitAt = { x: Infinity, z: Infinity };
  let builtAt = { x: Infinity, z: Infinity };
  let pending = true;
  let first = true;
  // how far a tile's middle is from (x, z)
  const tileDistance = (key, x, z) => {
    const [i, j] = key.split(',').map(Number);
    return Math.hypot((i + 0.5) * PT - x, (j + 0.5) * PT - z);
  };
  return {
    group,
    ready,
    stats,
    plan,
    setNight,
    // a dimension's city (./dimensions.js): the living things go in the burnt and the drowned, the water with them
    setDimension(d) {
      const home = !d || (d.ruins === 0 && d.water < 0);
      living.visible = home;
      waterMat.visible = jetMat.visible = home;
      crowd = (!d || d.crowd !== 'none') && home;
      torso.visible = head.visible = limbs.visible = ducks.visible = crowd;
    },
    // each frame, with the camera in the world's frame (put into the city's here: the mirror city's is turned)
    update(t, camera, dt = 0) {
      if (gone || !group.visible) return;
      here.copy(camera.position);
      group.parent?.worldToLocal(here);
      const { x, z } = here;
      // the built things within reach, the nearest first: built once a tile, a few milliseconds'
      // worth a frame (all those near at once on the first), so flying in never stalls a frame long
      if (Math.hypot(x - builtAt.x, z - builtAt.z) > 20 || pending) {
        const want = ptilesNear(x, z, T.built)
          .filter((k) => plan.tiles.has(k))
          .map((k) => [k, tileDistance(k, x, z)])
          .sort((a, b) => a[1] - b[1]);
        const keep = new Set(want.map(([k]) => k));
        for (const k of builtNow)
          if (!keep.has(k)) {
            built.get(k).visible = false;
            builtNow.delete(k);
          }
        const start = performance.now();
        pending = false;
        for (const [k, d] of want) {
          if (builtNow.has(k)) continue;
          if (!built.has(k)) {
            if (performance.now() - start > 6 && !(first && d < 300)) {
              pending = true;
              continue;
            }
            const tile = buildTile(k);
            built.set(k, tile);
            group.add(tile);
          }
          built.get(k).visible = true;
          builtNow.add(k);
        }
        first = false;
        builtAt = { x, z };
      }
      // the kit within its reach; the cheap trees for the rest
      if (Object.keys(pools).length && Math.hypot(x - kitAt.x, z - kitAt.z) > 20) {
        kitAt = { x, z };
        const want = new Set(ptilesNear(x, z, T.reach).filter((k) => plan.tiles.has(k)));
        let changed = false;
        for (const k of kitTiles) if (!want.has(k)) {
          setKit(k, false);
          kitTiles.delete(k);
          changed = true;
        }
        for (const k of want) if (!kitTiles.has(k)) {
          setKit(k, true);
          kitTiles.add(k);
          changed = true;
        }
        if (changed) writeFar();
        stats.kit = kitTiles.size;
      }
      for (const list of Object.values(pools)) for (const { pool } of list) pool.update(eye, dt);
      if (torso.visible) drawPeople(x, z, t);
      jetTex.offset.y = (t * 1.4) % 1;
      flagT.value = t;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const tile of built.values()) tile.traverse((o) => o.isMesh && o.geometry.dispose());
      for (const list of Object.values(pools)) for (const { pool } of list) pool.dispose();
      kit.dispose();
      for (const m of [torso, head, limbs, ducks, farTrunks, farCrowns]) {
        m.geometry.dispose();
        m.material.dispose?.();
        m.dispose();
      }
      if (flags) {
        flags.geometry.dispose();
        flags.material.map?.dispose();
        flags.material.dispose();
      }
      for (const m of [builtMat, waterMat, jetMat, glowMat, ...Object.values(paving)]) {
        m?.map?.dispose();
        m?.dispose();
      }
      for (const s of shapes.values()) for (const list of Object.values(s)) for (const g of list) g.dispose();
    },
  };
}
