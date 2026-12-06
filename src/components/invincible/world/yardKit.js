// The suburb's yards, drawn from ./yards.js, every near thing a kit model:
// the map's yard trees as Quaternius's Stylized Nature MegaKit's common
// trees, its bushes, its long bush for the hedges, its flowers in the beds
// and its stepping stones for the paths, CC0 out of public/kit/ through the
// kit's loader and pools (lib/three/kit), bending in the wind. Built here
// only what is flat or tiny: the beds' soil, and a lamp by every front door
// (lit at night, a pool of its light on the step). The cars on the drives
// and at the kerbs are the city's fleet's models (./cars.js), each asked for
// every frame and drawn while the fleet has it in reach. Far off, the yard trees are
// what they always were (./city.js's trunk and crown, a mesh a square
// kilometre so three culls them), each taken out while its kit tree stands
// near. Everything near is streamed by the plan's tiles and cut at the
// tier's reach, so on the low tier only what is close is drawn. In the
// burnt and the drowned city the yards' life is gone: only the far trees
// stand.
//
//   createYardKit(world, { tier, small, fleet }) → { group, ready, update(camera, dt),
//     setNight(k), setDimension({ ruins, water }), stats, dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { grain, lumpy } from '../../../lib/three/grain';
import { WATER_Y } from './map';
import { planYards, yardTilesNear } from './yards';

// (the MegaKit's common trees are the summer-green ones: its birches and the Nature Pack's maples and birches are autumn's)
const TREES = ['CommonTree_5', 'CommonTree_1', 'CommonTree_3', 'CommonTree_2', 'CommonTree_4'];
// (the kit's Bush_Common is a red-leaved one: not here)
const BUSHES = ['Bush_Large', 'Bush_Common_Flowers', 'Bush_Large_Flowers'];
const FLOWERS = ['Flower_3_Group', 'Flower_7_Group', 'Flower_2_Group', 'Flower_4_Group'];
const STONES = ['RockPath_Square_Small_1', 'RockPath_Square_Small_2', 'RockPath_Square_Small_3'];
// by tier: `reach` the kit trees', `near` everything else's, `hedge` the hedges' and `flowers` a share
// of `near` for the flowers and the paths' stones (the low tier keeps the little things close); the kit's
// bands [full, LOD1]; how many kinds of tree, bush, flower and stone; how many beds and lamps at once; and on
// a small device the share of the map's yard trees kept (the low tier's fewer still: they pay for the kit's houses)
const TIERS = {
  low: { reach: 75, near: 40, hedge: 30, bands: [8, 75], flowers: 0.6, trees: 2, bushes: 1, kinds: 1, stones: 1, cap: 40, keep: 0.4 },
  mid: { reach: 130, near: 90, hedge: 55, bands: [18, 130], flowers: 0.45, trees: 4, bushes: 2, kinds: 2, stones: 2, cap: 120 },
  high: { reach: 210, near: 150, hedge: 90, bands: [40, 210], flowers: 0.5, trees: 5, bushes: 3, kinds: 3, stones: 3, cap: 260 },
  ultra: { reach: 300, near: 220, hedge: 140, bands: [70, 300], flowers: 0.6, trees: 5, bushes: 3, kinds: 4, stones: 3, cap: 460 },
};
const NAMES = { medium: 'mid' };
const RESORT = 0.5; // seconds between re-sorts (or MOVE metres of travel)
const MOVE = 12;
const STAY = 1.08; // a near tree stays near to this share past the reach (no flicker on the edge)
// (the kit's long bush is a column 1.7 m across and 2 m tall: at 0.7 of it, a piece every 0.9 m runs into one hedge)
const HEDGE = { scale: 0.7, model: 'Bush_Long_1', step: 0.9 };
const FLOWER_H = 1.6; // the beds' flowers a share of this tall (the kit's are a metre and a half to two and a half)
const STONE = 0.92; // a path's stones (the kit's are a metre square) a shade smaller, so the lawn shows between
const TREE_TOP = 2.75; // a yard tree's top over its size (./city.js: its crown, at 1.75, of its size again)
const GREENS = [0x3d6a2a, 0x4f7a2f, 0x35602c, 0x5b7d34, 0x46702b];
const SOIL = 0x4a3526;
const LAMP = 0xffd59a;

