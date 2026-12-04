// The galaxy between the films' worlds: every system the official galaxy
// map lists (src/data/galaxy/atlas.json: StarWars.com's appendix to it, some
// 6,700, each by name in its own grid square, with its sector and region),
// and, where the map lists none (most of the Unknown Regions, the far edge of
// Wild Space), uncharted ones, a few to a square, seeded from it. So the whole
// disc can be flown, the Inner Rim and the Deep Core as much as the Outer Rim.
// Each has its own star or stars (a red dwarf, a pair, a hot blue giant: as
// common as they are in a galaxy, leaning to the region's), a planet whose
// look follows its star, and moons, seeded from its name and square, so it's
// the same on every visit and every machine. None is in the war, none has a
// mission or ground to land on: they're somewhere to go. Pure, tested.
//
// WILD_COUNTS: { [region id]: uncharted systems a grid square holds, where the atlas lists none }
// ATLAS_REGION: (col, row) → the region the atlas puts most of a square's systems in, or null (none listed)
// atlasKey(name) → a name as the atlas and systems.js are matched by (case, apostrophes, a trailing number)
// STAR_CLASSES: { [class]: { color, size, temp } } (temp: hot 1 … cold 0, which picks the planet)
// KNOWN_STARS: { [an atlas name]: [class, …] } the stars canon gives a few of the atlas's worlds
// KNOWN_WORLDS: { [an atlas name]: [family, base look] } the kind of world canon shows a few of them to be
// wildsIn(col, row) → the systems in a grid square (col 0 … 22 is A … W, row 0 … 22 is 1 … 23: past the grid's U and
//   21, where Wild Space runs on)
// wildById(id) → one ('w-R16-1': the square and its number; V and W are the squares east of U), or null
// isWild(id) → whether an id is one of theirs, by its shape
// wildsNear(pos, within) → the uncharted systems within `within` grid squares of a map point, nearest first
// allWilds() → every one, in grid order (made the first time it's asked)

import { CORE, GRID, REGIONS, SYSTEMS, edgeAt, gridAt, regionAt, setWildLookup } from './systems.js';
import { SECTORS, sectorOf } from './holo/sectors.js';
import ATLAS from '../../data/galaxy/atlas.json';

// how many a grid square's worth of each region holds (a square across two
// regions holds each's share: a place is tried and kept as often as the
// region it falls in says, so the Deep Core, under a square across, is as
// crowded as it should be)
export const WILD_COUNTS = Object.freeze({ deep: 6, core: 4, colonies: 3, inner: 3, expansion: 3, mid: 2, outer: 2, wild: 1, unknown: 1 });
const MOST = Math.max(...Object.values(WILD_COUNTS));
// (Wild Space runs past the grid's last column, U, in the east, and past its last row, 21, in the south: two more of
// each, V and W, 22 and 23, so it's filled there too)
export const WILD_COLS = GRID.cols + 2;
export const WILD_ROWS = GRID.rows + 2;
const REGION_ID = Object.fromEntries([...REGIONS.map((r) => [r.name, r.id]), ['Wild Space', 'wild'], ['Unknown Regions', 'unknown'], ['Hutt Space', 'outer']]);
const WILD_BAND = 0.9; // (Wild Space reaches this far past the Outer Rim, bulged: the holotable's band)
// grid squares from any other system, at least, by region (the crowded core's closer together)
const APART = { deep: 0.13, core: 0.2, colonies: 0.24, inner: 0.26, expansion: 0.26 };
const apartIn = (region) => APART[region] ?? 0.3;

// ── The atlas ──
// its systems by square ('col,row' → [{ name, sector, region }], by name), and
// the region most of each square's are in (Hutt Space is whose it is, not
// where: a square's by the rest where it has any)
// (the films' and the charted worlds are in it too, by their own names or their systems': left to systems.js)
export const atlasKey = (name) =>
  name
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^the forest moon of /, '')
    .replace(/[- ]\d+$/, '');
