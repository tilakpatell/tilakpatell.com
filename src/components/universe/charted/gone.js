// What the nav map no longer names: a generated place that is gone for this
// visitor. A star blown by Rick's beam (cataclysm/suns.js), a world broken
// (cataclysm/cosmos.js's record, `mode` 'gone') or one in a system whose star
// is gone, and a place the Maw has torn up (../mawEats.js; a thing, a rogue
// or a wonder too, but a station or a nebula) are drawn nowhere
// in the map, so the chart drops them too (./sceneChart.js's `isGone`). Asked by
// id, so a place is known gone without its system's row at hand. Pure.
//
//   goneRow({ sun, record, eaten }) → (row) → whether it is gone: sun(id) → the
//     star's record (`mode` 'gone' when blown) or null; record(id) → a world's
//     record or null; eaten(at) → whether the Maw has torn up that point. Any
//     left out asks nothing. A row whose id is no generated place's (a hand-made
//     place) is never gone, nor a station or a nebula; a thing, a list's row, a
//     wonder or a gargantuan is gone only where the Maw has eaten.

import { parseSpaceId } from '../../../lib/space/address';
import { STATION_BASE } from '../../expanse/shared/gen';

const GONE = 'gone';

export function goneRow({ sun = null, record = null, eaten = null } = {}) {
  const sunGone = (id) => sun?.(id)?.mode === GONE;
  const worldGone = (id) => record?.(id)?.mode === GONE;
  const eatenAt = (row) => Array.isArray(row.at) && Boolean(eaten?.(row.at));
  return (row) => {
    const p = parseSpaceId(row?.id);
    if (!p) return false;
    // (a thing, a list's row, a wonder or a gargantuan the Maw has torn up: not its stations, nor a nebula's cloud)
    if (p.wonder !== undefined) return p.wonder < STATION_BASE && row.kind !== 'nebula' && eatenAt(row);
    if (p.system === undefined) return false;
    // (the ids from the key the parse already made: spaceId(cell, …)'s
    // strings, without building each again for every row of every sweep)
    const sunId = `${p.key}:${p.system}`;
    if (sunGone(sunId)) return true;
    if (p.planet !== undefined) {
      const worldId = `${sunId}:${p.planet}`;
      if (worldGone(worldId)) return true;
      if (p.moon !== undefined && worldGone(`${worldId}:${p.moon}`)) return true;
    }
    return eatenAt(row);
  };
}
