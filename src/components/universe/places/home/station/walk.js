// Where a walker may stand in an owner’s station, his runner’s walkable(): in
// one of the rectangles its rooms and doorways leave to walk in, not where the
// station cuts a shape out of a room (its walkMask: a round wall, a well), and
// clear of every block on the walker’s own floor (a block stands on a floor,
// its y, and stops only a walker whose feet are within 1.5 m of it: a table
// on the deck above does not stop you on the one below). Pure.
//
//   walkable(x, z, feet, { walk: [[x0, x1, z0, z1]], blocks: [[x, y, z, r]], walkMask?(x, z) }) → boolean
//   SAME_FLOOR: metres between a block’s floor and the walker’s feet within which it stops them

export const SAME_FLOOR = 1.5;

export function walkable(x, z, feet, { walk = [], blocks = [], walkMask = null } = {}) {
  let ok = false;
  for (const r of walk)
    if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) {
      ok = true;
      break;
    }
  if (!ok || (walkMask && !walkMask(x, z))) return false;
  for (const b of blocks) {
    const dx = x - b[0],
      dz = z - b[2];
    if (dx * dx + dz * dz < b[3] * b[3] && Math.abs(feet - b[1]) < SAME_FLOOR) return false;
  }
  return true;
}
