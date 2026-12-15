// The keep-outs: what the generator, which fills every sector (the core
// too), leaves clear round the hand-made places. A place that stands still
// keeps a sphere. A world that goes round its star (universe/systems.js)
// keeps the band it sweeps: a ring, every point within `r` of its orbit's
// circle, level at the world's own height, so no generated thing is laid in
// the way of a world that comes round to it a day later. Pure (no three.js),
// so it runs in Node.
//
// A ring is where the world would be at any time, not where it is now: it is
// made from the world's laid place and its star (systemOf's `ring`), never
// from layout.js's live place, so the generator makes the same space in a
// worker, where nothing steps the worlds, as on the page, at any hour.
//
// HOME_KEEP: the radius kept clear round the origin
// KEEP_OUTS: [{ id, at, r, ring? }], home first, then the places, then the Rick and Morty pocket
//   (ids can repeat: PLACES has a planet 'home' and a planet 'rickmorty' beside the home sphere and the
//   pocket, so key rows by index, or by id plus `at`, never by id alone). `ring`, for a world that goes
//   round: its orbit's radius, level about `at` (its star, at the world's height); none: a sphere
// keepGap(k, at) → how far `at` is from what the row keeps clear (under nought: inside it): from the
//   sphere's edge, or from the band's
// keepOutsNear(sx, sy, sz, outs = KEEP_OUTS) → the rows whose sphere, or whose ring's whole disc, meets that sector's cube
// clearOfKeepOuts(at, extent, outs = KEEP_OUTS) → true when a body of that extent at `at` touches none

import { SECTOR, sectorCentre } from '../../../lib/space/address.js';
import { PLACES, SECTORS, SECTOR_RADIUS, SUN, mapSectorOf, systemOf } from '../../universe/shared/space';

export const HOME_KEEP = 8000;
// SUN_KEEP: the radius kept clear round the Sun, an orbit from home since the home system became the Solar
// System: as home's, which holds its corona (four of its radii) and its heat with room over
export const SUN_KEEP = 8000;

// A place keeps three of its own reaches clear, wherever it is (the Core,
// or a neighbourhood out in the Expanse: neighbourhoods.js); a station rides
// with its planet (a generated one), or goes round the home sun inside the
// home sphere (a hand-made one: its whole ring is a sliver of HOME_KEEP), and
// what sits inside the pocket is covered by the pocket's sphere.
const PLACE_KEEP = 3;
const POCKET_MARGIN = 4000;

// (a place's row: where it was laid, a copy; a world that goes round, its ring about its star)
function rowOf(p) {
  const sys = systemOf(p.id);
  const r = PLACE_KEEP * p.reach;
  if (sys?.round) return { id: p.id, at: [...sys.ring.centre], r, ring: sys.ring.r };
  return { id: p.id, at: [...(sys?.at ?? p.at)], r };
}

export const KEEP_OUTS = [
  { id: 'home', at: [0, 0, 0], r: HOME_KEEP },
  { id: 'sun', at: [...SUN.at], r: SUN_KEEP },
  ...PLACES.filter((p) => p.kind !== 'station' && mapSectorOf(...(systemOf(p.id)?.at ?? p.at)) === 'main').map(rowOf),
  {
    id: 'rickmorty',
    at: [...SECTORS.rickmorty.origin],
    r: SECTOR_RADIUS.rickmorty + POCKET_MARGIN,
  },
];

// how far a point is from the middle of what a row keeps: a sphere's centre, a ring's circle
const from = (k, at) => {
  const dx = at[0] - k.at[0];
  const dy = at[1] - k.at[1];
  const dz = at[2] - k.at[2];
  if (!k.ring) return Math.sqrt(dx * dx + dy * dy + dz * dz);
  const out = Math.sqrt(dx * dx + dz * dz) - k.ring;
  return Math.sqrt(out * out + dy * dy);
};

export const keepGap = (k, at) => from(k, at) - k.r;

// A sphere meets a cube when its centre is within r of the cube's nearest point (a ring's whole
// disc counts as its sphere: the rows a sector is handed may be more than touch it, never fewer).
export function keepOutsNear(sx, sy, sz, outs = KEEP_OUTS) {
  const c = sectorCentre(sx, sy, sz);
  const half = SECTOR / 2;
  return outs.filter((k) => {
    let d2 = 0;
    for (let i = 0; i < 3; i++) {
      const over = Math.abs(k.at[i] - c[i]) - half;
      if (over > 0) d2 += over * over;
    }
    const r = k.r + (k.ring ?? 0);
    return d2 <= r * r;
  });
}

export function clearOfKeepOuts(at, extent, outs = KEEP_OUTS) {
  for (let i = 0; i < outs.length; i++) {
    const k = outs[i];
    if (k.ring) {
      if (from(k, at) < k.r + extent) return false;
      continue;
    }
    const dx = at[0] - k.at[0];
    const dy = at[1] - k.at[1];
    const dz = at[2] - k.at[2];
    const min = k.r + extent;
    if (dx * dx + dy * dy + dz * dz < min * min) return false;
  }
  return true;
}
