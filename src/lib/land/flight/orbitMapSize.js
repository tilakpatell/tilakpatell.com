// The orbit map's size by quality tier, on its own so a page can ask for a
// map (./orbitMaps.js) without loading the bake (./orbitMap.js) and with it
// the field, the noise and the planet tables: the bake only ever runs in its
// worker. The universe's draw budget (its planetMap) is the same table,
// pinned to the same literal by both sides' tests.
//
// Pure: imports nothing.
//
//   ORBIT_MAP_SIZE[tier] → [width, height]; orbitMapSize(tier) → { width, height } (mid's when unknown)

export const ORBIT_MAP_SIZE = { low: [256, 128], mid: [256, 128], high: [512, 256], ultra: [512, 256] };
export const orbitMapSize = (tier) => {
  const [width, height] = ORBIT_MAP_SIZE[tier] ?? ORBIT_MAP_SIZE.mid;
  return { width, height };
};
