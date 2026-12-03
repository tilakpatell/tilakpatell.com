// The Expanse's regions across the whole stage, for the nav map pulled far
// out: regionMarks.js names the regions round the ship (two regions each
// way), which from four hundred sectors off is one small knot of names in
// the middle of nothing. So past its reach the chart names the regions it
// can see, on a lattice of them that coarsens as it pulls out (every
// region, every second, every fourth…): few enough to read, each standing
// for the stretch of space round it, washed in its kind's colour as wide as
// that stretch. The same regions the ship's own ring names (their ids are
// regionMarks.js's, so one is never on the chart twice), the same every
// time. Pure, tested.
//
// FAR → { most (names across the stage's middle, at most), span (how many
//   ranges across that middle is), from (the range past which the chart asks
//   for them: closer in, the ship's own ring is all there is to see) }
// farStride(range) → how many regions apart the named ones are (a power of two)
// farRegionMarks(view, have) → [Mark]: { id: 'area:R:rx,rz', kind: 'area',
//   name, at, priority, color, levels, shape, reach, pickable: false }; none
//   closer in than FAR.from; `have` the ids already on the chart, left out

import { REGION_SIZE, generatedRegion } from '../../../lib/space/regions';
import { SECTOR } from '../../../lib/space/address';
import { neighbourhoodInSector } from '../neighbourhoods';
import { CAMERA } from './camera';
import { AREA_COLOURS } from './regionMarks';

export const FAR = Object.freeze({ most: 9, span: 5, from: 900000 });
const SIDE = REGION_SIZE * SECTOR; // (a region, in map units)
const LEVELS = Object.freeze(['universe']);

export function farStride(range) {
  // (the stage's middle is about FAR.span ranges across; `most` names across that, and the same lattice on out to the dark)
  const regions = (FAR.span * range) / SIDE;
  return 2 ** Math.max(0, Math.ceil(Math.log2(regions / FAR.most)));
}

export function farRegionMarks(view, have = null) {
  if (!view || !(view.range >= FAR.from)) return [];
  const stride = farStride(view.range);
  const step = stride * SIDE;
  const [fx, , fz] = view.focus;
  const reach = CAMERA.show * view.range;
  const out = [];
  // (the lattice is the world's, not the focus's: the same regions are named wherever the chart is dragged)
  const i0 = Math.ceil((fx - reach) / step);
  const i1 = Math.floor((fx + reach) / step);
  const j0 = Math.ceil((fz - reach) / step);
  const j1 = Math.floor((fz + reach) / step);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const rx = i * stride;
      const rz = j * stride;
      // (its middle sector, as regionMarks.js has it: the Core's and a neighbourhood's have names of their own)
      const mid = [rx * REGION_SIZE + 1, 0, rz * REGION_SIZE + 1];
      if ((!rx && !rz) || neighbourhoodInSector(mid)) continue;
      const r = generatedRegion(mid);
      const id = `area:${r.id}`;
      if (have?.has(id)) continue;
      out.push({ id, kind: 'area', name: r.name, at: [mid[0] * SECTOR, 0, mid[2] * SECTOR], priority: 72, color: AREA_COLOURS[r.kind] ?? '#9fd8ff', levels: LEVELS, shape: 'dot', reach: step / 2, pickable: false });
    }
  return out;
}
