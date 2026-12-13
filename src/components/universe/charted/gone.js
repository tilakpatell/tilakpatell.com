// What the nav map no longer names: a generated place that is gone for this
// visitor. A star blown by Rick's beam (cataclysm/suns.js), a world broken
// (cataclysm/cosmos.js's record, `mode` 'gone') or one in a system whose star
// is gone, and a place the Maw has torn up (../mawEats.js) are drawn nowhere
// in the map, so the chart drops them too (./sceneChart.js's `isGone`). Asked by
// id, so a place is known gone without its system's row at hand. Pure.
//
//   goneRow({ sun, record, eaten }) → (row) → whether it is gone: sun(id) → the
//     star's record (`mode` 'gone' when blown) or null; record(id) → a world's
//     record or null; eaten(at) → whether the Maw has torn up that point. Any
//     left out asks nothing. A row whose id names no system (a hand-made place,
//     a wonder) is never gone.

import { parseSpaceId, spaceId } from '../../../lib/space/address';

const GONE = 'gone';

export function goneRow({ sun = null, record = null, eaten = null } = {}) {
  const sunGone = (id) => sun?.(id)?.mode === GONE;
  const worldGone = (id) => record?.(id)?.mode === GONE;
  return (row) => {
    const p = parseSpaceId(row?.id);
    if (!p || p.system === undefined) return false;
    const cell = [p.sx, p.sy, p.sz];
    if (sunGone(spaceId(cell, p.system))) return true;
    if (p.planet !== undefined) {
      if (worldGone(spaceId(cell, p.system, p.planet))) return true;
      if (p.moon !== undefined && worldGone(spaceId(cell, p.system, p.planet, p.moon))) return true;
    }
    return Array.isArray(row.at) && Boolean(eaten?.(row.at));
  };
}
