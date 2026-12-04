// The Expanse's major areas, as names on the chart. Only those: the Expanse
// goes on for ever, and a name on every stretch of it made the chart a page
// of titles. lib/space/regions.js names one region in each block of
// MAJOR.block regions a side (the one that stands out most), and from
// further out one of each four blocks, then one of each four of those, so
// however far the chart pulls out there are only ever a few names in sight,
// each a place: a reef, a graveyard, a forge. Not the Core's nor a
// neighbourhood's (those have names of their own: marks.js), and none close
// in, where a region is wider than the chart. Pure, tested.
//
// A name opens its neighbourhood on the chart, at a range that shows its
// star systems. Its floor is the layer the chart is already looking at.
//
// AREAS → { most (names across the stage's middle, at most), span (how many
//   ranges across that middle is), from (the range the chart names them
//   from: closer in, a region fills the stage) }
// AREA_COLOURS: a kind's colour
// areaSpan(range) → how many major blocks a side each name stands for (a power of two)
// areaMarks(view) → [Mark]: { id: 'area:R:rx,rz', kind: 'area', name, at,
//   priority, color, levels, shape, reach, pickable: false }, the same areas
//   wherever the chart is dragged; none closer in than AREAS.from

import { MAJOR, REGION_SIZE, generatedRegion, majorOf } from '../../../lib/space/regions';
import { SECTOR } from '../../../lib/space/address';
import { neighbourhoodInSector } from '../neighbourhoods';
import { CAMERA } from './camera';
import { CHART } from './projection';

export const AREAS = Object.freeze({ most: 4, span: 5, from: 150000 });
export const AREA_COLOURS = Object.freeze({ deep: '#8a93b8', ice: '#bfe6ff', reef: '#c08cff', grave: '#b8a98a', cradle: '#ffd38a', haven: '#ff8a7a', forge: '#ffb45a' });
const SIDE = REGION_SIZE * SECTOR; // (a region, in map units)
const BLOCK = MAJOR.block * SIDE; // (the block a major area stands for)
const LEVELS = Object.freeze(['neighbourhood', 'universe']);

export function areaSpan(range) {
  // (the stage's middle is about AREAS.span ranges across; `most` names across that, and the same lattice on out to the dark)
  const blocks = (AREAS.span * range) / BLOCK;
  return 2 ** Math.max(0, Math.ceil(Math.log2(blocks / AREAS.most)));
}

export function areaView(view, [x, , z]) {
  return { ...view, focus: [x, view.focus[1], z], range: CHART.range.open, follow: false };
}

export function areaMarks(view) {
  if (!view || !(view.range >= AREAS.from) || !Array.isArray(view.focus)) return [];
  const span = areaSpan(view.range);
  const step = span * BLOCK;
  const [fx, , fz] = view.focus;
  if (!Number.isFinite(fx) || !Number.isFinite(fz)) return [];
  const reach = CAMERA.show * view.range;
  const out = [];
  // (the lattice is the world's, not the focus's: a block's corner is its lowest sector's edge)
  const edge = SECTOR / 2;
  const i0 = Math.floor((fx - reach + edge) / step);
  const i1 = Math.floor((fx + reach + edge) / step);
  const j0 = Math.floor((fz - reach + edge) / step);
  const j1 = Math.floor((fz + reach + edge) / step);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const [rx, rz] = majorOf(span, i, j);
      // (its middle sector, and what's there: the Core's and a neighbourhood's have names of their own)
      const mid = [rx * REGION_SIZE + 1, 0, rz * REGION_SIZE + 1];
      if ((!rx && !rz) || neighbourhoodInSector(mid)) continue;
      const r = generatedRegion(mid);
      if (!r.name) continue;
      out.push({ id: `area:${r.id}`, kind: 'area', name: r.name, at: [mid[0] * SECTOR, 0, mid[2] * SECTOR], priority: 72, color: AREA_COLOURS[r.kind] ?? '#9fd8ff', levels: LEVELS, shape: 'dot', reach: SIDE / 2, pickable: false });
    }
  return out;
}
