// Where a fall into one of the generated universe's black holes comes out:
// of the nearest other supermassive one, as the Maw's comes out in a
// friend's universe. Worked out from the universe's seed alone (which
// sectors hold a gargantuan, and its form), so no sector is made to ask.
// Pure (no React, DOM or three.js).
//
// farSide(universe, cube: [sx, sy, sz]) → { cube, id, sectors } | null: the
//   nearest sector other than `cube` that holds a black hole, within
//   FAR_RING sectors each way; its place's id (the sector's gargantuan,
//   w3); and how many sectors off it is. A sector's black hole can fail to
//   find room (gargantuans.js), so the caller resolves the id and has a way
//   back for when there's nothing there.

import { spaceId } from '../../lib/space/address.js';
import { gargantuanSectors } from '../expanse/shared/gen';

export const FAR_RING = 12;
const GARGANTUAN = 3; // (its number in a sector: gen/extras/index.js's w3)

export function farSide(universe, cube) {
  const same = (c) => c[0] === cube[0] && c[1] === cube[1] && c[2] === cube[2];
  const to = gargantuanSectors(universe, cube, { form: 'hole', n: 2, ring: FAR_RING }).find((c) => !same(c));
  if (!to) return null;
  return { cube: to, id: spaceId(to, { wonder: GARGANTUAN }), sectors: Math.round(Math.hypot(to[0] - cube[0], to[1] - cube[1], to[2] - cube[2])) };
}
