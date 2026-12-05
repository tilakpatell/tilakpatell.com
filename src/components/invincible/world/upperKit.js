// The nearest buildings' storeys above the street (./upperFloors.js) drawn
// from Quaternius's Downtown City MegaKit (CC0, public/kit/city through
// lib/three/kit): its brick, stone-trim and metal window modules and their
// cornices, through the kit's pools, each building under its own key, set
// as it comes among the nearest few and freed as it goes. Above the storeys
// a tier models, and past the nearest few, the painted bays (./facade.js)
// go on on the same lines. At night the rooms behind the glass are lit. A
// building hurt is its box again (cracks and all) till it is mended, and the
// burnt city has none of it.
//
//   createUpperKit(world, { tier }) → { group, ready, stats, update(camera, dt), setNight(k), hide(id), show(id), dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { isTenement } from './streetPlan';
import { UPPER, facingFrom, storeysOf } from './upperFloors';

// by tier: how many of the nearest buildings, within what, to how many storeys, and the kit's bands
// (on low the bands keep everything whole: a part a draw, and two levels would be twice the draws)
const TIERS = {
  low: { n: 2, within: 70, most: 4, bands: [90, 160] },
  mid: { n: 4, within: 130, most: 7, bands: [45, 140] },
  high: { n: 8, within: 220, most: 14, bands: [70, 220] },
  ultra: { n: 12, within: 320, most: 24, bands: [100, 320] },
};
const AGAIN = 0.5; // seconds between re-sorts (or 20 m of travel)
const MOVE = 20;
const MODELS = Object.values(UPPER).flatMap((s) => [s.window, s.cornice]);

export function createUpperKit(world, { tier = 'mid' } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'upper-floors';
  const kit = loadKit('city');
  const pools = {};
  const near = new Map(); // the buildings modelled now, and which of their faces (those toward the camera)
  const off = new Set(); // hurt: their boxes stand
  const stats = { buildings: 0, modules: 0 };
  const last = { x: Infinity, z: Infinity, wait: 0 };
  let lights = [];
  let night = 0;
  let gone = false;
  // the buildings that may be modelled, with their middles (the tenements are the kit's whole buildings)
  const candidates = world.buildings.filter((b) => !isTenement(b));

  const ready = kit.manifest
    .then(() => {
      if (gone) return;
      for (const m of MODELS) {
        const pool = createPool(kit, m, { bands: T.bands, reach: T.within + 60, cap: 256, shadows: false });
        pools[m] = pool;
        group.add(pool.group);
      }
      for (const name of ['MI_FakeInterior', 'MI_Glass']) {
        try {
          lights.push([kit.material(name), name === 'MI_Glass' ? 0.25 : 1]);
        } catch {
          // (a name the manifest has not got)
        }
      }
      setNight(night);
    })
    .catch((e) => console.warn(`upper floors: ${e?.message ?? e}`));

  function set(b, from) {
    const by = Object.fromEntries(MODELS.map((m) => [m, []]));
    for (const m of storeysOf(b, { most: T.most, from })) by[m.model].push({ x: m.x, y: m.y, z: m.z, yaw: m.yaw, scale: m.sx, rise: m.sy / m.sx });
    for (const m of MODELS) pools[m].set(`b:${b.id}`, by[m]);
  }
  function sort(cx, cz) {
    const pick = [];
    for (const b of candidates) {
      if (off.has(b.id)) continue;
      // (from the camera to the building's nearest wall)
      const d = Math.hypot(Math.max(0, Math.abs(cx - b.x) - b.w / 2), Math.max(0, Math.abs(cz - b.z) - b.d / 2));
      if (d < T.within) pick.push([d, b]);
    }
    pick.sort((a, b) => a[0] - b[0]);
    const next = new Set(pick.slice(0, T.n).map(([, b]) => b.id));
    for (const id of near.keys()) {
      if (next.has(id)) continue;
      for (const p of Object.values(pools)) p.free(`b:${id}`);
      near.delete(id);
    }
    // (a building set again only when the faces it turns toward the camera change)
    for (const id of next) {
      const b = world.buildings[id];
      const faces = facingFrom(b, [cx, cz]);
      if (near.get(id) === faces) continue;
      set(b, [cx, cz]);
      near.set(id, faces);
    }
    stats.buildings = near.size;
  }
  const LIT = new THREE.Color(0xffd9a8);
  function setNight(k) {
    night = k;
    for (const [m, s] of lights) {
      m.emissive?.copy(LIT).multiplyScalar(k * s);
      m.needsUpdate = true;
    }
  }

  return {
    group,
    ready,
    stats,
    update(camera, dt = 0) {
      if (gone || !pools[MODELS[0]]) return;
      const { x, z } = camera.position;
      last.wait -= dt;
      if (last.wait <= 0 || Math.hypot(x - last.x, z - last.z) > MOVE) {
        last.wait = AGAIN;
        last.x = x;
        last.z = z;
        sort(x, z);
      }
      for (const p of Object.values(pools)) p.update(camera, dt);
    },
    setNight,
    hide(id) {
      if (off.has(id)) return;
      off.add(id);
      if (near.delete(id)) for (const p of Object.values(pools)) p.free(`b:${id}`);
      last.wait = 0;
    },
    show(id) {
      if (off.delete(id)) last.wait = 0;
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const p of Object.values(pools)) p.dispose();
      kit.dispose();
      lights = [];
    },
  };
}
