// The Expanse's regions: past the Core and the hand-made neighbourhoods,
// space falls into regions of 3 × 3 sectors (on the level, every height
// alike), each of a kind with a character of its own and a name, the same
// every time, forever. Pure numbers, no world's: the universe's regionOf
// (components/universe/regionOf.js) puts the Core and the neighbourhoods
// first, and the market (its areas.js) reads what a region holds.
//
// The kinds (their ids are the market's: universe/market/areas.js's AREAS):
//   ice     the Rime: frozen worlds and comets
//   reef    a nebula reef: gas and glowing cloud
//   grave   a ship graveyard: old wrecks, old wars
//   haven   a pirate haven: lawless, dangerous, rich in what's taken
//   cradle  a star nursery: young suns being born
//   deep    the Quiet: almost nothing, and what there is, rare
//   forge   a Dyson forge: someone's industry, the richest and rarest
//
// REGION_SIZE (sectors a side), REGION_KINDS ({ id, noun, weight, danger, richness })
// regionBlock([sx, sy, sz]) → [rx, rz], the region a sector is in
// generatedRegion([sx, sy, sz]) → { id: 'R:rx,rz', kind, name, danger, richness }
//   danger and richness 0 … 1: the kind's own, more the further out, and a little of its own
// regionRand(rx, rz, salt) → 0 … 1, a region's own number for a salt (gas.js draws its gas from these)

export const REGION_SIZE = 3;

export const REGION_KINDS = Object.freeze([
  Object.freeze({ id: 'deep', noun: 'Quiet', weight: 3, danger: 0.1, richness: 0.2 }),
  Object.freeze({ id: 'ice', noun: 'Rime', weight: 2, danger: 0.2, richness: 0.3 }),
  Object.freeze({ id: 'reef', noun: 'Reef', weight: 2, danger: 0.2, richness: 0.35 }),
  Object.freeze({ id: 'grave', noun: 'Graveyard', weight: 1.5, danger: 0.35, richness: 0.4 }),
  Object.freeze({ id: 'cradle', noun: 'Nursery', weight: 1.5, danger: 0.2, richness: 0.45 }),
  Object.freeze({ id: 'haven', noun: 'Haven', weight: 1, danger: 0.55, richness: 0.35 }),
  Object.freeze({ id: 'forge', noun: 'Forge', weight: 0.6, danger: 0.3, richness: 0.6 }),
]);
const TOTAL = REGION_KINDS.reduce((s, k) => s + k.weight, 0);

// a region's own numbers, 0 … 1, from where it is (an integer hash: the same everywhere, every time)
export function regionRand(rx, rz, salt) {
  let h = (Math.imul(rx | 0, 0x27d4eb2d) ^ Math.imul(rz | 0, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const rand = regionRand;

export const regionBlock = ([sx, , sz]) => [Math.floor(sx / REGION_SIZE), Math.floor(sz / REGION_SIZE)];

// its name: a word made of two or three syllables, then what it is
const FIRST = ['Var', 'Kes', 'Ol', 'Thra', 'Mir', 'Ash', 'Bel', 'Cor', 'Dun', 'Eld', 'Fen', 'Gal', 'Hol', 'Ith', 'Jor', 'Kal', 'Lur', 'Mor', 'Nym', 'Os', 'Pell', 'Quo', 'Rhy', 'Sel', 'Tor', 'Ul', 'Vey', 'Wyr', 'Xan', 'Yr', 'Zeph'];
const MID = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ar', 'en', 'is', 'or'];
const LAST = ['n', 'th', 'ra', 'x', 'sk', 'ne', 'mar', 'dor', 'lis', 'vane', 'tch', 'rn'];
function nameOf(rx, rz, noun) {
  const pick = (list, salt) => list[Math.floor(rand(rx, rz, salt) * list.length)];
  const word = pick(FIRST, 11) + (rand(rx, rz, 12) < 0.55 ? pick(MID, 13) : '') + pick(LAST, 14);
  return `The ${word} ${noun}`;
}

export function generatedRegion(sector) {
  const [rx, rz] = regionBlock(sector);
  let roll = rand(rx, rz, 1) * TOTAL;
  let kind = REGION_KINDS[REGION_KINDS.length - 1];
  for (const k of REGION_KINDS) {
    if (roll < k.weight) {
      kind = k;
      break;
    }
    roll -= k.weight;
  }
  // further out, wilder and richer (the Chebyshev distance in regions, slowly)
  const out = Math.max(Math.abs(rx), Math.abs(rz));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const danger = clamp(kind.danger + out / 40 + (rand(rx, rz, 2) - 0.5) * 0.2);
  const richness = clamp(kind.richness + out / 50 + (rand(rx, rz, 3) - 0.5) * 0.2);
  return { id: `R:${rx},${rz}`, kind: kind.id, name: nameOf(rx, rz, kind.noun), danger, richness };
}
