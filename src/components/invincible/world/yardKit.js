// The suburb's yards, drawn from ./yards.js. Near the camera: the map's
// yard trees as Quaternius's Stylized Nature MegaKit's common trees, its
// bushes, its long bush for the hedges and its flowers in the beds, CC0 out of public/kit/
// through the kit's loader and pools (lib/three/kit), bending in the wind;
// and, built here from a few instanced shapes as ./life.js builds its cars,
// the cars on the drives and at the kerb (life's own), the beds' soil, the
// paths, post boxes, bins, hoops, swings, washing lines with the washing
// moving on them, a lamp by every front door (lit at night, a pool of its
// light on the step) and a few people out in their yards. Far off, the
// yard trees are what they always were (./city.js's trunk and crown, a
// mesh a square kilometre so three culls them), each taken out while its
// kit tree stands near. Everything near is streamed by the plan's tiles
// and cut at the tier's reach, so on the low tier only what is close is
// drawn. In the burnt and the drowned city the yards' life is gone: only
// the far trees stand.
//
//   createYardKit(world, { tier, small }) → { group, ready, update(camera, dt),
//     setNight(k), setDimension({ ruins, water }), stats, dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPool, loadKit } from '../../../lib/three/kit';
import { carGeometry } from './life';
import { WATER_Y } from './map';
import { planYards, yardTilesNear } from './yards';

// by tier: how far the yards' things are drawn, the kit's bands [full, LOD1] within it, how far the
// flowers go (a share of the reach), which kit trees, bushes and flowers, and how many of each built thing
// (the MegaKit's common trees are the summer-green ones: its birches and the Nature Pack's maples and birches are autumn's)
const TREES = ['CommonTree_5', 'CommonTree_1', 'CommonTree_3', 'CommonTree_2', 'CommonTree_4'];
// (the kit's Bush_Common is a red-leaved one: not here)
const BUSHES = ['Bush_Large', 'Bush_Common_Flowers', 'Bush_Large_Flowers'];
const FLOWERS = ['Flower_3_Group', 'Flower_7_Group', 'Flower_2_Group', 'Flower_4_Group'];
// (`reach` the kit trees', `near` everything else's, `hedge` the hedges' and `flowers` a share of `near`
// for the flowers: the low tier keeps the little things close)
const TIERS = {
  low: { reach: 75, near: 40, hedge: 30, bands: [8, 75], flowers: 0.6, trees: 2, bushes: 1, kinds: 1, cap: 40, glow: true },
  mid: { reach: 130, near: 90, hedge: 55, bands: [18, 130], flowers: 0.45, trees: 4, bushes: 2, kinds: 2, cap: 120, glow: true },
  high: { reach: 210, near: 150, hedge: 90, bands: [40, 210], flowers: 0.5, trees: 5, bushes: 3, kinds: 3, cap: 260, glow: true },
  ultra: { reach: 300, near: 220, hedge: 140, bands: [70, 300], flowers: 0.6, trees: 5, bushes: 3, kinds: 4, cap: 460, glow: true },
};
const NAMES = { medium: 'mid' };
const RESORT = 0.5; // seconds between re-sorts (or MOVE metres of travel)
const MOVE = 12;
const STAY = 1.08; // a near tree stays near to this share past the reach (no flicker on the edge)
// (the kit's long bush is a column 1.7 m across and 2 m tall: at 0.7 of it, a piece every 0.9 m runs into one hedge)
const HEDGE = { scale: 0.7, model: 'Bush_Long_1', step: 0.9 }; // (the kit's long bush, cut to a hedge's height, a piece every step)
const FLOWER_H = 1.6; // the beds' flowers a share of this tall (the kit's are a metre and a half to two and a half)
const TREE_TOP = 2.75; // a yard tree's top over its size (./city.js: its crown, at 1.75, of its size again)

// ── the built things ──
// a part with its own vertex colour, ready to merge (./life.js's way)
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const g = (geo.index ? geo.toNonIndexed() : geo).clone();
  g.scale(...s).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, n = 6) => new THREE.CylinderGeometry(r0, r1, h, n);
const merge = (parts) => mergeGeometries(parts, false);

