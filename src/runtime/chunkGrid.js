// The bookkeeping for a world built in square cells around the player: which
// cells to ask for next (nearest first, ties toward where the player is
// heading), how many may be in flight at once, which loaded cells have gone
// far enough to let go of (hysteresis), and a generation so stale arrivals are
// refused. Pure: the caller builds and frees the cells.

const keyOf = (cx, cz) => `${cx},${cz}`;

const parse = (key) => {
  const i = key.indexOf(',');
  return [Number(key.slice(0, i)), Number(key.slice(i + 1))];
};

const ordering = (r, heading) => {
  const [hx, hz] = heading || [0, 0];
  const list = [];
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dz * dz;
      const align = !heading ? 0 : d2 === 0 ? Infinity : (dx * hx + dz * hz) / Math.hypot(dx, dz);
      list.push([dx, dz, d2, align]);
    }
  }
  list.sort((a, b) => a[2] - b[2] || b[3] - a[3] || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  return list;
};

// Shared lifecycle core for 2D (createChunkGrid) and 3D (./chunkGrid3.js).
export function createChunkGridBase({ cellOf, within, cellsFor, coordsOf }, { size, radius, inFlight = 8, hysteresis = 1 }) {
  const cache = new Map();
  let centre = null;
  const inRange = (key, r) => Boolean(centre) && within(key, centre, r);

  const grid = {
    loaded: new Set(),
    flying: new Map(),
    gen: 0,
    radius,
    size,

    cellOf(...coords) {
      return cellOf(grid.size, ...coords);
    },

    cells(...args) {
      const last = args[args.length - 1];
      const hasOpts = last !== null && typeof last === 'object';
      const { radius: r = grid.radius, heading = null } = hasOpts ? last : {};
      const coords = hasOpts ? args.slice(0, -1) : args;
      const cell = grid.cellOf(...coords);
      return cellsFor(cache, cell, r, heading);
    },

    update(req) {
      const { heading = null, radius: r } = req;
      if (r !== undefined) grid.radius = r;
      const coords = coordsOf(req);
      centre = grid.cellOf(...coords);
      const cancel = [];
      for (const key of grid.flying.keys()) if (!inRange(key, grid.radius)) cancel.push(key);
      for (const key of cancel) grid.flying.delete(key);
      const drop = [];
      for (const key of grid.loaded) if (!inRange(key, grid.radius + hysteresis)) drop.push(key);
      for (const key of drop) grid.loaded.delete(key);
      const ask = [];
      const room = Math.max(0, inFlight - grid.flying.size);
      if (room > 0) {
        for (const key of grid.cells(...coords, { heading })) {
          if (grid.loaded.has(key) || grid.flying.has(key)) continue;
          ask.push(key);
          if (ask.length >= room) break;
        }
      }
      return { ask, drop, cancel };
    },

    began(key, gen = grid.gen) {
      grid.flying.set(key, gen);
    },

    done(key, gen) {
      const ours = grid.flying.get(key) === gen;
      if (ours && gen === grid.gen && inRange(key, grid.radius)) {
        grid.flying.delete(key);
        grid.loaded.add(key);
        return true;
      }
      if (ours) grid.flying.delete(key);
      return false;
    },

    failed(key, gen) {
      if (gen === undefined || grid.flying.get(key) === gen) grid.flying.delete(key);
    },

    unload(key) {
      grid.loaded.delete(key);
    },

    reset(gen = grid.gen + 1) {
      const drop = [...grid.loaded];
      const cancel = [...grid.flying.keys()];
      grid.loaded.clear();
      grid.flying.clear();
      grid.gen = gen;
      return { drop, cancel };
    },
  };
  return grid;
}

const OPS_2D = {
  cellOf: (size, x, z) => [Math.floor(x / size), Math.floor(z / size)],
  coordsOf: ({ x, z }) => [x, z],
  within(key, centre, r) {
    const [x, z] = parse(key);
    return Math.max(Math.abs(x - centre[0]), Math.abs(z - centre[1])) <= r;
  },
  cellsFor(cache, [cx, cz], r, heading) {
    const id = `${cx},${cz},${r},${heading ? `${heading[0]},${heading[1]}` : '-'}`;
    let keys = cache.get(id);
    if (keys) return keys;
    keys = ordering(r, heading).map(([dx, dz]) => keyOf(cx + dx, cz + dz));
    if (cache.size >= 64) cache.clear();
    cache.set(id, keys);
    return keys;
  },
};

export function createChunkGrid(opts) {
  return createChunkGridBase(OPS_2D, opts);
}
