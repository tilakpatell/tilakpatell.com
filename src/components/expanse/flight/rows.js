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
//   rogueRowOf(row, type) → a rogue world's row from the lattice's (gen/things.js's thingRow, kind
//     'rogue'), its type its traits' (gen/catalogue.js's traitsOf(row).type, handed in, so this
//     file stays light), or null: { id (lower case, its wonder's), name, type, seed, radius (its
//     size), moons 0, rings false, system (no one's, quiet, safe), rogue: true }
//   ROW_TYPES → the types a row may have: lib/space/variety.js's families and the moons' two
//     (worldTables.js's MOON_FAMILY), by name, so this file stays light; rows.test.js holds
//     the two equal
//   isRow(row) → whether a row kept from elsewhere (the history's state: a reload, Back, a
//     link from before a deploy, one edited by hand) has the shape the tables read: id, name
//     and type strings, a type of ROW_TYPES, a seed of digits, a system object, and a radius
//     finite and over 0 on a planet's (a moon's may have none); `rogue: true` on a wonder's id,
//     and on no other

export const systemRowOf = (s) => ({ faction: s.faction ? { id: s.faction.id } : null, traffic: s.traffic, hazard: s.hazard ?? null });

// a planet and its system as plain data: what the tables read, and no more
export const rowOf = (p, s) => ({
  id: p.id.toLowerCase(),
  ...(p.address && { address: p.address, astra: p.astra }),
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
  return { id: `${p.id.toLowerCase()}:${k}`, ...(m.address && { address: m.address, astra: m.astra }), name: m.name, type: m.type, seed: String(m.seed), radius: m.radius, system, parent: p.id.toLowerCase() };
}

export const ROW_TYPES = new Set(['lava', 'rock', 'desert', 'forest', 'ocean', 'ice', 'gas', 'ringed', 'rocky', 'icy']);

// (alone between the stars: no one holds it, nothing passes, nothing lies in wait)
export function rogueRowOf(row, type) {
  if (row?.kind !== 'rogue' || typeof row.id !== 'string' || !ROW_TYPES.has(type)) return null;
  return { id: row.id.toLowerCase(), name: row.name, type, seed: String(row.seed), radius: row.size, moons: 0, rings: false, system: { faction: null, traffic: 0, hazard: null }, rogue: true };
}

const plain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const WONDER = /:w\d+$/i;
const sized = (r) => typeof r === 'number' && Number.isFinite(r) && r > 0;

export function isRow(row) {
  if (!plain(row) || !plain(row.system)) return false;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.type !== 'string' || !ROW_TYPES.has(row.type)) return false;
  if (typeof row.seed !== 'string' || !/^\d+$/.test(row.seed)) return false;
  if (WONDER.test(row.id) !== (row.rogue === true)) return false;
  // (a moon's row may have no radius: its ground is 15 km whatever it is)
  if (typeof row.parent === 'string') return row.radius === undefined || sized(row.radius);
  return (row.parent === undefined || row.parent === null) && sized(row.radius);
}