export function createYardKit(world, { tier = 'mid', small = false, fleet = null } = {}) {
  const T = TIERS[NAMES[tier] ?? tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'yards';
  const near = new THREE.Group(); // (everything but the far trees: gone in the burnt and drowned city)
  near.name = 'yards-near';
  group.add(near);
  const plan = planYards(world);
  const stats = { tiles: 0, trees: 0, things: 0 };
  const wind = { time: { value: 0 } };
  const kit = loadKit('naturemega', { wind, puffs: false });
  const pools = {}; // name → pool
  const live = new Set(); // the plan's tiles whose kit things are set
  let gone = false;
  let detail = true; // (false in the burnt and drowned city)
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const own = []; // geometries, materials and textures made here, to free

  // ── the far trees: the city's trunk and crown, a mesh a square kilometre ──
  const trees = plan.trees.filter((t) => !small || t.pick * 7.31 - Math.floor(t.pick * 7.31) < (T.keep ?? 0.6));
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
  const leaf = grain(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), 'leaf', { repeat: 2, tier });
  // (three-sided: under a crown seen from past the kit trees' reach, a trunk is a stroke; a quarter fewer triangles over thousands)
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 3, 1, true).translate(0, 0.5, 0);
  // (a soft lump of leaves; on a small screen as few faces as the twenty-faced ball it was)
  const crownGeo = lumpy(1, { detail: small ? 0 : 1, seed: 5, amount: 0.18 });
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

  // ── the flat and tiny things built here: the beds' soil, the porch lamps and their light ──
  const soilMat = new THREE.MeshStandardMaterial({ color: SOIL, roughness: 1 });
  const lampMat = new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false });
  own.push(soilMat, lampMat);
  const draws = {};
  const draw = (name, geo, mat, cap) => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.count = 0;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.name = `yards:${name}`;
    near.add(mesh);
    own.push(geo);
    draws[name] = mesh;
    return mesh;
  };
  draw('beds', new THREE.BoxGeometry(1, 0.16, 1).translate(0, 0.08, 0), soilMat, T.cap);
  draw('porch', new THREE.BoxGeometry(0.2, 0.32, 0.16), lampMat, T.cap);
  const glowTex = (() => {
    if (typeof document === 'undefined') return null;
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
    draw('glow', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat, T.cap).visible = false;
  }

  // ── the kit's pools ──
  const kinds = { trees: TREES.slice(0, T.trees), bushes: BUSHES.slice(0, T.bushes), flowers: FLOWERS.slice(0, T.kinds), stones: STONES.slice(0, T.stones) };
  const small2 = [Math.min(8, T.bands[0]), T.bands[1]]; // (a flower or a stone is whole only right by the camera)
  async function build() {
    await kit.manifest;
    if (gone) return;
    const pool = (name, reach, opts = {}) => {
      const p = createPool(kit, name, { bands: T.bands, reach, cap: 64, shadows: tier !== 'low', ...opts });
      pools[name] = p;
      near.add(p.group);
      return p;
    };
    // (the trees are set as one key, the near ones, and never cut by the pool: what's near is decided here, the far tree out as its kit one is in)
    for (const name of kinds.trees) pool(name, T.reach * 3, { dissolve: 0 });
    for (const name of kinds.bushes) pool(name, T.near);
    for (const name of kinds.flowers) pool(name, T.near * T.flowers, { shadows: false, bands: small2 });
    for (const name of kinds.stones) pool(name, T.near * T.flowers, { shadows: false, bands: small2 });
    pool(HEDGE.model, T.hedge);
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
        const h = kit.info(name)?.height ?? 1.35;
        // (the big one cut to a garden's size)
        add(name, { x: b.x, y: 0, z: b.z, yaw: b.yaw, scale: (b.s * Math.min(1.5, h)) / h });
      }
      for (const f of t.flowers) {
        const name = pick(kinds.flowers, f.pick);
        const h = kit.info(name)?.height ?? 2;
        add(name, { x: f.x, y: 0.12, z: f.z, yaw: f.yaw, scale: (f.s * FLOWER_H) / h });
      }
      for (const g of t.hedges) {
        const n = Math.max(1, Math.round(g.len / HEDGE.step));
        const step = g.len / n;
        for (let k = 0; k < n; k++) add(HEDGE.model, { x: g.x - g.len / 2 + step * (k + 0.5), y: 0, z: g.z, yaw: g.yaw + k * 2.1, scale: HEDGE.scale });
      }
      for (const p of t.paths) add(pick(kinds.stones, p.pick), { x: p.x, y: 0, z: p.z, yaw: p.yaw, scale: STONE });
    }
    for (const name of [...kinds.bushes, ...kinds.flowers, ...kinds.stones, HEDGE.model]) pools[name]?.set(key, by[name] ?? []);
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

  // the near trees as kit trees, the far ones out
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
      const h = kit.info(name)?.height ?? 7;
      (by[name] ??= []).push({ x: t.x, y: 0, z: t.z, yaw: t.pick * 43.7, scale: (TREE_TOP * t.s) / h });
    }
    for (const name of kinds.trees) pools[name]?.set('near', by[name] ?? []);
  }

  // the beds and the lamps within reach, and the parked cars the fleet may draw, nearest first
  let parked = [];
  function writeThings(cx, cz, tiles) {
    parked = [];
    const n = {};
    const put = (name, m) => {
      const mesh = draws[name];
      const i = n[name] ?? 0;
      if (!mesh || i >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(i, m);
      n[name] = i + 1;
    };
    const R2 = T.near * T.near;
    if (detail)
      for (const key of tiles) {
        const t = plan.tiles.get(key);
        if (!t) continue;
        const within = (it) => (it.x - cx) ** 2 + (it.z - cz) ** 2 < R2;
        if (fleet) for (const c of t.cars) if ((c.x - cx) ** 2 + (c.z - cz) ** 2 < (fleet.far + MOVE) ** 2) parked.push(c);
        for (const b of t.beds) if (within(b)) put('beds', M.compose(P.set(b.x, 0, b.z), Q.setFromAxisAngle(UP, b.yaw), S.set(b.len, 1, b.d)));
        for (const p of t.porch) {
          if (!within(p)) continue;
          put('porch', M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.set(1, 1, 1)));
          // (the pool of light: out from the wall on the step and the lawn before it)
          const out = p.yaw === 0 ? 1 : -1;
          if (draws.glow) put('glow', M.compose(P.set(p.x + 0.4, 0.04, p.z + out * 1.6), Q.identity(), S.set(4.2, 1, 4.2)));
        }
      }
    parked.sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - ((b.x - cx) ** 2 + (b.z - cz) ** 2));
    let things = 0;
    for (const [name, mesh] of Object.entries(draws)) {
      mesh.count = n[name] ?? 0;
      things += mesh.count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    stats.things = things;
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
      // (the fleet draws what it takes this frame, between its begin and end: ./scene.js asks before its end)
      if (detail && fleet) for (const c of parked) fleet.take(c.kind, Math.round(c.x * 7 + c.z * 13) >>> 0, c.x, 0.02, c.z, c.yaw, c.colour);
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
      kit.dispose();
    },
  };
}
