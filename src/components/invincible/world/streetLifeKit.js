// The streets lived in (./streetLife.js's plan), drawn: the cars parked at
// the kerbs (./life.js's own four, standing still), the pavements' benches,
// bins, hydrants, post boxes, newspaper boxes and bus shelters, and the
// ground floors: each shop a window on its wall that is lit at night, a
// striped awning over it and a fascia above, the cafés' tables under their
// umbrellas. Everything is a few boxes with its colours in its vertices,
// one instanced draw a kind, the nearest to the camera written into it
// every so often: a tier says how far and how many.
//
//   createStreetLife(world, { tier }) → { group, stats, update(camera, dt), setNight(k), hide(id), show(id), dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carGeometry } from './life';
import { lifeIn } from './streetLife';
import { tilesNear } from './streetPlan';

// how far each tier draws, and how many of each kind at most: [reach as a share of the tier's, instances]
const TIERS = {
  low: { reach: 150, parked: 56, small: 28, shelters: 6, shops: 80, cafes: 12, shadows: false },
  mid: { reach: 280, parked: 220, small: 90, shelters: 16, shops: 300, cafes: 48, shadows: false },
  high: { reach: 420, parked: 460, small: 200, shelters: 36, shops: 640, cafes: 110, shadows: true },
  ultra: { reach: 600, parked: 900, small: 420, shelters: 72, shops: 1300, cafes: 240, shadows: true },
};
const AGAIN = 0.4; // seconds between fillings (or 12 m of travel)
const MOVE = 12;

const PAINT = [0xf2f2f0, 0xb8bcc2, 0x1b1d22, 0xa8261f, 0x23448a, 0x2d4a39, 0xc9b99a, 0x6b6e74, 0x7d1f2b, 0x3f6f8f];
const TAXI = 0xf2c018;
const CANVAS = [0xb3261e, 0x1f5c3a, 0x1d3f7a, 0xd9a520, 0x6b2440, 0x2b7a78, 0xd96c2c, 0x3a3a3f];
const FASCIA = [0x23262b, 0xf1ead8, 0x7a1e1a, 0x1c3a2a, 0x1a2c52, 0xcfa64a, 0x4a3524];
const PAPER = [0xc3281c, 0x2456a6, 0xe0b020, 0x2d7a46, 0xf0f0ec];
const GLASS = [0x26343f, 0x2c3d4a, 0x22303a, 0x31424d];
const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];

