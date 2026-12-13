// The orbit map's size by quality tier, on its own so a page can ask for a
// map (./orbitMaps.js) without loading the bake (./orbitMap.js) and with it
// the field, the noise and the planet tables: the bake only ever runs in its
// worker. The universe's draw budget (its planetMap) is the same table,
// pinned to the same literal by both sides' tests.
//
// High and Ultra wear 1,024 × 512 from orbit, so a world parked beside reads
// as ground and not as a blur. That is four times the texels of the 512 × 256
// they had, and four times the bake (about 1.9 s against 7.5 s a map on the
// container's one thread), so they first wear the map they had
// (ORBIT_MAP_FIRST), as quick as it ever was, and the big one comes after,
// only for a world that grows big on the screen (galaxy/bodies.js's FINE_PX).
// Low and Mid bake once, at their own size.
//
// Pure: imports nothing.
//
//   ORBIT_MAP_SIZE[tier] → [width, height]; ORBIT_MAP_FIRST[tier] → [width, height] | undefined
//   orbitMapSize(tier, { first }) → { width, height } (mid's when unknown; with first, the
//     tier's first map, or its own where it has none)
//   hasFirstMap(tier) → whether the tier wears a first map before its own

export const ORBIT_MAP_SIZE = { low: [256, 128], mid: [256, 128], high: [1024, 512], ultra: [1024, 512] };
export const ORBIT_MAP_FIRST = { high: [512, 256], ultra: [512, 256] };
export const hasFirstMap = (tier) => Object.hasOwn(ORBIT_MAP_FIRST, tier);
export const orbitMapSize = (tier, { first = false } = {}) => {
  const [width, height] = (first && hasFirstMap(tier) ? ORBIT_MAP_FIRST[tier] : ORBIT_MAP_SIZE[tier]) ?? ORBIT_MAP_SIZE.mid;
  return { width, height };
};
