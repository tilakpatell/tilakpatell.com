// The orbit map's size by quality tier, on its own so a page can ask for a
// map (./orbitMaps.js) without loading the bake (./orbitMap.js) and with it
// the field, the noise and the planet tables: the bake only ever runs in its
// worker. The universe's draw budget (its planetMap) is the same table,
// pinned to the same literal by both sides' tests.
//
// High and Ultra first display a 512 × 256 preview, then a native 2K
// map when the world exceeds galaxy/bodies.js's FINE_PX. The separate
// close view uses 4096 × 2048 outside the normal cache (orbitMaps.js).
// Low and Mid bake once, at their own size.
//
// Pure: imports nothing.
//
//   ORBIT_MAP_SIZE[tier] → [width, height]; ORBIT_MAP_FIRST[tier] → [width, height] | undefined
//   orbitMapSize(tier, { first }) → { width, height } (mid's when unknown; with first, the
//     tier's first map, or its own where it has none)
//   hasFirstMap(tier) → whether the tier wears a first map before its own

export const ORBIT_MAP_SIZE = { low: [256, 128], mid: [256, 128], high: [2048, 1024], ultra: [2048, 1024] };
export const ORBIT_MAP_FIRST = { high: [512, 256], ultra: [512, 256] };
export const hasFirstMap = (tier) => Object.hasOwn(ORBIT_MAP_FIRST, tier);
export const orbitMapSize = (tier, { first = false } = {}) => {
  const [width, height] = (first && hasFirstMap(tier) ? ORBIT_MAP_FIRST[tier] : ORBIT_MAP_SIZE[tier]) ?? ORBIT_MAP_SIZE.mid;
  return { width, height };
};
