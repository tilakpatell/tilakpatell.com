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
//   ROW_TYPES → the types a row may have: lib/space/variety.js's families and the moons' two
//     (worldTables.js's MOON_FAMILY), by name, so this file stays light; rows.test.js holds
//     the two equal
//   isRow(row) → whether a row kept from elsewhere (the history's state: a reload, Back, a
//     link from before a deploy, one edited by hand) has the shape the tables read: id, name
//     and type strings, a type of ROW_TYPES, a seed of digits, a system object, and a radius
//     finite and over 0 on a planet's (a moon's may have none)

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

export const ROW_TYPES = new Set(['lava', 'rock', 'desert', 'forest', 'ocean', 'ice', 'gas', 'ringed', 'rocky', 'icy']);

const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const sized = (r) => typeof r === 'number' && Number.isFinite(r) && r > 0;

export function isRow(row) {
  if (!plain(row) || !plain(row.system)) return false;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.type !== 'string' || !ROW_TYPES.has(row.type)) return false;
  if (typeof row.seed !== 'string' || !/^\d+$/.test(row.seed)) return false;
  // (a moon's row may have no radius: its ground is 15 km whatever it is)
  if (typeof row.parent === 'string') return row.radius === undefined || sized(row.radius);
  return (row.parent === undefined || row.parent === null) && sized(row.radius);
}
