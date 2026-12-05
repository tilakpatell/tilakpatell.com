// The free roam's ground made off the frame (roam.js's `remote`): a move is
// asked of a worker (ground.worker.js, through the runtime's pool), and what
// comes back is the grid, the mesh's geometry and the map's texels ready to
// be put in on one frame, with none of the sampling or painting on the
// frames between. Null where there are no workers (the roam then makes the
// ground over frames, as it did).
//
//   createGroundFar({ workers, site, ground, relief, grid, map, mapSize, shade })
//     → (centre) → Promise<{ grid, made: { geometry }, put() } | null>
//     (`map`: the ground map, lib/three/groundmap; `put` lays the new area in)

import { geometryFrom } from './ground';
import { siteSlice } from './groundJob';
import { areaAt } from './roam';
import { gridFrom } from './terrain';

const NAME = 'galaxy:ground';

export function createGroundFar({ workers, site, ground, relief = 0, grid: gridOpts = {}, map = null, mapSize = 512, shade = [] }) {
  // (nor with a map that can't be handed its texels)
  if (!workers || typeof Worker === 'undefined' || (map && !map.put)) return null;
  workers.define(NAME, () => new Worker(new URL('./ground.worker.js', import.meta.url), { type: 'module' }), { size: 1 });
  const spec = { site: siteSlice(site, ground), relief, grid: gridOpts, map: map ? { size: mapSize, heightSize: mapSize / 2 } : null, shade };
  // (the world and the tier's numbers: the worker keeps its maker by them)
  const world = `${site.id}|${relief}|${gridOpts.n}|${gridOpts.grow}|${mapSize}`;
  return async (centre) => {
    // (the spec each time, a few kilobytes: a worker made again has it too)
    const out = await workers.request(NAME, { key: 'ground', world, spec, centre }).catch(() => null);
    if (!out?.heights) return null;
    return {
      grid: gridFrom(out.heights, { ...gridOpts, centre }),
      made: { geometry: geometryFrom(out) },
      put: () => map?.put(areaAt(centre), out.texels, out.lifted),
    };
  };
}