// a post box on its post, the door to the street (+z); the instance's colour the box's
const postbox = () =>
  merge([
    part(box(0.1, 1.05, 0.1), 0xd8d4cc, { p: [0, 0.52, 0] }),
    part(box(0.26, 0.24, 0.48), 0xffffff, { p: [0, 1.16, 0] }),
    part(cyl(0.13, 0.13, 0.48, 8), 0xffffff, { p: [0, 1.28, 0], r: [Math.PI / 2, 0, 0] }),
    part(box(0.04, 0.18, 0.05), 0xc8302a, { p: [0.15, 1.3, -0.12] }),
  ]);
// a wheelie bin: its body a little narrower at the foot, the lid, two wheels
const bin = () =>
  merge([
    part(new THREE.CylinderGeometry(0.42, 0.36, 0.98, 4, 1).rotateY(Math.PI / 4), 0xffffff, { p: [0, 0.55, 0], s: [1, 1, 1.22] }),
    part(box(0.64, 0.06, 0.78), 0xffffff, { p: [0, 1.06, 0.02] }),
    part(box(0.6, 0.06, 0.06), 0x2a2a2a, { p: [0, 1.0, -0.38] }),
    part(cyl(0.1, 0.1, 0.06, 8), 0x1a1a1a, { p: [0.28, 0.1, -0.36], r: [0, 0, Math.PI / 2] }),
    part(cyl(0.1, 0.1, 0.06, 8), 0x1a1a1a, { p: [-0.28, 0.1, -0.36], r: [0, 0, Math.PI / 2] }),
  ]);
// a hoop: the pole, its arm out along +x to the board facing +z, the rim and a net (the plan's arm is this long)
const ARM = 2.3;
const hoop = () =>
  merge([
    part(cyl(0.06, 0.07, 3.05, 8), 0x3a3d42, { p: [0, 1.52, 0] }),
    part(box(ARM, 0.08, 0.08), 0x3a3d42, { p: [ARM / 2, 3.0, 0] }),
    part(box(1.2, 0.8, 0.05), 0xf2f2ee, { p: [ARM, 3.15, 0.05] }),
    part(box(0.5, 0.36, 0.06), 0xc8302a, { p: [ARM, 3.02, 0.06] }),
    part(new THREE.TorusGeometry(0.23, 0.02, 4, 12).rotateX(Math.PI / 2), 0xe0601c, { p: [ARM, 2.86, 0.33] }),
    part(new THREE.CylinderGeometry(0.22, 0.13, 0.4, 8, 1, true), 0xe8e8e8, { p: [ARM, 2.66, 0.33] }),
  ]);
// a swing set: an A at each end, the beam, two seats on their ropes (the frame the instance's colour)
const swing = () => {
  const parts = [];
  for (const x of [-1.5, 1.5])
    for (const z of [-0.75, 0.75]) {
      const leg = new THREE.Vector3(0, 2.1, -z).normalize();
      parts.push(part(cyl(0.05, 0.05, 2.25, 6), 0xffffff, { p: [x, 1.05, z / 2], r: [Math.atan2(leg.z, leg.y), 0, 0] }));
    }
  parts.push(part(cyl(0.06, 0.06, 3.2, 6), 0xffffff, { p: [0, 2.1, 0], r: [0, 0, Math.PI / 2] }));
  for (const x of [-0.6, 0.6]) {
    parts.push(part(box(0.5, 0.05, 0.22), 0x2a2a2a, { p: [x, 0.5, 0] }));
    for (const dx of [-0.22, 0.22]) parts.push(part(box(0.02, 1.6, 0.02), 0x9a9a9a, { p: [x + dx, 1.3, 0] }));
  }
  return merge(parts);
};
// a washing line: a T at each end and the line between, along x
const line = () =>
  merge([
    ...[-2.5, 2.5].flatMap((x) => [part(cyl(0.04, 0.04, 1.95, 6), 0xb8b4aa, { p: [x, 0.97, 0] }), part(box(0.05, 0.05, 0.7), 0xb8b4aa, { p: [x, 1.92, 0] })]),
    part(box(5, 0.012, 0.012), 0xe8e8e8, { p: [0, 1.9, 0.25] }),
    part(box(5, 0.012, 0.012), 0xe8e8e8, { p: [0, 1.9, -0.25] }),
  ]);
// a path of square slabs, out along +z from its middle (stretched to its length)
const path = () => {
  const parts = [];
  for (let k = 0; k < 6; k++) parts.push(part(box(1, 0.04, 0.8 / 6), 0xffffff, { p: [0, 0.02, -0.5 + (k + 0.5) / 6] }));
  return merge(parts);
};

