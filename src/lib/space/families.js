// A family's number is reserved beyond the ordinary systems (at most
// 24 + 300). Neither a different pocket seed nor a newly discovered world
// may move a saved address. The last slot belongs to the named destination.
// The earlier ones use ordinary Expanse addresses and the ordinary flight.
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
export const FAMILY_REACH = 2600; // bounds all the generated planets and their moons
export const FAMILIES = Object.freeze([
  ['ember', 'marvel', 'E:2,-1', 801, 'K', 74, 5],
  ['brio', 'invincible', 'E:2,-1', 802, 'G', 196, 5],
  ['volt', 'transformers', 'E:2,-1', 803, 'F', 131, 4],
  ['vesper', 'middleearth', 'E:-2,1', 804, 'A', 113, 5],
  ['auryn', 'potter', 'E:-2,1', 805, 'K', 49, 5],
  // (Halcyon's named world was Earth, the travel world, which is home now: the system keeps its number, its star and
  // its inner worlds, so no saved address moves, and the slot Earth had is left empty: `count` is still the five
  // its planets are generated as, `slots` the four that are there)
  ['halcyon', null, 'E:1,2', 806, 'A', 503, 5],
  ['laurel', 'office', 'E:1,2', 807, 'G', 89, 5],
  ['maris', 'caribbean', 'E:1,2', 808, 'G', 184, 5],
  ['solano', 'breakingbad', 'E:1,2', 809, 'K', 17, 5],
  ['chorus', 'music', 'E:0,2', 810, 'G', 110, 5],
  ['twins', 'gaming', 'E:-2,-2', 811, 'K', 74, 5],
  ['schism', 'rickmorty', 'E:-3,0', 812, 'M', 9, 4],
].map(([sun, world, sector, i, spectral, salt, count]) => {
  const id = `${sector}:${i}`;
  const slots = ROMAN.slice(0, world ? count : count - 1).map((number, j) => Object.freeze({ id: j === count - 1 ? world : `${id}:${j}`, number }));
  return Object.freeze({ sun, world, sector, i, id, spectral, salt, count, slots: Object.freeze(slots) });
}));

const BY_PLACE = new Map();
for (const f of FAMILIES) {
  for (const id of [f.sun, f.id, ...f.slots.map((s) => s.id)]) BY_PLACE.set(id, f);
}
export function familyOf(id) {
  if (typeof id !== 'string') return null;
  const key = id.startsWith('e:') ? `E${id.slice(1)}` : id;
  if (BY_PLACE.has(key)) return BY_PLACE.get(key);
  // A moon's parent planet is one segment up. An unused planet slot is
  // never mistaken for a moon or the world's public address.
  if (key.startsWith('E:') && key.split(':').length === 5) return BY_PLACE.get(key.slice(0, key.lastIndexOf(':'))) ?? null;
  return null;
}

// The worker sends a dense list. A family's permanent system number is
// independent of how many ordinary systems this seed put before it.
export function systemAtNumber(sector, i) {
  const rows = sector?.systems;
  if (i >= 801 && i <= 812) return rows?.find((s) => s.i === i);
  const row = rows?.[i];
  return row?.host ? undefined : row;
}