// a part with its own vertex colour, ready to merge (white is the instance's own colour)
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0] } = {}) {
  const g = (geo.index ? geo.toNonIndexed() : geo).clone();
  g.rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const WHITE = 0xffffff;
const IRON = 0x1c1e22;

// each stands on the ground at its origin, its front toward +z
const SHAPES = {
  benches: () =>
    mergeGeometries([
      part(box(1.7, 0.07, 0.46), 0x8a5a34, { p: [0, 0.46, 0.05] }),
      part(box(1.7, 0.42, 0.06), 0x8a5a34, { p: [0, 0.78, -0.2], r: [-0.14, 0, 0] }),
      part(box(0.07, 0.46, 0.44), IRON, { p: [-0.72, 0.23, 0.04] }),
      part(box(0.07, 0.46, 0.44), IRON, { p: [0.72, 0.23, 0.04] }),
    ]),
  bins: () => mergeGeometries([part(new THREE.CylinderGeometry(0.3, 0.25, 0.92, 7), 0x24452f, { p: [0, 0.46, 0] }), part(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 7), IRON, { p: [0, 0.95, 0] })]),
  hydrants: () =>
    mergeGeometries([
      part(new THREE.CylinderGeometry(0.11, 0.14, 0.55, 6), 0xc3281c, { p: [0, 0.28, 0] }),
      part(new THREE.ConeGeometry(0.13, 0.16, 6), 0xc3281c, { p: [0, 0.63, 0] }),
      part(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 5), 0xd8d2c4, { p: [0, 0.4, 0], r: [0, 0, Math.PI / 2] }),
    ]),
  posts: () =>
    mergeGeometries([
      part(box(0.52, 0.95, 0.5), 0x234a9a, { p: [0, 0.62, 0] }),
      part(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 8, 1, false, 0, Math.PI), 0x234a9a, { p: [0, 1.09, 0], r: [Math.PI / 2, 0, Math.PI / 2] }),
      part(box(0.34, 0.05, 0.02), 0x10254f, { p: [0, 0.98, 0.26] }),
      part(box(0.4, 0.15, 0.4), IRON, { p: [0, 0.075, 0] }),
    ]),
  papers: () => mergeGeometries([part(box(0.46, 0.72, 0.4), WHITE, { p: [0, 0.82, 0] }), part(box(0.34, 0.36, 0.02), 0x1a1f24, { p: [0, 0.92, 0.21] }), part(box(0.1, 0.46, 0.1), IRON, { p: [0, 0.23, 0] })]),
  // a bus shelter: a roof on two posts, a back and one end of glass, a bench, an advert on the other end
  shelters: () =>
    mergeGeometries([
      part(box(3.8, 0.1, 1.5), 0x2a2e33, { p: [0, 2.45, 0.15] }),
      part(box(0.09, 2.4, 0.09), IRON, { p: [-1.8, 1.2, 0.8] }),
      part(box(0.09, 2.4, 0.09), IRON, { p: [1.8, 1.2, 0.8] }),
      part(box(3.7, 1.7, 0.05), 0x9db4c2, { p: [0, 1.45, -0.52] }),
      part(box(0.05, 1.7, 1.2), 0x9db4c2, { p: [-1.82, 1.45, 0.1] }),
      part(box(0.12, 1.9, 1.15), WHITE, { p: [1.8, 1.35, 0.1] }),
      part(box(2.2, 0.07, 0.4), 0x8a5a34, { p: [-0.5, 0.5, -0.25] }),
      part(box(0.07, 0.5, 0.36), IRON, { p: [-1.4, 0.25, -0.25] }),
      part(box(0.07, 0.5, 0.36), IRON, { p: [0.4, 0.25, -0.25] }),
    ]),
  // a shop's window, a metre wide (scaled to its bay), just proud of the wall
  glass: () => mergeGeometries([part(box(0.94, 2.45, 0.1), WHITE, { p: [0, 1.72, 0.05] })]),
  // its fascia over the window, the sill under it and a pier at each end
  fascia: () =>
    mergeGeometries([
      part(box(1, 0.78, 0.2), WHITE, { p: [0, 3.95, 0.1] }),
      part(box(1, 0.48, 0.16), 0x55585c, { p: [0, 0.24, 0.08] }),
      part(box(0.035, 3.1, 0.18), 0x55585c, { p: [-0.4825, 2.0, 0.09] }),
      part(box(0.035, 3.1, 0.18), 0x55585c, { p: [0.4825, 2.0, 0.09] }),
      part(box(0.16, 2.2, 0.06), 0x33363a, { p: [0.3, 1.6, 0.13] }), // (the door's frame)
    ]),
  awnings: awning,
  // a café's table under an umbrella, a chair either side
  cafes: () =>
    mergeGeometries([
      part(new THREE.ConeGeometry(1.25, 0.5, 8), WHITE, { p: [0, 2.35, 0] }),
      part(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 4), 0xd8d2c4, { p: [0, 1.15, 0] }),
      part(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 8), 0xe8e4da, { p: [0, 0.74, 0] }),
      ...[-0.72, 0.72].flatMap((x) => [part(box(0.4, 0.05, 0.4), 0x2a2e33, { p: [x, 0.45, 0] }), part(box(0.05, 0.45, 0.4), 0x2a2e33, { p: [x + Math.sign(x) * 0.18, 0.7, 0] }), part(box(0.34, 0.45, 0.34), 0x2a2e33, { p: [x, 0.22, 0] })]),
    ]),
};

