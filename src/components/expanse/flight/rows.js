// A generated planet's or moon's row, as the flight's tables read it, from
// the generator's own rows. Light on purpose: the universe reads these
// through the flight's face (../shared/flight.js) on its own page, so this
// file carries no generator, noise or table with it. ./planets.js reads the
// same rows from a typed id.
//
// Pure: imports nothing.
//
//   systemRowOf(system) → { faction, traffic, hazard }: who holds it, how busy, how dangerous
//   rowOf(planet, system) → { id (lower case), name, type, seed, radius, moons, rings, system }
//   moonRowOf(planet, systemRow, k) → the row of a planet's k-th moon (its moonList's), or null:
//     { id, name, type, seed, radius, system, parent }

export const systemRowOf = (s) => ({ faction: s.faction ? { id: s.faction.id } : null, traffic: s.traffic, hazard: s.hazard ?? null });

// a planet and its system as plain data: what the tables read, and no more
export const rowOf = (p, s) => ({
  id: p.id.toLowerCase(),
  name: p.name,
  type: p.type,
  seed: String(p.seed),
  radius: p.radius,
  moons: typeof p.moons === 'number' ? p.moons : (p.moons?.length ?? 0),
  rings: Boolean(p.rings),
  system: systemRowOf(s),
});

export function moonRowOf(p, system, k) {
  const m = p.moonList?.[k];
  if (!m) return null;
  return { id: `${p.id.toLowerCase()}:${k}`, name: m.name, type: m.type, seed: String(m.seed), radius: m.radius, system, parent: p.id.toLowerCase() };
}