const CAR_PAINT = [0xf2f2f0, 0xb8bcc2, 0x1b1d22, 0xa8261f, 0x23448a, 0x2d4a39, 0xc9b99a, 0x6b6e74, 0x7a2430, 0x3b5e7a];
const BOXES = [0x1d1f24, 0x1d1f24, 0x2d4a39, 0xe8e6e0, 0x23448a, 0x6b4a33];
const BINS = [0x2f5d36, 0x3a3d42, 0x23448a, 0x2f5d36, 0x5a5d62];
const FRAMES = [0xc8302a, 0x2a6fb5, 0x2f8a5f, 0xe2b13c];
const CLOTHES = [0xf2f2ee, 0x3a6fb5, 0xc94b3a, 0xe2b13c, 0x8ec1e0, 0xf0b8c8, 0x2c2f36, 0x7fb069];
const SHIRTS = [0xc94b3a, 0x3a6fb5, 0x2f8a5f, 0xe2b13c, 0x7a4fa0, 0xe8e6e0, 0xd67b3a, 0x4fa3b8];
const LEGS = [0x2c3a55, 0x3b3b3e, 0x6b5a45, 0x1d1f24, 0x8a7c66];
const SKIN = [0xf2cfb4, 0xe0ac8a, 0xc68863, 0x9b6747, 0x6e4632];
const GREENS = [0x3d6a2a, 0x4f7a2f, 0x35602c, 0x5b7d34, 0x46702b];
const SOIL = 0x4a3526;
const LAMP = 0xffd59a;