// An awning a metre wide: six stripes down its slope (its canvas and a
// darker band of it), a valance along its front edge and a gusset at each
// end, out 1.5 m from the wall over the window.
function awning() {
  const pos = [];
  const col = [];
  const N = 6;
  const TOP = [3.5, 0.12]; // [y, z] at the wall
  const LIP = [2.95, 1.5]; // at its front edge
  const HEM = 2.72; // the valance's foot
  const quad = (a, b, c, d, shade) => {
    for (const v of [a, b, c, a, c, d]) {
      pos.push(...v);
      col.push(shade, shade, shade);
    }
  };
  for (let i = 0; i < N; i++) {
    const x0 = -0.5 + i / N;
    const x1 = x0 + 1 / N;
    const shade = i % 2 ? 0.5 : 1;
    quad([x0, TOP[0], TOP[1]], [x0, LIP[0], LIP[1]], [x1, LIP[0], LIP[1]], [x1, TOP[0], TOP[1]], shade);
    quad([x0, LIP[0], LIP[1]], [x0, HEM, LIP[1]], [x1, HEM, LIP[1]], [x1, LIP[0], LIP[1]], shade);
  }
  for (const x of [-0.5, 0.5])
    for (const v of [
      [x, TOP[0], TOP[1]],
      [x, LIP[0], LIP[1]],
      [x, LIP[0], TOP[1]],
    ]) {
      pos.push(...v);
      col.push(0.5, 0.5, 0.5);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createStreetLife(world, { tier = 'mid', fleet = null } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'street-life';
  const stats = { parked: 0, shops: 0, things: 0 };
  const cache = new Map(); // a tile's plan, worked out once
  const off = new Set(); // the buildings whose shops are not drawn (hurt: ./city.js's setDamage)
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, metalness: 0.35 });
  const matte = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 });
  const canvas = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  // (the windows: dark glass by day, a lit shop at night)
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.18, metalness: 0.5, emissive: 0x000000 });
  const LIT = new THREE.Color(0xffd9a0);

  const mesh = (name, geometry, material, cap, shadow = T.shadows) => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, cap));
    m.name = name;
    m.count = 0;
    m.frustumCulled = false; // (its instances come and go round the camera: never culled whole)
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  };
  const cars = [0, 1, 2, 3].map((k) => mesh(`parked:${k}`, carGeometry(k), paint, Math.ceil(T.parked * [0.55, 0.34, 0.14, 0.14][k]), tier !== 'low'));
  const small = Object.fromEntries(['benches', 'bins', 'hydrants', 'posts', 'papers'].map((k) => [k, mesh(k, SHAPES[k](), matte, T.small)]));
  const shelters = mesh('shelters', SHAPES.shelters(), matte, T.shelters);
  const windows = mesh('shop-windows', SHAPES.glass(), glass, T.shops, false);
  const fascias = mesh('shop-fascias', SHAPES.fascia(), matte, T.shops, false);
  const awnings = mesh('shop-awnings', SHAPES.awnings(), canvas, T.shops);
  const cafes = mesh('cafes', SHAPES.cafes(), matte, T.cafes);

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3();
  const C = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  // the nearest of a kind to the camera, written into its draw
  function write(m, items, colourOf, { scale = 1, wide = false, y = 0 } = {}) {
    const n = Math.min(items.length, m.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const it = items[i];
      m.setMatrixAt(i, M.compose(P.set(it.x, y, it.z), Q.setFromAxisAngle(UP, it.yaw), S.set(wide ? it.w : scale, scale, scale)));
      m.setColorAt(i, C.set(colourOf(it)));
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    return n;
  }
  const WHITE_OF = () => WHITE;
  // the parked cars the fleet may draw as models (./cars.js): each one's box, its place in its draw, and whether the box is drawn
  let slots = [];
  const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  function models() {
    if (!fleet) return;
    for (const s of slots) {
      // (a cab at a kerb is now and then a cruiser: the fleet's kind 4)
      const taken = fleet.take(s.it.kind === 2 && s.it.tone < 0.4 ? 4 : s.it.kind, s.id, s.it.x, 0.02, s.it.z, s.it.yaw, s.it.tone);
      if (taken !== s.box) continue;
      s.box = !taken;
      s.mesh.setMatrixAt(s.index, taken ? NONE : M.compose(P.set(s.it.x, 0, s.it.z), Q.setFromAxisAngle(UP, s.it.yaw), S.set(1, 1, 1)));
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  function fill(cx, cz) {
    const lists = { parked: [], benches: [], bins: [], hydrants: [], posts: [], papers: [], shelters: [], shops: [], cafes: [] };
    for (const key of tilesNear(cx, cz, T.reach)) {
      if (!cache.has(key)) cache.set(key, lifeIn(world, key));
      const f = cache.get(key);
      for (const kind in lists) {
        // (the small things only read from near by: half the reach)
        const r = kind === 'parked' || kind === 'shops' ? T.reach : kind === 'shelters' || kind === 'cafes' ? T.reach * 0.7 : T.reach * 0.5;
        for (const it of f[kind]) {
          const d = (it.x - cx) ** 2 + (it.z - cz) ** 2;
          if (d > r * r || (it.id != null && off.has(it.id))) continue;
          it.d = d;
          lists[kind].push(it);
        }
      }
    }
    for (const list of Object.values(lists)) list.sort((a, b) => a.d - b.d);
    stats.parked = 0;
    slots = [];
    const near = fleet ? (fleet.far + MOVE) ** 2 : 0;
    cars.forEach((m, k) => {
      const list = lists.parked.filter((c) => c.kind === k);
      const n = write(m, list, (c) => (k === 2 ? TAXI : pick(PAINT, c.tone)));
      stats.parked += n;
      for (let i = 0; i < n && list[i].d < near; i++) slots.push({ it: list[i], mesh: m, index: i, box: true, id: Math.round(list[i].x * 7 + list[i].z * 13) >>> 0 });
    });
    stats.things = 0;
    for (const [kind, m] of Object.entries(small)) stats.things += write(m, lists[kind], kind === 'papers' ? (p) => pick(PAPER, p.tone) : WHITE_OF);
    stats.things += write(shelters, lists.shelters, (s) => pick(CANVAS, s.tone));
    stats.things += write(cafes, lists.cafes, (c) => pick(CANVAS, c.tone));
    stats.shops = write(windows, lists.shops, (s) => pick(GLASS, s.sign), { wide: true });
    write(fascias, lists.shops, (s) => pick(FASCIA, s.sign), { wide: true });
    write(awnings, lists.shops, (s) => pick(CANVAS, s.tone), { wide: true });
  }

  const last = { x: Infinity, z: Infinity, wait: 0 };
  let gone = false;
  return {
    group,
    stats,
    // each frame, with the camera in the city's own frame (./city.js: the mirror city's is turned)
    update(camera, dt = 0) {
      if (gone) return;
      const { x, z } = camera.position;
      last.wait -= dt;
      if (last.wait <= 0 || Math.hypot(x - last.x, z - last.z) >= MOVE) {
        last.wait = AGAIN;
        last.x = x;
        last.z = z;
        fill(x, z);
      }
      models();
    },
    // 0 by day, 1 at night: the shops' windows lit
    setNight(k) {
      glass.emissive.copy(LIT).multiplyScalar(k * 0.85);
    },
    // a building's shops gone (it is hurt) or back
    hide(id) {
      if (off.has(id)) return;
      off.add(id);
      last.wait = 0;
    },
    show(id) {
      if (off.delete(id)) last.wait = 0;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const m of group.children.slice()) {
        m.geometry.dispose();
        m.dispose();
      }
      for (const m of [paint, matte, canvas, glass]) m.dispose();
      cache.clear();
    },
  };
}