const OURS = new Set(SYSTEMS.flatMap((s) => [s.name, s.system].filter(Boolean).map(atlasKey)));
const LISTED = new Map();
for (const [name, sector, region, col, row] of ATLAS.systems) {
  if (OURS.has(atlasKey(name))) continue;
  const key = `${col},${row}`;
  if (!LISTED.has(key)) LISTED.set(key, []);
  LISTED.get(key).push({ name, sector: sector < 0 ? null : ATLAS.sectors[sector], region: ATLAS.regions[region] });
}
const MOSTLY = new Map();
for (const [key, list] of LISTED) {
  const count = {};
  for (const s of list) if (s.region !== 'Hutt Space') count[s.region] = (count[s.region] ?? 0) + 1;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  MOSTLY.set(key, top ? top[0] : 'Hutt Space');
}
export const ATLAS_REGION = (col, row) => MOSTLY.get(`${col},${row}`) ?? null;
// a square's region: the atlas's where it lists any, else the regions' rings (systems.js's regionAt)
const regionOfSquare = (col, row, pos) => ATLAS_REGION(col, row) ?? regionAt(pos);

// ── Seeds ──
function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rngOf(text) {
  let a = hashOf(text) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickW = (rand, table) => {
  const total = Object.values(table).reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of Object.entries(table)) if ((r -= w) <= 0) return k;
  return Object.keys(table)[0];
};
const between = (rand, a, b) => a + rand() * (b - a);

// ── Stars ──
// colour as the eye has it (a blackbody's, toned for the sky's sprites), size
// in the sky as a share of a sun like Tatooine's first, and how hot (which
// leans the planet)
export const STAR_CLASSES = Object.freeze({
  O: Object.freeze({ name: 'blue supergiant', color: '#9db4ff', size: 1.7, temp: 1 }),
  B: Object.freeze({ name: 'blue-white giant', color: '#aabfff', size: 1.45, temp: 0.9 }),
  A: Object.freeze({ name: 'white star', color: '#d5e0ff', size: 1.2, temp: 0.75 }),
  F: Object.freeze({ name: 'yellow-white star', color: '#f8f5ff', size: 1.08, temp: 0.62 }),
  G: Object.freeze({ name: 'yellow star', color: '#fff2dc', size: 1, temp: 0.5 }),
  K: Object.freeze({ name: 'orange star', color: '#ffd2a0', size: 0.86, temp: 0.36 }),
  M: Object.freeze({ name: 'red dwarf', color: '#ffad70', size: 0.66, temp: 0.18 }),
  D: Object.freeze({ name: 'white dwarf', color: '#e8eeff', size: 0.34, temp: 0.4 }),
});
// how common each is as a system's main star, by region: the crowded core
// is old and hot and bright, the Unknown Regions dim; anywhere, red dwarfs
// and orange stars are most of them
const MAIN = {
  base: { O: 0.2, B: 1.2, A: 3, F: 9, G: 18, K: 26, M: 38, D: 4.6 },
  deep: { O: 2, B: 9, A: 14, F: 16, G: 18, K: 18, M: 18, D: 5 },
  core: { O: 0.6, B: 4, A: 8, F: 14, G: 22, K: 24, M: 24, D: 3.4 },
  unknown: { O: 0.2, B: 0.8, A: 2, F: 6, G: 14, K: 24, M: 46, D: 7 },
};
// a companion's no hotter than the star it circles, mostly cooler
const ORDER = ['O', 'B', 'A', 'F', 'G', 'K', 'M'];
const MULTIPLE = { single: 58, binary: 34, triple: 8 }; // (about as common as in the Sun's neighbourhood)

