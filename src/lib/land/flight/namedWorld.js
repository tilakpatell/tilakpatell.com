// A named world's own Astra object, made from its base world and its row: pure, so the site (./namedSpec.js's
// namedWorldOf) and the photoreal judge's host (scripts/astra-judge/host.js) make the same world, each over its
// own copy of Astra. Imports nothing but the style table.
//
//   namedOver(row, base) → the world: the base's own object underneath (what Astra moves on it, its place and its
//     star's, is read through), the style's colours, air and ground rules over it (./worldStyles.js), then the
//     row's own `astra`, which is the last word; its id `n1:<id>`

import { styleOf } from './worldStyles.js';

export function namedOver(row, base) {
  const styled = styleOf(row, base);
  const world = Object.assign(Object.create(base), styled?.astra, row.astra, { id: `n1:${row.id}`, named: row.id, base: row.base });
  if (styled?.astra.world || row.astra.world) world.world = { ...base.world, ...styled?.astra.world, ...row.astra.world };
  if (styled?.materials) world.materials = styled.materials;
  return world;
}
