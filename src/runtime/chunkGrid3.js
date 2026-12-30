// chunkGrid.js's bookkeeping in three dimensions, for a space built in cube
// cells round the player. Shares lifecycle management with ./chunkGrid.js.

import { createChunkGridBase } from './chunkGrid';

const keyOf = (cx, cy, cz) => `${cx},${cy},${cz}`;
const parse = (key) => key.split(',').map(Number);
const tenth = (v) => Math.round(v * 10) / 10;

const ordering = (r, heading) => {
  const [hx, hy, hz] = heading || [0, 0, 0];
  const list = [];
  for (let dz = -r; dz <= r; dz++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy + dz * dz;
        const align = !heading ? 0 : d2 === 0 ? Infinity : (dx * hx + dy * hy + dz * hz) / Math.sqrt(d2);
        list.push([dx, dy, dz, d2, align]);
      }
  list.sort((a, b) => a[3] - b[3] || b[4] - a[4] || a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return list;
};

const OPS_3D = {
  // (+ 0: a ship at -0 is in cell 0, not -0)
  cellOf: (size, x, y, z) => [Math.floor(x / size) + 0, Math.floor(y / size) + 0, Math.floor(z / size) + 0],
  coordsOf: ({ x, y, z }) => [x, y, z],
  within(key, centre, r) {
    const [x, y, z] = parse(key);
    return Math.max(Math.abs(x - centre[0]), Math.abs(y - centre[1]), Math.abs(z - centre[2])) <= r;
  },
  cellsFor(cache, [cx, cy, cz], r, heading) {
    const h = heading ? heading.map(tenth) : null;
    const id = `${cx},${cy},${cz},${r},${h ? h.join(',') : '-'}`;
    let keys = cache.get(id);
    if (keys) return keys;
    keys = ordering(r, h).map(([dx, dy, dz]) => keyOf(cx + dx, cy + dy, cz + dz));
    if (cache.size >= 64) cache.clear();
    cache.set(id, keys);
    return keys;
  },
};

export function createChunkGrid3(opts) {
  return createChunkGridBase(OPS_3D, opts);
}