// the atlas's worlds whose stars canon names (Wookieepedia): their own, not the seed's
export const KNOWN_STARS = Object.freeze({
  Jakku: ['F'], // (Jakku's sun: yellow-white)
  Exegol: ['B'], // (blue-white)
  Ilum: ['B'], // (Asar, a bright blue dwarf)
  'Ahch-To': ['G', 'G'], // (two suns: Luke's twin sunset)
  Umbara: ['G'], // (yellow, all but hidden by the Ghost Nebula)
  Byss: ['A'], // (one, its light an eerie glow)
});
function sunsFor(rand, region, known = null) {
  const main = known?.[0] ?? pickW(rand, MAIN[region] ?? MAIN.base);
  const kinds = [main];
  const many = pickW(rand, MULTIPLE);
  const n = known ? known.length : many === 'triple' ? 3 : many === 'binary' ? 2 : 1;
  for (let i = 1; i < n; i++) {
    if (known) {
      kinds.push(known[i]);
      continue;
    }
    const from = Math.max(0, ORDER.indexOf(main === 'D' ? 'G' : main));
    // (a cooler star, or a white dwarf, the remains of one that burnt out first)
    kinds.push(rand() < 0.1 ? 'D' : ORDER[Math.min(ORDER.length - 1, from + Math.floor(rand() * 3))]);
  }
  // where the main star is in the sky: up from the plane, round from the planet
  const yaw = rand() * Math.PI * 2;
  const up = between(rand, 0.28, 0.62);
  const flat = Math.sqrt(1 - up * up);
  const at = [Math.cos(yaw) * flat, up, Math.sin(yaw) * flat];
  return kinds.map((k, i) => {
    const c = STAR_CLASSES[k];
    // a close pair sits a few degrees apart, as Tatooine's suns do; a third further out
    const apart = i === 0 ? 0 : i === 1 ? between(rand, 0.06, 0.2) : between(rand, 0.35, 0.8);
    const turn = rand() * Math.PI * 2;
    const dir = i === 0 ? at : nudge(at, apart, turn);
    // (a giant's a little bigger than its class, a dwarf a little smaller: no two the same)
    const size = Math.max(0.24, Math.round(c.size * between(rand, 0.9, 1.12) * (i === 2 ? 0.55 : 1) * 100) / 100);
    return { dir: dir.map((v) => Math.round(v * 1000) / 1000), color: c.color, size, kind: k };
  });
}
// a direction turned `by` radians away from `d`, round it by `turn`
function nudge(d, by, turn) {
  const [x, y, z] = d;
  // two directions square to d
  const ax = Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(d, ax));
  const v = cross(d, u);
  const s = Math.sin(by);
  const c = Math.cos(by);
  return norm([x * c + (u[0] * Math.cos(turn) + v[0] * Math.sin(turn)) * s, y * c + (u[1] * Math.cos(turn) + v[1] * Math.sin(turn)) * s, z * c + (u[2] * Math.cos(turn) + v[2] * Math.sin(turn)) * s]);
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};

// ── Planets ──
// the canon looks each family is made from (bodies.js's LOOKS, shifted in
// hue and tone, so a world's like its kind and not the same as any)
export const LOOK_BASES = Object.freeze({
  desert: ['tatooine', 'geonosis', 'kessel', 'jedha', 'utapau', 'wobani', 'arvala'],
  ice: ['hoth', 'mygeeto'],
  lush: ['naboo', 'endor', 'kashyyyk', 'dagobah', 'lothal', 'felucia', 'saleucami', 'dantooine', 'corvus', 'plazir', 'eadu', 'scarif', 'kamino'],
  city: ['coruscant', 'fondor'],
  lava: ['mustafar', 'sullust', 'nevarro'],
  gas: ['yavin', 'bespin', 'najedha', 'koliben'],
  moon: ['polismassa', 'kafrene'],
});
// the atlas's worlds canon shows: their own kind of world (and, for an ocean world, an ocean's look), not the seed's
export const KNOWN_WORLDS = Object.freeze({
  Jakku: ['desert', 'tatooine'],
  Exegol: ['desert', 'geonosis'],
  Pasaana: ['desert', 'tatooine'],
  Ilum: ['ice', 'hoth'],
  Csilla: ['ice', 'hoth'],
  'Ahch-To': ['lush', 'kamino'],
  Umbara: ['lush', 'dagobah'],
  Chandrila: ['lush', 'naboo'],
  Onderon: ['lush', 'kashyyyk'],
  Thyferra: ['lush', 'felucia'],
  Ghorman: ['lush', 'naboo'],
  Devaron: ['lush', 'endor'],
  Taanab: ['lush', 'dantooine'],
  Brendok: ['lush', 'saleucami'],
  Shili: ['lush', 'lothal'],
  Prakith: ['lava', 'mustafar'],
  'Hosnian Prime': ['city', 'coruscant'],
  Kuat: ['city', 'fondor'],
  Daiyu: ['city', 'coruscant'],
});
// how far round the colour wheel a world may be turned from its base, by its kind (a lava world stays red, a
// desert sand-coloured; a gas giant's bands may be any colour)
const HUE = { desert: 0.06, lava: 0.04, ice: 0.1, lush: 0.14, city: 0.06, gas: 0.25, moon: 0.08 };

// which kind of world, by how hot its star is, and where: the core's worlds are built over, the far ones cold
function familyFor(rand, temp, region) {
  const hot = temp - 0.5; // (−0.32 a red dwarf … 0.5 a blue giant)
  const w = {
    desert: 18 + hot * 30,
    lava: 6 + Math.max(0, hot) * 24,
    lush: 26 - Math.abs(hot) * 30,
    ice: 10 - hot * 24,
    gas: 16,
    moon: 8,
    city: region === 'core' || region === 'colonies' || region === 'deep' ? 14 : region === 'inner' || region === 'expansion' ? 4 : 0.6,
  };
  for (const k of Object.keys(w)) w[k] = Math.max(0.5, w[k]);
  return pickW(rand, w);
}
const MOON_LOOKS = { hot: ['moon-dust', 'moon-rust', 'moon-grey'], cold: ['moon-ice', 'moon-grey'] };