export function createYardKit(world, { tier = 'mid', small = false } = {}) {
  const T = TIERS[NAMES[tier] ?? tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'yards';
  const near = new THREE.Group(); // (everything but the far trees: gone in the burnt and drowned city)
  near.name = 'yards-near';
  group.add(near);
  const plan = planYards(world);
  const stats = { tiles: 0, trees: 0, things: 0 };
  const wind = { time: { value: 0 } };
  const kits = { naturemega: loadKit('naturemega', { wind, puffs: false }) };
  const pools = {}; // name → pool
  const live = new Set(); // the plan's tiles whose kit things are set
  let gone = false;
  let detail = true; // (false in the burnt and drowned city)
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const AX = new THREE.Vector3(1, 0, 0);
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const own = []; // geometries and materials made here, to free

  // ── the far trees: the city's trunk and crown, a mesh a square kilometre ──
  const trees = plan.trees.filter((t) => !small || t.pick * 7.31 - Math.floor(t.pick * 7.31) < 0.6);
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
  // (three-sided: under a crown seen from past the kit trees' reach, a trunk is a stroke; a quarter fewer triangles over thousands)
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 3, 1, true).translate(0, 0.5, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1, 0);
  own.push(bark, leaf, trunkGeo, crownGeo);
  const greens = GREENS.map((c) => new THREE.Color(c));
  const far = new Map(); // km square → { trunk, crown, list }
  trees.forEach((t, i) => {
    const key = `${Math.floor(t.x / 1000)},${Math.floor(t.z / 1000)}`;
    if (!far.has(key)) far.set(key, { list: [] });
    t.slot = far.get(key).list.length;
    t.far = far.get(key);
    t.i = i;
    t.near = false;
    far.get(key).list.push(t);
  });
  const trunkAt = (t, m) => m.makeScale(1, t.s * 0.9, 1).setPosition(t.x, 0, t.z);
  const crownAt = (t, m) => m.compose(P.set(t.x, t.s * 1.75, t.z), Q.setFromAxisAngle(UP, t.i), S.set(t.s, t.s * (0.95 + (t.i % 5) * 0.06), t.s));
  for (const f of far.values()) {
    for (const [name, geo, mat, at] of [
      ['trunk', trunkGeo, bark, trunkAt],
      ['crown', crownGeo, leaf, crownAt],
    ]) {
      const mesh = new THREE.InstancedMesh(geo, mat, f.list.length);
      f.list.forEach((t, i) => {
        mesh.setMatrixAt(i, at(t, M));
        if (name === 'crown') mesh.setColorAt(i, greens[t.i % greens.length]);
      });
      mesh.castShadow = !small;
      mesh.receiveShadow = true;
      mesh.name = `yard-trees:${name}`;
      mesh.computeBoundingSphere();
      group.add(mesh);
      f[name] = mesh;
    }
  }
  // a tree near (its kit tree drawn, its far one out) or not
  function farTree(t, on) {
    const f = t.far;
    f.trunk.setMatrixAt(t.slot, on ? trunkAt(t, M) : ZERO);
    f.crown.setMatrixAt(t.slot, on ? crownAt(t, M) : ZERO);
    for (const m of [f.trunk, f.crown]) {
      m.instanceMatrix.addUpdateRange(t.slot * 16, 16);
      m.instanceMatrix.needsUpdate = true;
    }
  }
  const treesByTile = new Map();
  for (const t of trees) (treesByTile.get(t.tile) ?? treesByTile.set(t.tile, []).get(t.tile)).push(t);

  // ── the built things: one instanced draw each ──
  const lit = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7 });
  const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, metalness: 0.35 });
  const twoSided = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  const soilMat = new THREE.MeshStandardMaterial({ color: SOIL, roughness: 1 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lampMat = new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  const clothesMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  own.push(lit, carMat, twoSided, soilMat, slabMat, lampMat, clothMat, skinMat, clothesMat);
  const draws = {};
  const draw = (name, geo, mat, cap, { shadow = tier !== 'low' } = {}) => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.count = 0;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.name = `yards:${name}`;
    near.add(mesh);
    own.push(geo);
    draws[name] = mesh;
    return mesh;
  };
  const C = T.cap;
  for (const k of [0, 1, 3]) draw(`car${k}`, carGeometry(k), carMat, C);
  draw('beds', box(1, 0.16, 1).translate(0, 0.08, 0), soilMat, C, { shadow: false });
  draw('paths', path(), slabMat, C, { shadow: false });
  draw('postboxes', postbox(), lit, C);
  draw('bins', bin(), lit, C);
  draw('hoops', hoop(), twoSided, Math.ceil(C / 4));
  draw('swings', swing(), lit, Math.ceil(C / 4));
  draw('lines', line(), lit, Math.ceil(C / 4), { shadow: false });
  draw('clothes', new THREE.PlaneGeometry(0.5, 0.62).translate(0, -0.31, 0), clothMat, Math.ceil(C / 4) * 5, { shadow: false });
  draw('porch', box(0.2, 0.32, 0.16), lampMat, C, { shadow: false });
  const glowTex = (() => {
    if (!T.glow || typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  // (at night, the porch lamp's light on the step and the lawn: a soft disc, added to what's under it)
  const glowMat = glowTex ? new THREE.MeshBasicMaterial({ map: glowTex, color: LAMP, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) : null;
  if (glowMat) {
    own.push(glowMat, glowTex);
    draw('glow', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat, C, { shadow: false }).visible = false;
  }
  // the people: a torso and head tilting at the hip, two legs, two arms from the shoulders
  const HIP = 0.86;
  const PEOPLE = Math.max(8, Math.ceil(C / 4));
  draw('torso', box(0.42, 0.62, 0.24).translate(0, 1.16 - HIP, 0), clothesMat, PEOPLE);
  draw('head', new THREE.IcosahedronGeometry(0.12, 1).translate(0, 1.62 - HIP, 0), skinMat, PEOPLE);
  draw('legs', box(0.14, 0.85, 0.16).translate(0, -0.425, 0), clothesMat, PEOPLE * 2);
  draw('arms', box(0.1, 0.58, 0.11).translate(0, -0.29, 0), clothesMat, PEOPLE * 2);

  // ── the kit's pools ──
  const kinds = { trees: TREES.slice(0, T.trees), bushes: BUSHES.slice(0, T.bushes), flowers: FLOWERS.slice(0, T.kinds) };
  async function build() {
    await Promise.all(Object.values(kits).map((k) => k.manifest));
    if (gone) return;
    const pool = (pack, name, reach, opts = {}) => {
      const p = createPool(kits[pack], name, { bands: T.bands, reach, cap: 64, shadows: tier !== 'low', ...opts });
      pools[name] = p;
      near.add(p.group);
      return p;
    };
    // (the trees are set as one key, the near ones, and never cut by the pool: what's near is decided here, the far tree out as its kit one is in)
    for (const name of kinds.trees) pool('naturemega', name, T.reach * 3, { dissolve: 0 });
    for (const name of kinds.bushes) pool('naturemega', name, T.near);
    // (a flower is whole only right by the camera: the kit's are a thousand triangles a clump)
    for (const name of kinds.flowers) pool('naturemega', name, T.near * T.flowers, { shadows: false, bands: [Math.min(8, T.bands[0]), T.bands[1]] });
    pool('naturemega', HEDGE.model, T.hedge);
    last.wait = 0;
    last.x = Infinity;
  }
  const ready = build().catch((e) => console.warn(`yard kit: ${e?.message ?? e}`));

  // a tile's kit things into the pools (the trees are set apart, below)
  const pick = (list, v) => list[Math.min(list.length - 1, Math.floor(v * list.length))];
  function setTile(key) {
    const t = plan.tiles.get(key);
    const by = {};
    const add = (name, it) => (by[name] ??= []).push(it);
    if (t) {
      for (const b of t.bushes) {
        const name = pick(kinds.bushes, b.pick);
        const h = kits.naturemega.info(name)?.height ?? 1.35;
        // (the big one cut to a garden's size)
        add(name, { x: b.x, y: 0, z: b.z, yaw: b.yaw, scale: (b.s * Math.min(1.5, h)) / h });
      }
      for (const f of t.flowers) {
        const name = pick(kinds.flowers, f.pick);
        const h = kits.naturemega.info(name)?.height ?? 2;
        add(name, { x: f.x, y: 0.12, z: f.z, yaw: f.yaw, scale: (f.s * FLOWER_H) / h });
      }
      for (const g of t.hedges) {
        const n = Math.max(1, Math.round(g.len / HEDGE.step));
        const step = g.len / n;
        for (let k = 0; k < n; k++) add(HEDGE.model, { x: g.x - g.len / 2 + step * (k + 0.5), y: 0, z: g.z, yaw: g.yaw + k * 2.1, scale: HEDGE.scale });
      }
    }
    for (const name of [...kinds.bushes, ...kinds.flowers, HEDGE.model]) pools[name]?.set(key, by[name] ?? []);
  }
  function stream(cx, cz) {
    const want = new Set(yardTilesNear(cx, cz, T.reach).filter((k) => plan.tiles.has(k) || treesByTile.has(k)));
    for (const key of live) {
      if (want.has(key)) continue;
      for (const p of Object.values(pools)) p.free(key);
      live.delete(key);
    }
    if (!pools[HEDGE.model]) return want;
    for (const key of want) {
      if (live.has(key)) continue;
      setTile(key);
      live.add(key);
    }
    stats.tiles = live.size;
    return want;
  }

  // the near trees as kit trees, the far ones out; and every built thing within reach written
  let nearTrees = new Set();
  function sortTrees(cx, cz, tiles) {
    const next = new Set();
    if (detail && pools[kinds.trees[0]]) {
      for (const key of tiles)
        for (const t of treesByTile.get(key) ?? []) {
          const d = Math.hypot(t.x - cx, t.z - cz);
          if (d < T.reach || (t.near && d < T.reach * STAY)) next.add(t);
        }
    }
    let changed = next.size !== nearTrees.size;
    for (const t of nearTrees)
      if (!next.has(t)) {
        t.near = false;
        farTree(t, true);
        changed = true;
      }
    for (const t of next)
      if (!t.near) {
        t.near = true;
        farTree(t, false);
        changed = true;
      }
    nearTrees = next;
    stats.trees = next.size;
    if (!changed) return;
    const by = {};
    for (const t of next) {
      const name = pick(kinds.trees, t.pick);
      const h = kits.naturemega.info(name)?.height ?? 7;
      (by[name] ??= []).push({ x: t.x, y: 0, z: t.z, yaw: t.pick * 43.7, scale: (TREE_TOP * t.s) / h });
    }
    for (const name of kinds.trees) pools[name]?.set('near', by[name] ?? []);
  }

  let people = []; // the ones drawn, for their moving
  let washing = []; // [line, k] the clothes drawn
  function writeThings(cx, cz, tiles) {
    const n = {};
    const at = (name) => (n[name] ??= 0);
    const put = (name, m, colour) => {
      const mesh = draws[name];
      const i = at(name);
      if (!mesh || i >= mesh.instanceMatrix.count) return false;
      mesh.setMatrixAt(i, m);
      if (colour != null) mesh.setColorAt(i, colour);
      n[name] = i + 1;
      return true;
    };
    const col = new THREE.Color();
    const R2 = T.near * T.near;
    people = [];
    washing = [];
    if (detail)
      for (const key of tiles) {
        const t = plan.tiles.get(key);
        if (!t) continue;
        const within = (it) => (it.x - cx) ** 2 + (it.z - cz) ** 2 < R2;
        const place = (it, sx = 1, sy = 1, sz = 1, y = 0) => M.compose(P.set(it.x, y, it.z), Q.setFromAxisAngle(UP, it.yaw), S.set(sx, sy, sz));
        for (const c of t.cars) if (within(c)) put(`car${c.kind}`, place(c), col.set(CAR_PAINT[Math.floor(c.colour * CAR_PAINT.length)]));
        for (const b of t.beds) if (within(b)) put('beds', place(b, b.len, 1, b.d));
        for (const p of t.paths) if (within(p)) put('paths', place(p, p.w, 1, p.len), col.setHSL(0.09, 0.08, 0.62 + ((p.x * 7.3) % 1) * 0.12));
        for (const p of t.postboxes) if (within(p)) put('postboxes', place(p), col.set(BOXES[Math.floor(p.tone * BOXES.length)]));
        for (const b of t.bins) if (within(b)) put('bins', place(b), col.set(BINS[Math.floor(b.tone * BINS.length)]));
        // (the hoop's arm along +x: turned or mirrored so it reaches over the drive, the board to the street)
        for (const h of t.hoops) if (within(h)) put('hoops', M.compose(P.set(h.x, 0, h.z), Q.setFromAxisAngle(UP, h.yaw), S.set((h.yaw === 0 ? 1 : -1) * Math.sign(h.arm), 1, 1)));
        for (const s of t.swings) if (within(s)) put('swings', place(s), col.set(FRAMES[Math.floor(s.tone * FRAMES.length)]));
        for (const l of t.lines)
          if (within(l) && put('lines', place(l))) for (let k = 0; k < 5; k++) washing.push([l, k]);
        for (const p of t.porch) {
          if (!within(p)) continue;
          put('porch', M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.set(1, 1, 1)));
          // (the pool of light: out from the wall on the step and the lawn before it)
          const out = p.yaw === 0 ? 1 : -1;
          if (draws.glow) put('glow', M.compose(P.set(p.x + 0.4, 0.04, p.z + out * 1.6), Q.identity(), S.set(4.2, 1, 4.2)));
        }
        for (const p of t.people) if (within(p) && people.length < PEOPLE) people.push(p);
      }
    let things = 0;
    for (const [name, mesh] of Object.entries(draws)) {
      if (['torso', 'head', 'legs', 'arms', 'clothes'].includes(name)) continue;
      mesh.count = n[name] ?? 0;
      things += mesh.count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    // their colours once, as they come in (their places each frame, below)
    people.forEach((p, i) => {
      const k = Math.floor(p.tone * 997);
      draws.torso.setColorAt(i, col.set(SHIRTS[k % SHIRTS.length]));
      draws.head.setColorAt(i, col.set(SKIN[(k >> 2) % SKIN.length]));
      col.set(LEGS[(k >> 3) % LEGS.length]);
      draws.legs.setColorAt(i * 2, col);
      draws.legs.setColorAt(i * 2 + 1, col);
      col.set(SHIRTS[k % SHIRTS.length]);
      draws.arms.setColorAt(i * 2, col);
      draws.arms.setColorAt(i * 2 + 1, col);
    });
    washing.forEach(([l, k], i) => draws.clothes.setColorAt(i, col.set(CLOTHES[Math.floor((l.tone * 13 + k * 0.37) * 8) % CLOTHES.length])));
    for (const name of ['torso', 'head', 'legs', 'arms', 'clothes']) {
      const mesh = draws[name];
      mesh.count = name === 'legs' || name === 'arms' ? people.length * 2 : name === 'clothes' ? washing.length : people.length;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    stats.things = things + people.length + washing.length;
  }

  // each frame: the people at what they're doing, the washing in the wind
  const base = new THREE.Matrix4();
  const tilt = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const shoulder = new THREE.Matrix4();
  const QX = new THREE.Quaternion();
  let clock = 0;
  function animate() {
    people.forEach((p, i) => {
      const t = clock + p.phase;
      let lean = 0;
      let hip = HIP;
      let arm = Math.sin(t * 1.3) * 0.08;
      let legs = 0;
      let turn = Math.sin(t * 0.4) * 0.25;
      if (p.pose === 'garden') {
        // (bent to the bed, hands in it)
        lean = 0.85 + Math.sin(t * 2.1) * 0.06;
        hip = HIP - 0.25;
        arm = -0.9 + Math.sin(t * 3.4) * 0.25;
        legs = 0.5;
        turn = 0;
      } else if (p.pose === 'hoop') {
        // (a shot every few seconds: the arms up, a hop)
        const k = Math.max(0, Math.sin(t * 1.6));
        arm = -0.5 - k * 2.3;
        hip = HIP + k * k * 0.18;
        turn = 0;
      } else if (p.pose === 'line') {
        arm = -2.4 + Math.sin(t * 1.9) * 0.2;
        turn = 0;
      }
      base.compose(P.set(p.x, hip, p.z), Q.setFromAxisAngle(UP, p.yaw + turn), S.set(1, 1, 1));
      tilt.multiplyMatrices(base, M.makeRotationX(lean));
      draws.torso.setMatrixAt(i, tilt);
      draws.head.setMatrixAt(i, tilt);
      for (const [j, side] of [
        [0, -1],
        [1, 1],
      ]) {
        limb.multiplyMatrices(base, M.compose(P.set(side * 0.1, 0, 0), QX.setFromAxisAngle(AX, -legs), S.set(1, 1, 1)));
        draws.legs.setMatrixAt(i * 2 + j, limb);
        shoulder.multiplyMatrices(tilt, M.compose(P.set(side * 0.27, 0.56, 0), QX.setFromAxisAngle(AX, arm + side * 0.04), S.set(1, 1, 1)));
        draws.arms.setMatrixAt(i * 2 + j, shoulder);
      }
    });
    washing.forEach(([l, k], i) => {
      const sway = Math.sin(clock * 1.7 + k * 0.9 + l.x) * 0.22 + 0.12;
      const side = k % 2 ? 0.25 : -0.25;
      M.compose(P.set(l.x - 2 + k, 1.9, l.z + side), QX.setFromAxisAngle(AX, sway), S.set(1, 1, 1));
      draws.clothes.setMatrixAt(i, M);
    });
    for (const name of ['torso', 'head', 'legs', 'arms', 'clothes']) if (draws[name].count) draws[name].instanceMatrix.needsUpdate = true;
  }

  const last = { x: Infinity, z: Infinity, wait: 0 };
  const here = new THREE.Vector3();
  function setNight(k) {
    lampMat.color.set(LAMP).multiplyScalar(0.5 + k * 3.2);
    if (glowMat) {
      glowMat.opacity = k * 0.55;
      draws.glow.visible = k > 0.05;
    }
  }
  setNight(0);

  return {
    group,
    ready,
    stats,
    // each frame, with the camera in the world's frame (it is taken into the city's, which the mirror turns)
    update(camera, dt = 0) {
      if (gone) return;
      clock += dt;
      wind.time.value += dt;
      if (!camera) return;
      here.copy(camera.position);
      group.parent?.worldToLocal(here);
      const { x, z } = here;
      last.wait -= dt;
      if (last.wait <= 0 || Math.hypot(x - last.x, z - last.z) > MOVE) {
        last.wait = RESORT;
        last.x = x;
        last.z = z;
        const tiles = detail ? stream(x, z) : new Set();
        sortTrees(x, z, tiles);
        writeThings(x, z, tiles);
      }
      if (detail) for (const p of Object.values(pools)) p.update({ position: here }, dt);
      if (people.length || washing.length) animate();
    },
    setNight,
    // a dimension's look (./dimensions.js): in the burnt city and the drowned one, nobody's yard; the far trees stand
    setDimension({ ruins = 0, water = WATER_Y } = {}) {
      detail = ruins === 0 && water <= WATER_Y;
      near.visible = detail;
      if (!detail) {
        for (const key of live) for (const p of Object.values(pools)) p.free(key);
        live.clear();
      }
      last.wait = 0;
      last.x = Infinity;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const p of Object.values(pools)) p.dispose();
      for (const f of far.values()) for (const m of [f.trunk, f.crown]) m.dispose();
      for (const m of Object.values(draws)) m.dispose();
      for (const o of own) o.dispose();
      for (const k of Object.values(kits)) k.dispose();
    },
  };
}
