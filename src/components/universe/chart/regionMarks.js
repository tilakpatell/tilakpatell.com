// The Expanse's regions round the ship, as names on the chart: each
// generated region (lib/space/regions.js, as ../regionOf.js has it) within
// RING regions of the ship's, named over its middle, in its kind's colour,
// from the neighbourhood level out (the universe level too: they're what
// the endless space is called). Not the Core's, nor a neighbourhood's
// (those have names of their own: marks.js). Pure, tested.
//
// regionMarks(ship) → [Mark]: { id: 'area:R:rx,rz', kind: 'area', name, at, priority, color, levels, shape, pickable: false }

import { REGION_SIZE, generatedRegion, regionBlock } from '../../../lib/space/regions';
import { KIND_COLOURS } from '../../../lib/space/gas';
import { SECTOR, sectorAt } from '../../../lib/space/address';
import { neighbourhoodInSector } from '../neighbourhoods';

export const RING = 2;
const LEVELS = Object.freeze(['neighbourhood', 'universe']);
// (the kinds' colours are the gas's, lib/space/gas.js: the sky wears the ones the chart does)
export const AREA_COLOURS = KIND_COLOURS;

export function regionMarks(ship) {
  if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) return [];
  const [bx, bz] = regionBlock(sectorAt(ship.x, 0, ship.z));
  const out = [];
  for (let dz = -RING; dz <= RING; dz++)
    for (let dx = -RING; dx <= RING; dx++) {
      const rx = bx + dx;
      const rz = bz + dz;
      // (its middle sector, and what's there: a generated region's, or none)
      const mid = [rx * REGION_SIZE + 1, 0, rz * REGION_SIZE + 1];
      // (as regionOf.js has it, without the market behind it: the chart loads on every page)
      if ((!mid[0] && !mid[2]) || neighbourhoodInSector(mid)) continue;
      const r = generatedRegion(mid);
      out.push(Object.freeze({ id: `area:${r.id}`, kind: 'area', name: r.name, at: [mid[0] * SECTOR, 0, mid[2] * SECTOR], priority: 72, color: AREA_COLOURS[r.kind] ?? '#9fd8ff', levels: LEVELS, shape: 'dot', pickable: false }));
    }
  return out;
}