function bodyFor(rand, family, known = null) {
  const bases = LOOK_BASES[family];
  const picked = bases[Math.floor(rand() * bases.length)];
  const base = known ?? picked;
  const gas = family === 'gas';
  return {
    look: {
      base,
      // (hue turned a little round, as far as its kind allows; colour and light a little either way)
      hue: Math.round(between(rand, -HUE[family], HUE[family]) * 1000) / 1000,
      sat: Math.round(between(rand, 0.75, 1.2) * 100) / 100,
      light: Math.round(between(rand, 0.85, 1.12) * 100) / 100,
    },
    r: Math.round(gas ? between(rand, 34, 52) : between(rand, 16, 34)),
  };
}
function moonsFor(rand, body, temp) {
  const gas = body.r > 33;
  const n = Math.floor(rand() * (gas ? 4 : 3));
  const looks = temp < 0.35 ? MOON_LOOKS.cold : MOON_LOOKS.hot;
  return Array.from({ length: n }, (_, i) => ({
    look: looks[Math.floor(rand() * looks.length)],
    r: Math.round(between(rand, 1.2, gas ? 4 : 3) * 10) / 10,
    orbit: Math.round(body.r * 2.2 + 26 * (i + 1) + rand() * 14),
    speed: Math.round(between(rand, 0.004, 0.012) * 10000) / 10000,
    tilt: Math.round(between(rand, -0.3, 0.3) * 100) / 100,
    phase: Math.round(rand() * Math.PI * 2 * 100) / 100,
  }));
}

// ── Names ──
const SYLL = {
  start: ['Ab', 'Al', 'An', 'Ar', 'Bal', 'Bar', 'Bes', 'Bon', 'Cal', 'Cer', 'Cor', 'Dal', 'Dan', 'Del', 'Dor', 'Dur', 'Ech', 'El', 'Er', 'Fal', 'Fel', 'Gal', 'Gor', 'Ha', 'Hel', 'Il', 'Ith', 'Jan', 'Jer', 'Kal', 'Kar', 'Kel', 'Kor', 'Lan', 'Lor', 'Mal', 'Mar', 'Mon', 'Nal', 'Nar', 'Nev', 'Or', 'Os', 'Pal', 'Pel', 'Qua', 'Ral', 'Ren', 'Ryl', 'Sal', 'Ser', 'Sul', 'Tal', 'Tar', 'Thy', 'Tor', 'Ul', 'Var', 'Vel', 'Vor', 'Wor', 'Xan', 'Yal', 'Zel', 'Zor'],
  mid: ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ou', 'an', 'en', 'ar', 'or', 'is', 'el', 'ad', 'ok', 'ul', 'yr'],
  end: ['bar', 'dan', 'dor', 'gar', 'is', 'ka', 'kar', 'la', 'lan', 'lis', 'mar', 'mos', 'na', 'nor', 'os', 'ra', 'ris', 'sa', 'sus', 'th', 'tis', 'ton', 'us', 'va', 'vin', 'xa', 'zan'],
};
const TAILS = ['', '', '', '', '', ' Prime', ' Minor', ' Major', ' II', ' III', ' IV', ' VII', ' Secundus'];
const CANON_NAMES = new Set(SYSTEMS.map((s) => s.name.toLowerCase()));
function nameFor(rand) {
  for (let k = 0; k < 8; k++) {
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const core = pick(SYLL.start) + (rand() < 0.55 ? pick(SYLL.mid) : '') + pick(SYLL.end);
    const name = core + pick(TAILS);
    if (!CANON_NAMES.has(core.toLowerCase())) return name;
  }
  return `Uncharted ${Math.floor(rand() * 900 + 100)}`;
}

// ── Where ──
// whether a point's in the galaxy: inside the Outer Rim and its band of Wild Space, bulged as the regions are (the
// holotable's rings: holo/sectors.js)
function onDisc([x, z]) {
  const dx = x - CORE[0];
  const dz = z - CORE[1];
  return Math.hypot(dx, dz) < edgeAt(REGIONS.at(-1).r + WILD_BAND, Math.atan2(dz, dx));
}
const regionIdAt = (pos) => REGION_ID[regionAt(pos)] ?? 'wild';
// (the films' and the charted worlds, kept clear of)
const CANON_AT = SYSTEMS.map((s) => s.pos);
const clearOf = (pos, list, by) => list.every((p) => Math.hypot(p[0] - pos[0], p[1] - pos[1]) >= by);

