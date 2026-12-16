// A world for the engine from Astra's own generator: its height is
// terrain.js's terrainHeight, called as the flight's collision calls it
// (unmapped, no tide, at the footprint asked), in metres
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md,
// section 3). The same function in every worker and on the main thread, so
// the ground the engine draws is the ground a ship stands on, for everyone
// with the same world.
//
// Astra's switches must be set before this module is first evaluated (the
// host's first import is src/lib/space/astraSwitches.js; a worker sets
// globalThis.__ASTRA_ELEVATE__ itself, ./build.worker.js).
//
//   astraWorld({ k, seed, radiusKm, climate }) → { R, heightFn(dir, footprint), hmin, hmax, key }
//   worldKey({ k, seed, radiusKm, climate }) → the world's name in the engine's caches

import { terrainHeight } from '../terrain.js';

// no generated ground lies outside these (metres over the datum): a deep
// trench and a tall range with room to spare. Only the horizon's cull reads
// hmin, and a lower bound only culls less.
const HMIN = -20e3, HMAX = 20e3;

export const worldKey = ({ k, seed, radiusKm, climate }) => `${k}:${seed}:${radiusKm}:${climate}`;

export function astraWorld(profile) {
  const { k, seed, radiusKm, climate = 0 } = profile;
  const m = radiusKm * 1000;
  const p = { x: 0, y: 0, z: 0 };
  const heightFn = (dir, footprint) => {
    p.x = dir[0]; p.y = dir[1]; p.z = dir[2];
    return terrainHeight(p, k, seed, radiusKm, false, climate, 0, false, false, footprint) * m;
  };
  return { R: m, heightFn, hmin: HMIN, hmax: HMAX, key: worldKey(profile) };
}
