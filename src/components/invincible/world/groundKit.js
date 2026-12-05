// The city's ground floors (./groundFloors.js) drawn from Quaternius's
// Downtown City MegaKit (CC0, public/kit/city through lib/three/kit): its
// metal and trim shopfronts, its door frames and doors and its entrance
// steps, through the kit's pools, a tile's set as it comes within reach of
// the camera and freed as it goes (as ./pavingKit.js lays the streets).
// Past their reach the painted bays (./facade.js) stand for them: the
// modules sit on the same grid. At night the rooms behind their glass are
// lit. A building hurt loses them till it is mended (its box's cracks are
// the facade's).
//
//   createGroundKit(world, { tier }) → { group, ready, stats, update(camera, dt), setNight(k), hide(id), show(id), dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { tilesNear } from './streetPlan';
import { SETS, STEP, floorsIn } from './groundFloors';

// by tier: the streamed reach, the kit's bands [whole, LOD1], and whether the blank end walls and
// the doors are drawn (on low the frames and the windows only: each model is a draw a part)
const TIERS = {
  low: { reach: 140, bands: [25, 70], all: false },
  mid: { reach: 260, bands: [40, 120], all: true },
  high: { reach: 400, bands: [60, 200], all: true },
  ultra: { reach: 560, bands: [90, 300], all: true },
};

export function createGroundKit(world, { tier = 'mid' } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'ground-floors';
  const kit = loadKit('city');
  const models = [SETS.metal.window, SETS.trim.window, SETS.metal.frame, SETS.trim.frame, STEP, ...(T.all ? [SETS.metal.wall, SETS.trim.wall, SETS.metal.door, SETS.trim.door] : [])];
  const pools = {};
  const live = new Set();
  const off = new Set(); // the buildings not drawn (hurt)
  const stats = { tiles: 0, modules: 0 };
  let lights = [];
  let night = 0;
  let gone = false;

  const ready = kit.manifest
    .then(() => {
      if (gone) return;
      for (const m of models) {
        const pool = createPool(kit, m, { bands: T.bands, reach: T.reach, cap: 512, shadows: false });
        pools[m] = pool;
        group.add(pool.group);
      }
      // (the rooms behind the glass, lit at night)
      for (const name of ['MI_FakeInterior', 'MI_Glass']) {
        try {
          lights.push([kit.material(name), name === 'MI_Glass' ? 0.25 : 1]);
        } catch {
          // (a name the manifest has not got)
        }
      }
      setNight(night);
    })
    .catch((e) => console.warn(`ground floors: ${e?.message ?? e}`));

  function setTile(key) {
    const by = Object.fromEntries(models.map((m) => [m, []]));
    let n = 0;
    for (const f of floorsIn(world, key)) {
      if (off.has(f.id) || !by[f.model]) continue;
      // (the kit's pool scales evenly: its `scale` across, `rise` the height over that)
      by[f.model].push({ x: f.x, y: 0, z: f.z, yaw: f.yaw, scale: f.sx, rise: f.sy / f.sx });
      n++;
    }
    for (const m of models) pools[m].set(key, by[m]);
    return n;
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
      if (gone || !pools[models[0]]) return;
      const want = new Set(tilesNear(camera.position.x, camera.position.z, T.reach));
      for (const key of live) {
        if (want.has(key)) continue;
        for (const p of Object.values(pools)) p.free(key);
        live.delete(key);
      }
      for (const key of want) {
        if (live.has(key)) continue;
        stats.modules += setTile(key);
        live.add(key);
      }
      stats.tiles = live.size;
      for (const p of Object.values(pools)) p.update(camera, dt);
    },
    setNight,
    hide(id) {
      if (off.has(id)) return;
      off.add(id);
      for (const key of live) setTile(key);
    },
    show(id) {
      if (!off.delete(id)) return;
      for (const key of live) setTile(key);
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
