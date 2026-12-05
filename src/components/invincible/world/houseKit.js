// The suburb's houses near the camera, drawn from ./houses.js: each a ring
// of the Downtown City MegaKit's brick walls, windows and door with its
// slate mansard (CC0, public/kit/city, through the kit's loader and pools:
// its brick and slate with their normal maps), set as a house comes within
// the tier's reach and freed as it goes. While a house is drawn so, its old
// box, hipped roof and chimney (./city.js) are taken out; further off they
// stand for it. A house that is hurt (./demolish.js) is its box again,
// cracks and all, till it is mended; the burnt city is the boxes burnt. At
// night the rooms behind the windows are lit. Under the city's group, so
// the mirror turns them too.
//
//   createHouseKit(world, city, { tier }) → { group, ready, update(camera, dt),
//     setNight(k), setDimension({ ruins }), hurt(i, d), stats, dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { SLATE, WALLS, houseParts, housesByTile, htileOf } from './houses';

// by tier: how far the kit's houses go and the kit's bands [full, LOD1] within it (low and mid draw
// the LOD1 alone: half the draws and a quarter of the triangles, and from the street the two look
// the same; high and ultra have the whole models near), and how many houses at once
const TIERS = {
  low: { reach: 45, bands: [0, 45], cap: 10 },
  mid: { reach: 100, bands: [0, 100], cap: 40 },
  high: { reach: 160, bands: [50, 160], cap: 90 },
  ultra: { reach: 240, bands: [80, 240], cap: 180 },
};
const NAMES = { medium: 'mid' };
const MODELS = [...Object.values(WALLS), ...Object.values(SLATE)];
const RESORT = 0.5; // seconds between re-sorts (or MOVE metres of travel)
const MOVE = 10;
const STAY = 1.1; // a near house stays near to this share past the reach (no flicker on the edge)
const LIT = 0xffd9a8; // the rooms at night

export function createHouseKit(world, city, { tier = 'mid' } = {}) {
  const T = TIERS[NAMES[tier] ?? tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'houses';
  const kit = loadKit('city');
  const tiles = housesByTile(world);
  const pools = {};
  const stats = { houses: 0 };
  const near = new Set(); // the houses the kit draws now
  const off = new Set(); // hurt: their boxes stand
  let on = false; // (the pools in: till then the boxes stand everywhere)
  let gone = false;
  let burnt = false;
  let lights = [];

  async function build() {
    await kit.manifest;
    if (gone) return;
    for (const name of MODELS) {
      const p = createPool(kit, name, { bands: T.bands, reach: T.reach * STAY + 20, dissolve: 0, cap: 256, shadows: tier !== 'low' });
      pools[name] = p;
      group.add(p.group);
    }
    await Promise.all(Object.values(pools).map((p) => p.ready));
    if (gone) return;
    // what glows at night: the rooms behind the windows, and the panes in front of them
    for (const [name, k] of [
      ['MI_FakeInterior', 0.9],
      ['MI_Glass', 0.55],
    ]) {
      try {
        lights.push([kit.material(name), k]);
      } catch {
        // (a manifest without it: nothing to light)
      }
    }
    setNight(night);
    on = true;
    last.wait = 0;
  }
  const ready = build().catch((e) => console.warn(`house kit: ${e?.message ?? e}`));

  function add(i) {
    near.add(i);
    const by = {};
    for (const p of houseParts(world.houses[i])) (by[p.model] ??= []).push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw });
    for (const name of MODELS) pools[name].set(`h${i}`, by[name] ?? []);
    city.showHouse(i, false);
  }
  function drop(i) {
    near.delete(i);
    for (const name of MODELS) pools[name].free(`h${i}`);
    city.showHouse(i, true);
  }

  function sort(cx, cz) {
    const want = [];
    if (on && !burnt) {
      const r = T.reach * STAY;
      const [i0, j0] = htileOf(cx - r, cz - r).split(',').map(Number);
      const [i1, j1] = htileOf(cx + r, cz + r).split(',').map(Number);
      for (let a = i0; a <= i1; a++)
        for (let b = j0; b <= j1; b++)
          for (const i of tiles.get(`${a},${b}`) ?? []) {
            if (off.has(i)) continue;
            const h = world.houses[i];
            const d = Math.hypot(h.x - cx, h.z - cz);
            if (d < T.reach || (near.has(i) && d < T.reach * STAY)) want.push([d, i]);
          }
    }
    want.sort((p, q) => p[0] - q[0]);
    const next = new Set(want.slice(0, T.cap).map(([, i]) => i));
    for (const i of [...near]) if (!next.has(i)) drop(i);
    for (const i of next) if (!near.has(i)) add(i);
    stats.houses = near.size;
  }

  let night = 0;
  function setNight(k) {
    night = k;
    for (const [m, strength] of lights) m.emissive?.set(LIT).multiplyScalar(k * strength);
  }

  const last = { x: Infinity, z: Infinity, wait: 0 };
  const here = new THREE.Vector3();
  return {
    group,
    ready,
    stats,
    // each frame, with the camera in the world's frame (taken into the city's, which the mirror turns)
    update(camera, dt = 0) {
      if (gone || !camera) return;
      here.copy(camera.position);
      group.parent?.worldToLocal(here);
      last.wait -= dt;
      if (last.wait <= 0 || Math.hypot(here.x - last.x, here.z - last.z) > MOVE) {
        last.wait = RESORT;
        last.x = here.x;
        last.z = here.z;
        sort(here.x, here.z);
      }
      for (const p of Object.values(pools)) p.update({ position: here }, dt);
    },
    setNight,
    // a dimension's look (./dimensions.js): the burnt city is the boxes burnt
    setDimension({ ruins = 0 } = {}) {
      burnt = ruins > 0;
      group.visible = !burnt;
      last.wait = 0;
    },
    // a house hurt (its box stands, cracked) or mended (the kit's again at the next sort)
    hurt(i, d) {
      if (d > 0) {
        if (off.has(i)) return;
        off.add(i);
        if (near.has(i)) drop(i);
      } else if (off.delete(i)) last.wait = 0;
    },
    dispose() {
      gone = true;
      for (const i of [...near]) city.showHouse(i, true);
      group.removeFromParent();
      for (const p of Object.values(pools)) p.dispose();
      kit.dispose();
      lights = [];
    },
  };
}
