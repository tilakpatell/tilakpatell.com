// The world Astra draws for a site row: one of Astra's own generated worlds
// of the same kind (its star, its orbit, its spin and frame kept), with the
// row's profile laid over it (lib/space/astra.js's astraOf: the seed, the
// size, the climate, the air). The same laying-over the side-by-side shots
// made in Astra's own page (scripts/orbit-planet-astra-side.mjs).
//
// Pure: plain objects; `lookup` is Astra's (vendor/astra/src/expedition.js).
//
//   BASES → the addresses looked through for a world of a kind
//   baseOf(k, lookup) → Astra's world of kind k, or one near it (a giant's 3 for a 4, else a wet 1)
//   worldOf(profile, base, name) → the world to draw

export const BASES = Array.from({ length: 54 }, (_, i) => `u1:mw:${Math.floor(i / 9)}:${i % 9}`);

export function baseOf(k, lookup) {
  const found = {};
  for (const id of BASES) {
    const o = lookup(id);
    if (o && !o.rings && found[o.k] === undefined) found[o.k] = o;
  }
  return found[k] ?? found[k === 4 ? 3 : 1] ?? null;
}

export function worldOf(profile, base, name) {
  const { regime, condensate, haze, column, jet, stellarLock, redistribution, storage, molarMass, radiusKm, massEarth, gravity, ...rest } = profile;
  return Object.assign(Object.create(Object.getPrototypeOf(base)), base, rest, {
    r: radiusKm,
    m: massEarth,
    g: gravity,
    er: radiusKm / 6371,
    rings: false,
    moons: [],
    name,
    world: { regime, condensate, haze, column, jet, stellarLock, redistribution, storage, molarMass },
  });
}
