// The suburb's landmarks near the camera, drawn from ./rings.js: the high
// school, Burger Mart and the strip's shops as the Downtown City MegaKit's
// modules (CC0, public/kit/city, through the kit's loader and pools), each
// set as it comes within the tier's reach and freed as it goes. While one
// stands, the box that stands for it far off is taken out (the school's and
// Burger Mart's body in ./landmarks.js, a shop's in ./city.js). Burger Mart
// is the kit's metal in its own red, a kit of its own with that tint. The
// school's portico columns are the kit's at every distance (twelve pieces).
// The car parks' cars are ./cars.js's fleet's models, asked for each frame.
// At night the rooms behind the windows are lit. Under the city's group, so
// the mirror turns them; the burnt city is the boxes burnt.
//
//   createLandmarkKit(world, { city, landmarks, fleet, tier }) → { group, ready, update(camera, dt),
//     setNight(k), setDimension({ ruins }), stats, dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { burgerParts, lotCars, schoolParts, shopParts } from './rings';

// by tier: how far a landmark is the kit's (they are big: further than a house) and the kit's
// bands [full, LOD1] within it (low and mid the LOD1 alone, as the houses)
const TIERS = {
  low: { reach: 70, bands: [0, 70] },
  mid: { reach: 150, bands: [0, 150] },
  high: { reach: 240, bands: [60, 240] },
  ultra: { reach: 340, bands: [90, 340] },
};
const NAMES = { medium: 'mid' };
const RESORT = 0.5;
const MOVE = 15;
const STAY = 1.1;
const COLUMNS = 1500; // (the portico's columns: seen from as far as the school is)
const RED = '#b3291f'; // Burger Mart's (the kit's metal is a grey)
const LIT = 0xffd9a8;

export function createLandmarkKit(world, { city, landmarks, fleet = null, tier = 'mid' } = {}) {
  const T = TIERS[NAMES[tier] ?? tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'landmark-kit';
  const kits = { city: loadKit('city'), red: loadKit('city', { tint: { MI_Trim_MetalConcrete: RED } }) };
  const L = Object.fromEntries(world.landmarks.map((l) => [l.id, l]));
  // each landmark: its parts, which kit, where it is, how far its edge is, and what to show when it's not drawn
  const sites = [];
  if (L.school) {
    const parts = schoolParts(L.school);
    sites.push({ id: 'school', kit: 'city', parts: parts.filter((p) => !p.model.startsWith('Trim_Column')), x: L.school.x, z: L.school.z, r: Math.hypot(L.school.w, L.school.d) / 2, show: (on) => landmarks.show('school', on) });
    sites.columns = parts.filter((p) => p.model.startsWith('Trim_Column'));
  }
  if (L.burgermart) sites.push({ id: 'burgermart', kit: 'red', parts: burgerParts(L.burgermart), x: L.burgermart.x, z: L.burgermart.z, r: Math.hypot(L.burgermart.w, L.burgermart.d) / 2, show: (on) => landmarks.show('burgermart', on) });
  world.shops.forEach((sh, k) => sites.push({ id: `shop${k}`, kit: 'city', parts: shopParts(sh, k), x: sh.x, z: sh.z, r: Math.hypot(sh.w, sh.d) / 2, show: (on) => city.showShop(k, on) }));
  const models = { city: new Set(), red: new Set() };
  for (const s of sites) for (const p of s.parts) models[s.kit].add(p.model);
  const pools = { city: {}, red: {} };
  const near = new Set();
  const cars = fleet ? lotCars(world) : [];
  let parked = []; // (the ones in the fleet's reach, nearest first)
  const stats = { landmarks: 0 };
  let on = false;
  let gone = false;
  let burnt = false;
  let night = 0;
  const lights = [];

  async function build() {
    await Promise.all(Object.values(kits).map((k) => k.manifest));
    if (gone) return;
    for (const [kit, names] of Object.entries(models))
      for (const name of names) {
        const p = createPool(kits[kit], name, { bands: T.bands, reach: (T.reach + 60) * STAY, dissolve: 0, cap: 128, shadows: tier !== 'low' });
        pools[kit][name] = p;
        group.add(p.group);
      }
    // the columns: always the kit's
    for (const name of new Set((sites.columns ?? []).map((p) => p.model))) {
      const p = createPool(kits.city, name, { bands: [T.bands[0], COLUMNS], reach: COLUMNS, dissolve: 0, cap: 8, shadows: tier !== 'low' });
      p.set('columns', sites.columns.filter((c) => c.model === name));
      pools.city[`${name}:columns`] = p;
      group.add(p.group);
    }
    await Promise.all(Object.values(pools).flatMap((by) => Object.values(by).map((p) => p.ready)));
    if (gone) return;
    for (const k of Object.values(kits))
      for (const [name, strength] of [
        ['MI_FakeInterior', 0.9],
        ['MI_Glass', 0.5],
      ]) {
        try {
          lights.push([k.material(name), strength]);
        } catch {
          // (a manifest without it: nothing to light)
        }
      }
    setNight(night);
    on = true;
    last.wait = 0;
  }
  const ready = build().catch((e) => console.warn(`landmark kit: ${e?.message ?? e}`));

  function add(s) {
    near.add(s);
    const by = {};
    for (const p of s.parts) (by[p.model] ??= []).push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw });
    for (const [name, pool] of Object.entries(pools[s.kit])) if (!name.endsWith(':columns')) pool.set(s.id, by[name] ?? []);
    s.show(false);
  }
  function drop(s) {
    near.delete(s);
    for (const [name, pool] of Object.entries(pools[s.kit])) if (!name.endsWith(':columns')) pool.free(s.id);
    s.show(true);
  }
  function sort(cx, cz) {
    const r2 = fleet ? (fleet.far + MOVE) ** 2 : 0;
    parked = cars.filter((c) => (c.x - cx) ** 2 + (c.z - cz) ** 2 < r2).sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - ((b.x - cx) ** 2 + (b.z - cz) ** 2));
    for (const s of sites) {
      // (from its nearest wall, as near as a big building is)
      const d = Math.max(0, Math.hypot(s.x - cx, s.z - cz) - s.r);
      const want = on && !burnt && (d < T.reach || (near.has(s) && d < T.reach * STAY));
      if (want && !near.has(s)) add(s);
      else if (!want && near.has(s)) drop(s);
    }
    stats.landmarks = near.size;
  }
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
      for (const by of Object.values(pools)) for (const p of Object.values(by)) p.update({ position: here }, dt);
      // (the fleet draws what it takes this frame, between its begin and end: ./scene.js asks before its end)
      if (!burnt) for (const c of parked) fleet.take(c.kind, 9000 + c.id, c.x, 0.02, c.z, c.yaw, c.colour);
    },
    setNight,
    // a dimension's look (./dimensions.js): the burnt city is the boxes burnt
    setDimension({ ruins = 0 } = {}) {
      burnt = ruins > 0;
      group.visible = !burnt;
      last.wait = 0;
    },
    dispose() {
      gone = true;
      for (const s of [...near]) s.show(true);
      group.removeFromParent();
      for (const by of Object.values(pools)) for (const p of Object.values(by)) p.dispose();
      for (const k of Object.values(kits)) k.dispose();
    },
  };
}
