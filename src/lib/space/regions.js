// The Expanse's regions: past the Core and the hand-made neighbourhoods,
// space falls into regions of 3 × 3 sectors (on the level, every height
// alike), each of a kind with a character of its own, the same every time,
// forever. Most have no name: the universe goes on without end, and a title
// on every stretch of it is a page of words nobody reads. Only a major area
// is named: the one region that stands out most in each block of MAJOR.block
// regions a side (18 sectors: a reef, a graveyard or a forge before another
// stretch of the Quiet), so a name is rare enough to be a place. Pure
// numbers, no world's: the universe's regionOf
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
// REGION_SIZE (sectors a side), REGION_KINDS ({ id, noun, note, weight, danger, richness })
//   (note: how much a kind stands out, which says whose name a block carries)
// MAJOR → { block (regions a side of the block a major area stands for) }
// regionBlock([sx, sy, sz]) → [rx, rz], the region a sector is in
// generatedRegion([sx, sy, sz]) → { id: 'R:rx,rz', kind, danger, richness, name? }
//   danger and richness 0 … 1: the kind's own, more the further out, and a little of its own;
//   name only for a major area ('The Dunara Graveyard'), the same every time
// majorOf(span, i, j) → [rx, rz], the major area that stands for the block of span × span
//   major blocks at (i, j) on that span's own lattice (span a power of two: 1 a block's own,
//   2 the one of its four that the chart names from further out, and so on), the same every time
// isMajor(rx, rz) → whether that region is its block's major area
// regionRand(rx, rz, salt) → 0 … 1, a region's own number for a salt (gas.js draws its gas from these)

export const REGION_SIZE = 3;

export const REGION_KINDS = Object.freeze([
  Object.freeze({ id: 'deep', noun: 'Quiet', note: 0.4, weight: 3, danger: 0.1, richness: 0.2 }),
  Object.freeze({ id: 'ice', noun: 'Rime', note: 1, weight: 2, danger: 0.2, richness: 0.3 }),
  Object.freeze({ id: 'reef', noun: 'Reef', note: 1.5, weight: 2, danger: 0.2, richness: 0.35 }),
  Object.freeze({ id: 'grave', noun: 'Graveyard', note: 2, weight: 1.5, danger: 0.35, richness: 0.4 }),
  Object.freeze({ id: 'cradle', noun: 'Nursery', note: 2, weight: 1.5, danger: 0.2, richness: 0.45 }),
  Object.freeze({ id: 'haven', noun: 'Haven', note: 2.5, weight: 1, danger: 0.55, richness: 0.35 }),
  Object.freeze({ id: 'forge', noun: 'Forge', note: 3, weight: 0.6, danger: 0.3, richness: 0.6 }),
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

// a major area's name: a word made of two or three syllables, then what it is
const FIRST = ['Var', 'Kes', 'Ol', 'Thra', 'Mir', 'Ash', 'Bel', 'Cor', 'Dun', 'Eld', 'Fen', 'Gal', 'Hol', 'Ith', 'Jor', 'Kal', 'Lur', 'Mor', 'Nym', 'Os', 'Pell', 'Quo', 'Rhy', 'Sel', 'Tor', 'Ul', 'Vey', 'Wyr', 'Xan', 'Yr', 'Zeph'];
const MID = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ar', 'en', 'is', 'or'];
const LAST = ['n', 'th', 'ra', 'x', 'sk', 'ne', 'mar', 'dor', 'lis', 'vane', 'tch', 'rn'];
function nameOf(rx, rz, noun) {
  const pick = (list, salt) => list[Math.floor(rand(rx, rz, salt) * list.length)];
  const word = pick(FIRST, 11) + (rand(rx, rz, 12) < 0.55 ? pick(MID, 13) : '') + pick(LAST, 14);
  return `The ${word} ${noun}`;
}

function kindOf(rx, rz) {
  let roll = rand(rx, rz, 1) * TOTAL;
  for (const k of REGION_KINDS) {
    if (roll < k.weight) return k;
    roll -= k.weight;
  }
  return REGION_KINDS[REGION_KINDS.length - 1];
}

// The major areas: space in blocks of MAJOR.block regions a side, and in each
// the one region that stands out most (a roll of its own, weighed by its
// kind's note) carries a name. From further out the chart names fewer still: of each
// four blocks one, of each four of those one, picked by a roll of the bigger
// block's own, so what is named from far off is still named close in.
export const MAJOR = Object.freeze({ block: 6 });
// (a roll to the power of one over the note: the chance a region is its block's
// is in step with its note, so a forge is named over seven times as readily as
// a stretch of the Quiet, and the Quiet still has a name now and then)
const standing = (rx, rz) => rand(rx, rz, 21) ** (1 / kindOf(rx, rz).note);
const capitals = new Map(); // (a block's is asked for every time a sector in it is: kept, a few thousand at most)
function capital(bx, bz) {
  const key = `${bx},${bz}`;
  const had = capitals.get(key);
  if (had) return had;
  let best = null;
  for (let dz = 0; dz < MAJOR.block; dz++)
    for (let dx = 0; dx < MAJOR.block; dx++) {
      const rx = bx * MAJOR.block + dx;
      const rz = bz * MAJOR.block + dz;
      const s = standing(rx, rz);
      if (!best || s > best.s) best = { rx, rz, s };
    }
  if (capitals.size >= 4096) capitals.clear();
  const at = Object.freeze([best.rx, best.rz]);
  capitals.set(key, at);
  return at;
}
export function majorOf(span, i, j) {
  let s = Number.isFinite(span) && span >= 1 ? 2 ** Math.floor(Math.log2(span)) : 1;
  let bx = Math.floor(i) * s;
  let bz = Math.floor(j) * s;
  // (down through the quarters, each time into the one a roll of this block's own picks)
  while (s > 1) {
    s /= 2;
    const q = Math.floor(rand(bx, bz, 30 + s) * 4);
    bx += (q & 1) * s;
    bz += (q >> 1) * s;
  }
  return capital(bx, bz);
}
export function isMajor(rx, rz) {
  const [cx, cz] = capital(Math.floor(rx / MAJOR.block), Math.floor(rz / MAJOR.block));
  return cx === rx && cz === rz;
}

export function generatedRegion(sector) {
  const [rx, rz] = regionBlock(sector);
  const kind = kindOf(rx, rz);
  // further out, wilder and richer (the Chebyshev distance in regions, slowly)
  const out = Math.max(Math.abs(rx), Math.abs(rz));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const danger = clamp(kind.danger + out / 40 + (rand(rx, rz, 2) - 0.5) * 0.2);
  const richness = clamp(kind.richness + out / 50 + (rand(rx, rz, 3) - 0.5) * 0.2);
  const region = { id: `R:${rx},${rz}`, kind: kind.id, danger, richness };
  // (only a major area has a name)
  if (isMajor(rx, rz)) region.name = nameOf(rx, rz, kind.noun);
  return region;
}