// the uncharted systems of one grid square, made from its seed: MOST tries,
// each kept as often as its region says (and only clear of the rest)
const squareName = (col, row) => `${String.fromCharCode(65 + col)}${row + 1}`;
function makeSquare(col, row) {
  const square = squareName(col, row);
  const listed = LISTED.get(`${col},${row}`) ?? [];
  if (listed.length) return listedIn(col, row, square, listed);
  const rand = rngOf(`wild ${square}`);
  const out = [];
  const taken = [];
  for (let slot = 0; slot < MOST; slot++) {
    let pos = [col + between(rand, 0.06, 0.94), row + between(rand, 0.06, 0.94)];
    if (!(rand() * MOST < (onDisc(pos) ? WILD_COUNTS[regionIdAt(pos)] : 0))) continue;
    // (kept: a few goes at somewhere clear of the films' worlds and the rest)
    for (let t = 0; t < 5 && pos; t++) {
      const by = apartIn(regionIdAt(pos));
      if (onDisc(pos) && clearOf(pos, CANON_AT, by) && clearOf(pos, taken, by)) break;
      pos = t < 4 ? [col + between(rand, 0.06, 0.94), row + between(rand, 0.06, 0.94)] : null;
    }
    if (!pos) continue;
    taken.push(pos);
    out.push(makeSystem(`w-${square}-${out.length + 1}`, pos, rngOf(`wild ${square} ${out.length + 1}`)));
  }
  return out;
}
// The atlas's systems of a square, each in a cell of its own (the square cut
// into as many as it needs, a seeded shuffle of which goes where, a little
// play within each), so none sit on each other, and none on a film's world
function listedIn(col, row, square, listed) {
  const n = listed.length;
  const k = Math.ceil(Math.sqrt(n * 1.3));
  const cell = 1 / k;
  const rand = rngOf(`atlas ${square}`);
  const cells = Array.from({ length: k * k }, (_, i) => i).filter((i) => {
    const at = [col + ((i % k) + 0.5) * cell, row + (Math.floor(i / k) + 0.5) * cell];
    return clearOf(at, CANON_AT, cell * 0.7);
  });
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return listed.map((s, i) => {
    const c = cells[i % cells.length];
    const pos = [col + ((c % k) + between(rand, 0.25, 0.75)) * cell, row + (Math.floor(c / k) + between(rand, 0.25, 0.75)) * cell];
    return makeSystem(`w-${square}-${i + 1}`, pos, rngOf(`atlas ${s.name} ${square}`), s);
  });
}

function makeSystem(id, pos, rand, listed = null) {
  const regionName = listed?.region ?? regionOfSquare(Math.floor(pos[0]), Math.floor(pos[1]), pos);
  const region = REGION_ID[regionName] ?? 'wild';
  const suns = sunsFor(rand, region, listed ? (KNOWN_STARS[listed.name] ?? null) : null);
  const temp = STAR_CLASSES[suns[0].kind].temp;
  const known = listed ? (KNOWN_WORLDS[listed.name] ?? null) : null;
  const picked = familyFor(rand, temp, region);
  const family = known?.[0] ?? picked;
  const body = bodyFor(rand, family, known?.[1] ?? null);
  const name = listed?.name ?? nameFor(rand);
  const stars = describeStars(suns);
  return {
    id,
    name,
    wild: true,
    listed: Boolean(listed),
    region: regionName,
    sector: listed?.sector ?? null,
    grid: gridAt(pos),
    pos: pos.map((v) => Math.round(v * 1000) / 1000),
    lift: Math.round(between(rand, -0.9, 0.9) * 100) / 100,
    films: [],
    about: `${aboutOf(family, Boolean(listed))} ${stars.line}`,
    facts: [
      ['Stars', stars.short],
      ['World', FAMILY_WORDS[family]],
      listed ? ['Charted', 'In the galactic atlas'] : ['Charted', 'No: on no star chart'],
    ],
    accent: suns[0].color,
    body,
    moons: moonsFor(rand, body, temp),
    suns: suns.map(({ dir, color, size }) => ({ dir, color, size })),
    stars: suns.map((s) => s.kind),
    pieces: [],
    faction: null,
    traffic: [],
  };
}

