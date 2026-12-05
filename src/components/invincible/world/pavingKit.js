// The city's streets laid from Quaternius's Downtown City MegaKit (CC0, out
// of public/kit/city through the kit's loader, lib/three/kit), where
// ./paving.js says: the kit's asphalt, its kerbed pavement slabs, its
// rounded corners, its double yellow and its zebras, streamed by tile round
// the camera through the kit's pools. Past their reach the ground's own
// painted streets (./ground.js) stand for them, as they do from the air.
//
// The kit models its road 15 cm under its pavement; the city's walkers, its
// lamps and its doors all stand at the ground's own height, so the kerb is
// laid lower than modelled (RISE) and the road a hair over the ground.
//
//   createPaving({ tier }) → { group, ready, stats, update(camera, dt), dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { tilesNear } from './streetPlan';
import { SQUARE, pavingIn } from './paving';

const RISE = 0.35; // the kerb's height, of the kit's 15 cm
const LIFT = 0.02; // the road over the painted ground
const Y = 0.15 * RISE + LIFT; // where a piece's own zero goes: its road 15 cm under that
const ZEBRA = 1.2; // the kit's wide zebra (11.4 m) across the road's 14
// what each of the plan's lists is drawn as: its size (`size` the model's own, where the plan gives each piece's), and how far over the asphalt it lies
const LAID = [
  { list: 'asphalt', model: 'Street_Asphalt_9x9', size: 9 },
  { list: 'walks', model: 'Sidewalk_Straight_3m' },
  { list: 'corners', model: 'Sidewalk_Corner_Round_3m' },
  { list: 'lines', model: 'Decal_DoubleYellow_Straight', over: 0.012 },
  { list: 'dashes', model: 'Decal_BrokenLine_Straight', over: 0.012 },
  { list: 'zebras', model: 'Decal_Crosswalk_Wide', scale: ZEBRA, over: 0.01 },
];
// by tier: the streamed reach and the kit's bands [whole, LOD1]
const TIERS = {
  low: { reach: 200, bands: [30, 110] },
  mid: { reach: 420, bands: [50, 180] },
  high: { reach: 600, bands: [80, 280] },
  ultra: { reach: 800, bands: [120, 420] },
};

export function createPaving({ tier = 'mid' } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'paving';
  const kit = loadKit('city');
  const pools = {};
  const live = new Set();
  const stats = { tiles: 0 };
  let gone = false;

  const ready = kit.manifest
    .then(() => {
      if (gone) return;
      for (const d of LAID) {
        const pool = createPool(kit, d.model, {
          bands: T.bands,
          reach: T.reach,
          cap: 512,
          shadows: false,
        });
        pools[d.list] = pool;
        group.add(pool.group);
      }
    })
    .catch((e) => console.warn(`paving: ${e?.message ?? e}`));

  function setTile(key) {
    const f = pavingIn(key);
    for (const d of LAID)
      pools[d.list].set(
        key,
        f[d.list].map((p) => {
          const across = p.size ?? SQUARE;
          const scale = d.size ? across / d.size : (d.scale ?? 1) * (p.scale ?? 1);
          // (the kit's asphalt square has its corner at its own zero; a piece made bigger keeps the kerb's own height)
          const off = d.size ? across / 2 : 0;
          return {
            x: p.x + off,
            y: Y + (d.over ?? 0),
            z: p.z + off,
            yaw: p.yaw ?? 0,
            scale,
            rise: RISE / scale,
          };
        }),
      );
  }

  return {
    group,
    ready,
    stats,
    // each frame, with the camera in the city's own frame (./city.js: the mirror city's is turned)
    update(camera, dt = 0) {
      if (gone || !pools.asphalt) return;
      const want = new Set(tilesNear(camera.position.x, camera.position.z, T.reach));
      for (const key of live) {
        if (want.has(key)) continue;
        for (const p of Object.values(pools)) p.free(key);
        live.delete(key);
      }
      for (const key of want) {
        if (live.has(key)) continue;
        setTile(key);
        live.add(key);
      }
      stats.tiles = live.size;
      for (const p of Object.values(pools)) p.update(camera, dt);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const p of Object.values(pools)) p.dispose();
      kit.dispose();
    },
  };
}