const FAMILY_WORDS = { desert: 'Desert', ice: 'Ice', lush: 'Seas and forest', city: 'A world-city', lava: 'Volcanic', gas: 'A gas giant', moon: 'Airless rock' };
const ABOUT = {
  desert: 'A dry world of sand and rock.',
  ice: 'A frozen world, its ice unbroken from pole to pole.',
  lush: 'A green world of seas and forest.',
  city: 'A built-over world, its lights bright on the night side.',
  lava: 'A young world, still molten under its crust.',
  gas: 'A gas giant, its bands turning slowly.',
  moon: 'A bare rock, cratered and airless.',
};
const aboutOf = (family, listed) => (listed ? ABOUT[family] : `${ABOUT[family]} No star chart has it.`);

// what its stars are, said
export function describeStars(suns) {
  const names = suns.map((s) => STAR_CLASSES[s.kind].name);
  if (names.length === 1) return { short: cap(names[0]), line: `Its star is a ${names[0]}.` };
  const short = names.length === 2 ? `Binary: ${names[0]} and ${names[1]}` : `Triple: ${names.join(', ')}`;
  const line = names.length === 2 ? `Two suns: a ${names[0]} and a ${names[1]}.` : `Three suns: a ${names[0]}, a ${names[1]} and, far out, a ${names[2]}.`;
  return { short, line };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// ── Lookups ──
const BASE = new Map();
const baseIn = (col, row) => {
  const key = `${col},${row}`;
  if (!BASE.has(key)) BASE.set(key, makeSquare(col, row));
  return BASE.get(key);
};
// one more in the middle of any holotable sector the squares left empty (a thin
// wedge of the Expansion Region, say), so every sector has somewhere to go
let fills = null;
function fillsOf() {
  if (fills) return fills;
  fills = new Map();
  const held = new Set(SYSTEMS.map((s) => sectorOf(s.pos)));
  for (let row = 0; row < WILD_ROWS; row++) for (let col = 0; col < WILD_COLS; col++) for (const s of baseIn(col, row)) held.add(sectorOf(s.pos));
  for (const sec of SECTORS) {
    if (held.has(sec.id)) continue;
    const a = (sec.a0 + sec.a1) / 2;
    const r = edgeAt((sec.r0 + sec.r1) / 2, a);
    const pos = [CORE[0] + Math.cos(a) * r, CORE[1] + Math.sin(a) * r];
    const col = Math.floor(pos[0]);
    const row = Math.floor(pos[1]);
    const square = squareName(col, row);
    const k = baseIn(col, row).length + (fills.get(`${col},${row}`)?.length ?? 0) + 1;
    const list = fills.get(`${col},${row}`) ?? [];
    list.push(makeSystem(`w-${square}-${k}`, pos, rngOf(`wild ${square} ${k}`)));
    fills.set(`${col},${row}`, list);
  }
  return fills;
}
const SQUARES = new Map();
export function wildsIn(col, row) {
  if (col < 0 || row < 0 || col >= WILD_COLS || row >= WILD_ROWS) return [];
  const key = `${col},${row}`;
  if (!SQUARES.has(key)) SQUARES.set(key, Object.freeze([...baseIn(col, row), ...(fillsOf().get(key) ?? [])].map((s) => Object.freeze(s))));
  return SQUARES.get(key);
}
let all = null;
export function allWilds() {
  if (!all) {
    all = [];
    for (let row = 0; row < WILD_ROWS; row++) for (let col = 0; col < WILD_COLS; col++) all.push(...wildsIn(col, row));
  }
  return all;
}
const ID = /^w-([A-W])(\d{1,2})-(\d{1,2})$/; // (rows to 23)
export const isWild = (id) => typeof id === 'string' && ID.test(id);
export function wildById(id) {
  const m = typeof id === 'string' ? ID.exec(id) : null;
  if (!m) return null;
  return wildsIn(m[1].charCodeAt(0) - 65, Number(m[2]) - 1).find((s) => s.id === id) ?? null;
}
export function wildsNear([x, z], within) {
  const out = [];
  for (let row = Math.floor(z - within); row <= Math.floor(z + within); row++)
    for (let col = Math.floor(x - within); col <= Math.floor(x + within); col++)
      for (const s of wildsIn(col, row)) {
        const d = Math.hypot(s.pos[0] - x, s.pos[1] - z);
        if (d <= within) out.push({ s, d });
      }
  return out.sort((a, b) => a.d - b.d).map((o) => o.s);
}
// (and systems.js's systemById, parseSystem and liftOf know them, without importing this file)
setWildLookup(wildById);
