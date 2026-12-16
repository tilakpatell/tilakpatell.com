// A generated planet's or moon's look in space: the galaxy body shader's
// LOOKS shape (galaxy/bodies.js), made from the planet's own variety
// (./variety.js) and a stream of its own, so every one of them is its own
// world, and the world in orbit is the one on the ground: its colours, its
// land's character (sea, peaks, craters, mesas, canyons, dunes, islands),
// its cloud cover and colour and its sky's tint are the flight's. A gas
// giant's bands, turbulence and storm are seeded here. The shader's noise is
// offset by the look's name, the planet's id, so no two share a pattern.
//
// Each world's gas column decides whether to show clouds and atmosphere.
// Family flags stay limited to the prewarmed variants in FLAG_SETS.
//
// Pure: plain data, no three.js; runs in Node and in a worker.
//
//   FLAG_SETS[family] → the flag lists a look of that shader family may carry
//   planetLook(row) → a LOOKS entry: { name, swatch, family, bump, flags, pal, p, clouds?, atmo?, astra }
//     row: a planet's or moon's row (id, seed, type, rings, moons, parent for a moon, …)
//   swatchOf(look) → '#rrggbb': the look's mean colour from far off (the far layer's disc)
//   lookDistance(a, b) → how far apart two looks are (0 the same; a family apart is 100)
//   planetRowOf(p), moonRowOf(m, p) → the row a look reads, from a sector's planet and moon
//     (the fields of a planet's row a look reads)
//   (a moon's row with mined: true is drawn mined out: stripped darker, its workings' cuts lit)
//   planetSwatch(p) → planetLook(planetRowOf(p)).swatch, kept on the sector's row (a WeakMap)
//   rogueLookRow(thing, type) → the row a rogue world's look reads: the lattice's row (or a
//     middle-layer wonder's: id, seed, size) and its type, its traits' where it has them
//   rogueTypeOf(seed) → 'rock' | 'ice' | 'desert' | 'gas': the type of a rogue with no traits (a
//     middle-layer wonder's), from its seed
//   rogueSwatch(id, seed, type) → its look's swatch, the last 256 kept by id and seed

import { fold } from './hash64.js';
import { astraOf } from './astra.js';
import { seeded } from '../seeded.js';
import { FAMILIES, colourDistance, hexOf, varietyOf } from './variety.js';

export const FLAG_SETS = {
  lush: [[], ['ISLANDS'], ['RIVERS'], ['LIGHTS'], ['ISLANDS', 'LIGHTS'], ['RIVERS', 'LIGHTS']],
  desert: [[], ['CRATERS']],
  ice: [[]],
  lava: [[]],
  gas: [[]],
  moon: [[]],
};

const SALT = 0xa4c6e208;

export const planetRowOf = (p) => ({ id: p.id.toLowerCase(), ...(p.address && { address: p.address, astra: p.astra }), type: p.type, seed: String(p.seed), radius: p.radius, moons: typeof p.moons === 'number' ? p.moons : (p.moons?.length ?? 0), rings: Boolean(p.rings) });
export const moonRowOf = (m, p) => ({ id: m.id.toLowerCase(), ...(m.address && { address: m.address, astra: m.astra }), type: m.type, seed: String(m.seed), radius: m.radius, parent: p.id.toLowerCase(), ...(m.mined ? { mined: true } : {}) });
// (a rogue world: no system, no moons, no rings; `rogue` seeds its colours by its own id, variety.js)
export const rogueLookRow = (thing, type) => ({ id: String(thing.id).toLowerCase(), type, seed: String(thing.seed), radius: thing.size, moons: 0, rings: false, rogue: true });
const ROGUE_SALT = 0x51ed270b;
export function rogueTypeOf(seed) {
  const x = seeded(fold(BigInt(seed)) ^ ROGUE_SALT)();
  return x < 0.4 ? 'rock' : x < 0.7 ? 'ice' : x < 0.8 ? 'desert' : 'gas';
}
const rogueSwatches = new Map();
export function rogueSwatch(id, seed, type) {
  const key = `${id}|${seed}`;
  let c = rogueSwatches.get(key);
  if (!c) {
    c = planetLook(rogueLookRow({ id, seed, size: 1 }, type)).swatch;
    if (rogueSwatches.size >= 256) rogueSwatches.delete(rogueSwatches.keys().next().value);
    rogueSwatches.set(key, c);
  }
  return c;
}
const swatches = new WeakMap();
export function planetSwatch(p) {
  let c = swatches.get(p);
  if (!c) swatches.set(p, (c = planetLook(planetRowOf(p)).swatch));
  return c;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const between = (rnd, a, b) => a + rnd() * (b - a);

// ── colour ──
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hexRgb = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
function hslOf(hex) {
  const [r, g, b] = rgbOf(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
// a colour turned dh degrees, its saturation and lightness moved by ds and dl
const turn = (hex, dh = 0, ds = 0, dl = 0) => {
  const [h, s, l] = hslOf(hex);
  return hexOf(h + dh, s + ds, l + dl);
};
const mix = (a, b, t) => {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return hexRgb(x.map((v, i) => v + (y[i] - v) * t));
};
const scale = (hex, k) => hexRgb(rgbOf(hex).map((v) => v * k));

const air = (color, density, top, sunset, falloff = 3.5, glow = 0.8) => ({ color, top, falloff, density, glow, sunset });

// the shader family a planet type is drawn by
const SHADER = { forest: 'lush', ocean: 'lush', ice: 'ice', desert: 'desert', rock: 'moon', lava: 'lava', gas: 'gas', ringed: 'gas' };

// A giant's colour family: the generator gives giants eight slots (variety.js's FAMILIES.gas:
// three violets in two lightnesses, two pales), a planet's own slot shuffled per system so that
// siblings never share one; each slot is a family here, so sibling giants never share one either.
// Violet keeps its bands round the planet's own colours as before; the rest are their own: ammonia
// cream, a Jovian tan, sulphur ochre, methane blue, a deep azure, a pale teal ice giant and a hot
// Jupiter's dark. [band1, band2 (the pale), band3, band4 (the dark), band5, storm]
export const GIANT_FAMILIES = [
  null,
  ['#4f7fb8', '#a9c8e6', '#6f9ccf', '#2c4f86', '#88b0dc', '#e9f2fb'],
  ['#2a4f9a', '#7fa3dc', '#3d68b8', '#162f66', '#5a86cc', '#d8e6ff'],
  ['#3a2622', '#6b4033', '#4c2f28', '#1f1513', '#8a4a30', '#e0703a'],
  ['#7fc2c4', '#cdebea', '#9fd4d2', '#4a8f95', '#b2e0dc', '#f0fbfa'],
  ['#c9a23a', '#efd98a', '#d8b552', '#8a6a1e', '#e2c060', '#b5541c'],
  ['#cdb894', '#f1e6cc', '#dcc7a0', '#8c6c48', '#b98d60', '#c4693a'],
  ['#b07a52', '#ecd2b0', '#c9966c', '#6e4630', '#d6a67c', '#a8432a'],
];
export const GIANT_NAMES = ['violet', 'methane', 'azure', 'hot', 'teal', 'sulphur', 'ammonia', 'jovian'];
const GIANT_SALT = 0x5a7c9eb1;
// (the slot nearest the planet's dominant colour: it is that slot, jittered a little)
export function giantFamilyOf(v) {
  let best = 0;
  let d = Infinity;
  FAMILIES.gas.slots.forEach((slot, i) => {
    const di = colourDistance(slot, v.dominant);
    if (di < d) [best, d] = [i, di];
  });
  return best;
}

function gasLook(v, rnd, base, row) {
  const P = v.palette;
  // (the bands round the planet's own colours, warmed or cooled together, with a pale one and a
  // dark one for contrast; the generator's slots for giants are pale or violet, so the bands spread
  // the hue round them without moving the dominant colour that keeps siblings apart)
  const warm = between(rnd, -40, 40);
  const pale = mix('#efe4d2', P.high, 0.55);
  const stormy = rnd() < 0.85;
  const glow = v.exotic === 'glowing';
  const own = {
    band1: turn(P.low, warm * 0.5, -0.08, -0.06),
    band2: turn(pale, warm),
    band3: turn(P.high, warm, -0.1, 0.02),
    band4: turn(P.deep, warm * 0.3, 0, -0.14),
    band5: turn(P.accent, -warm, -0.1, 0.06),
    storm: glow ? turn(P.accent, 0, 0.3, 0.2) : turn(P.accent, 30, -0.2, 0.1),
  };
  // its family's colours, turned and lit a little its own way; and its storms, chains of ovals,
  // a pole's hexagon and its bands' wander, from a stream of its own so the draws above stand
  const g = seeded(fold(BigInt(row.seed)) ^ GIANT_SALT);
  const fam = row.address ? null : GIANT_FAMILIES[giantFamilyOf(v)];
  const dh = between(g, -8, 8);
  const dl = between(g, -0.04, 0.04);
  const pal = fam ? Object.fromEntries(['band1', 'band2', 'band3', 'band4', 'band5', 'storm'].map((k, i) => [k, turn(fam[i], dh, 0, dl)])) : own;
  if (fam && glow) pal.storm = turn(fam[4], 0, 0.3, 0.2);
  const chains = g() < 0.4 ? 2 + Math.floor(g() * 4) : 0;
  const hexed = g() < 0.25 ? 1 : 0;
  const wander = Math.floor(g() * 10);
  return {
    ...base,
    family: 'gas',
    bump: 0.002,
    pal,
    p: {
      bands: Math.round(between(rnd, 5, 18)),
      turb: between(rnd, 0.6, 1.3),
      flow: between(rnd, 0.002, 0.007),
      fine: between(rnd, 0.7, 1.6),
      stormSize: stormy ? between(rnd, 0.02, 0.12) : 0,
      stormLat: between(rnd, -0.75, 0.75),
      stormLon: between(rnd, 0, Math.PI * 2),
      // (packed for the shader's one spare param, galaxy's bodyFamilyShaders.js's GAS)
      pack: chains + 10 * hexed + 100 * wander,
    },
    atmo: air(mix(fam ? pal.band2 : P.high, '#ffffff', 0.2), 2 + v.sky.haze, 1.03, '#ff8a6a'),
  };
}

function lavaLook(v, rnd, base, cloud) {
  const P = v.palette;
  return {
    ...base,
    family: 'lava',
    bump: 0.024,
    // (the crust and ash its own, dark; the melt kept to the reds and oranges that read as hot)
    pal: { crust: turn(P.low, 0, -0.1, -0.03), ash: turn(P.high, 0, -0.15, 0.05), hot: hexOf(between(rnd, 32, 52), 1, between(rnd, 0.68, 0.8)), lava: turn('#ff4a10', between(rnd, -14, 22)), ember: turn('#a01808', between(rnd, -8, 14), 0, between(rnd, -0.06, 0.06)) },
    p: { rivers: between(rnd, 0.4, 1), lakes: between(rnd, 0.05, 0.8), glow: between(rnd, 0.5, 1), pulse: between(rnd, 0.1, 1) },
    clouds: cloud(0.1 + 0.3 * v.sky.clouds),
    atmo: air(mix(P.accent, '#402018', 0.55), 1.2 + 0.5 * v.sky.haze, 1.05, '#ff5020'),
  };
}

function lushLook(v, rnd, base, cloud, atmo, ch) {
  const P = v.palette;
  const water = v.water?.colour ?? '#1c4a6a';
  const ocean = v.family === 'ocean';
  const islands = ch.kind === 'archipelago';
  const rain = v.weather.kind === 'rain';
  return {
    ...base,
    family: 'lush',
    bump: 0.02,
    // (a settled world's towns lit on its night side: the galaxy's lush shader's LIGHTS)
    flags: [...(islands ? ['ISLANDS'] : rain ? ['RIVERS'] : []), ...(v.settled ? ['LIGHTS'] : [])],
    pal: {
      // (a world's own sea, lib/space/variety.js's `sea`: its deep and shallows, its kind's)
      deep: v.sea?.deep ?? scale(water, 0.55),
      shallow: v.sea?.shallow ?? turn(water, -6, 0, 0.08),
      forest: ocean ? P.rock : P.low,
      grass: P.high,
      rock: P.rock,
      snow: '#eef2f4',
      beach: ocean ? P.low : mix(P.high, '#c8b88a', 0.6),
      murk: scale(P.low, 0.7),
    },
    p: {
      sea: (ch.sea - 0.5) * 0.8,
      forest: v.flora ? Math.min(1.3, v.flora.density) : 0.2,
      mountains: Math.min(1, ch.peaks / 900),
      // (caps by how cold the world runs: none on most, broad on a few)
      // (a cold sea's caps at least its own: no draw, so the rest stand as they were)
      caps: Math.max(rnd() < 0.35 ? between(rnd, 0.08, 0.28) : between(rnd, 0, 0.05), v.sea?.caps ?? 0),
      islands: islands ? between(rnd, 0.2, 0.5) : 0,
      swamp: 0,
      rivers: rain && !islands ? between(rnd, 0.3, 1) : 0,
      scale: between(rnd, 1.9, 2.8),
    },
    // (its land shows through: the deck's cover held under four parts in five from space)
    clouds: cloud(v.sky.clouds * 0.75),
    atmo,
  };
}

function desertLook(v, rnd, base, cloud, atmo, ch) {
  const P = v.palette;
  const craters = ch.kind === 'craters' ? between(rnd, 0.5, 1) : between(rnd, 0, 0.25);
  const has = (k) => (ch.kind === k ? 1 : between(rnd, 0, 0.45));
  return {
    ...base,
    family: 'desert',
    bump: 0.024,
    flags: craters > 0.4 ? ['CRATERS'] : [],
    pal: { sand: P.low, sand2: P.high, rock: P.rock, dark: P.deep, salt: turn(P.high, 0, -0.2, 0.2), crest: turn(P.high, 0, 0, 0.08) },
    p: { dunes: has('dunes'), rock: between(rnd, -0.1, 0.2), craters, salt: between(rnd, 0, 0.7), scars: 0, duneFreq: between(rnd, 28, 52), canyons: has('canyons'), mesas: has('mesas') },
    clouds: v.sky.clouds > 0.05 ? cloud(v.sky.clouds) : undefined,
    atmo,
  };
}

function iceLook(v, rnd, base, cloud, atmo, ch) {
  const P = v.palette;
  // (how white its snow, how much bare ice, how deep its cracks: each its own, so two ice worlds
  // of one colour still read apart; its shadowed ice turned a little round the wheel)
  return {
    ...base,
    family: 'ice',
    bump: 0.02,
    pal: { snow: turn(mix(P.high, '#ffffff', between(rnd, 0, 0.3)), 0, between(rnd, 0.05, 0.25), between(rnd, -0.08, 0)), ice: turn(P.low, between(rnd, -12, 12), between(rnd, 0, 0.15), between(rnd, -0.08, 0.02)), rock: P.rock, deep: turn(P.deep, between(rnd, -25, 25), 0, between(rnd, -0.08, 0.04)) },
    p: { ice: between(rnd, 0.1, 0.9), mountains: Math.min(1, ch.peaks / 900) * between(rnd, 0.6, 1.3), crevasses: between(rnd, 0.2, 1.1) },
    clouds: cloud(v.sky.clouds * 0.75),
    atmo,
  };
}

// Bare rock's hues are minerals': rust, ochre, sienna, bone on the warm side, slate and blue-grey
// on the cool. A colour between (olive, green, teal; a dark ochre past 42° reads olive) is turned to the nearer of the two ends, its
// saturation and lightness kept: the face's tint (the shader's) stays in the same two directions.
export const MINERAL = [42, 200];
const mineral = (hex) => {
  const [h, sat, l] = hslOf(hex);
  if (!(h > MINERAL[0] && h < MINERAL[1]) || sat < 0.04) return hex;
  return hexOf(h < (MINERAL[0] + MINERAL[1]) / 2 ? MINERAL[0] : MINERAL[1], sat, l);
};

// a moon, and a rock world (whose old look, a dusty moon's, was this family's, on its coarser
// sphere: kept, so its triangles hold): craters, seas and cracks by its land's character. Its seas
// are a colour of their own (the palette's deep, or its rock turned round the wheel, or its low
// darkened), its highlands its accent's, so two rock worlds of one colour wear different maps
function moonLook(v, rnd, base, ch = null, row = null) {
  const P = v.palette;
  const k = ch?.kind;
  const seas = [() => scale(P.deep, between(rnd, 0.7, 0.95)), () => turn(P.rock, between(rnd, -25, 25), between(rnd, 0, 0.12), between(rnd, -0.08, 0)), () => scale(P.low, between(rnd, 0.5, 0.7))];
  const sea = seas[Math.floor(rnd() * seas.length)]();
  // (the draw that mixed the accent into its highlands, kept so the draws after it stand: a
  // living world's green has no place on bare rock)
  rnd();
  return {
    ...base,
    family: 'moon',
    bump: 0.03,
    pal: {
      base: mineral(mix(P.low, P.high, between(rnd, 0.3, 0.7))),
      dark: mineral(sea),
      bright: mineral(turn(P.high, 0, -0.05, 0.08)),
      crack: v.exotic === 'glowing' ? P.accent : mineral(scale(P.rock, between(rnd, 0.5, 0.8))),
    },
    p: {
      ...faceOf(v, row),
      craters: k === 'craters' ? between(rnd, 0.8, 1.2) : between(rnd, 0.2, 0.9),
      // (a rock world's seas always show from space; a moon's may be faint)
      maria: k === 'mesas' || k === 'plateaus' ? between(rnd, 0.7, 1.15) : between(rnd, ch ? 0.5 : 0.1, ch ? 1 : 0.8),
      cracks: v.family === 'ice' || k === 'canyons' || k === 'ridges' ? between(rnd, 0.4, 1) : between(rnd, 0, 0.3),
    },
  };
}

// A rock world's or moon's own face from orbit, on the moon shader's spare params (galaxy's
// bodyFamilyShaders.js's MOON): its craters bigger or smaller (log2), a few young craters with bright
// rays, bands or terraces across it (a rock world's, not an icy moon's), its tint and its albedo
// spread over regions. From a stream of its own, so the rest of its look stands as it was.
const FACE_SALT = 0x3c5e7f91;
function faceOf(v, row) {
  if (!row) return {};
  const rnd = seeded(fold(BigInt(row.seed)) ^ FACE_SALT);
  const size = between(rnd, -0.6, 0.9);
  const rays = rnd() < 0.45 ? between(rnd, 0.5, 1) : 0;
  const bands = v.family !== 'ice' && rnd() < 0.35 ? between(rnd, 0.3, 0.8) : 0;
  return { size: Math.abs(size) < 0.05 ? 0.05 : size, rays, bands, tint: between(rnd, 0.2, 1), albedo: between(rnd, 0.2, 1) };
}

// a moon mined out by someone long gone: its ground stripped darker, its cracks the cuts of the
// workings, lit still by what's left running in them
function minedLook(look, rnd) {
  const p = look.pal;
  return {
    ...look,
    pal: { ...p, base: scale(p.base, 0.7), dark: scale(p.dark, 0.6), crack: hexOf(between(rnd, 18, 40), 1, between(rnd, 0.5, 0.6)) },
    p: { ...look.p, cracks: between(rnd, 0.8, 1.2), craters: Math.max(look.p.craters, 0.7) },
  };
}

const memo = new Map();
const MEMO = 4096;

// Preserve the family's colour slots and shader variants. Mineral and cloud
// chemistry tint the existing pigments, and the column, winds and heat give
// them a different rim and motion. The sea and cloud colours stay the ones
// used in the dive. The shell stays a little thicker than scale for a small
// disc, where a physical scale height alone would vanish below a pixel.
function climateLook(look, a) {
  look.astra = a;
  const { atmo, clouds, p, pal } = look;
  const tint = '#' + a.tint.toString(16).padStart(6, '0');
  if (atmo) {
    const depth = Math.max(...a.ray);
    const scatter = depth ? hexRgb(a.ray.map((x) => Math.sqrt(x / depth))) : tint;
    atmo.color = mix(atmo.color, scatter, 0.16 + 0.11 * a.haze);
    atmo.top = 1 + (atmo.top - 1) * 0.61 + a.air * 0.68;
    atmo.density *= 0.55 + 0.56 * a.column / (0.35 + a.column) + 0.17 * a.haze;
    atmo.sunset = mix(atmo.sunset, tint, 0.12 * a.haze);
  }
  if (clouds) {
    clouds.cover = 0.76 * clouds.cover + 0.24 * a.cloud;
    clouds.drift *= a.jet;
    clouds.sharp *= 1.06 - 0.26 * a.haze;
  }
  if (look.family === 'gas') {
    for (const key of ['band1', 'band2', 'band3', 'band4', 'band5']) pal[key] = mix(pal[key], tint, 0.09 + 0.08 * a.haze);
    p.flow *= a.jet;
    p.turb *= 0.75 + 0.25 * a.jet;
  } else if (look.family === 'lush') {
    p.caps = Math.max(p.caps, 0.82 * a.ice);
    pal.snow = mix(pal.snow, tint, 0.08 * a.cloud);
  } else if (look.family === 'lava') {
    p.glow *= 0.8 + 0.34 * clamp((a.temp - 1100) / 900, 0, 1);
    pal.ash = mix(pal.ash, tint, 0.17);
  } else if (look.family === 'ice') {
    pal.ice = mix(pal.ice, tint, 0.13);
    p.crevasses *= 0.94 + 0.15 * Math.min(1, a.tidalHeating);
  } else if (look.family === 'desert') {
    pal.sand = mix(pal.sand, tint, 0.12);
    pal.rock = mix(pal.rock, tint, 0.16);
  } else {
    pal.base = mineral(mix(pal.base, tint, 0.11));
    pal.bright = mineral(mix(pal.bright, tint, 0.07));
  }
}

export function planetLook(row) {
  const key = `${row.id}|${row.address ?? ''}|${row.seed}|${row.type}|${row.parent ?? ''}|${+!!row.rogue}|${+!!row.mined}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const v = varietyOf(row);
  const rnd = seeded(fold(BigInt(row.seed)) ^ SALT);
  const base = { name: String(row.id), swatch: v.palette.low, bump: 0.022, flags: [] };
  const cloud = (cover) => ({ cover, sharp: between(rnd, 1.2, 2), drift: between(rnd, 0.002, 0.006), scale: between(rnd, 2.6, 5.2), color: v.sky.cloudColour });
  const atmo = air(mix(v.sky.high, v.sky.low, 0.35), 1.6 + 1.4 * v.sky.haze, 1.045 + 0.03 * v.sky.haze, mix('#ff9a60', v.sky.low, 0.3));
  const ch = v.character ?? { kind: 'craters', sea: 0, peaks: 300, rough: 1 };
  let look;
  if (row.parent) look = row.mined ? minedLook(moonLook(v, rnd, base, null, row), rnd) : moonLook(v, rnd, base, null, row);
  else if (row.type === 'rock') look = moonLook(v, rnd, base, ch, row);
  else {
    const family = SHADER[row.type] ?? 'desert';
    if (family === 'gas') look = gasLook(v, rnd, base, row);
    else if (family === 'lava') look = lavaLook(v, rnd, base, cloud);
    else if (family === 'lush') look = lushLook(v, rnd, base, cloud, atmo, ch);
    else if (family === 'ice') look = iceLook(v, rnd, base, cloud, atmo, ch);
    else look = desertLook(v, rnd, base, cloud, atmo, ch);
  }
  if (!look.clouds) delete look.clouds;
  if (!look.atmo) delete look.atmo;
  const profile = astraOf(row);
  if (!profile.air) {
    delete look.atmo;
    delete look.clouds;
  } else if (!look.atmo) {
    // Some icy moons retain enough gas to scatter light at the limb.
    look.atmo = atmo;
    if (profile.cloud > .025) look.clouds = cloud(profile.cloud);
  }
  if (row.address && profile.air && look.family !== 'gas') {
    if (profile.cloud > 0.025) look.clouds = { ...(look.clouds ?? cloud(profile.cloud)), cover: profile.cloud };
    else delete look.clouds;
  }
  climateLook(look, profile);
  look.swatch = swatchOf(look);
  if (memo.size >= MEMO) memo.delete(memo.keys().next().value);
  memo.set(key, look);
  return look;
}

// the mean of what shows from far off: its sea and land by how much sea, its bands, its crust
// and melt, its clouds over it by their cover
export function swatchOf(look) {
  const p = look.pal;
  let c;
  if (look.family === 'gas') c = mix(mix(p.band1, p.band2, 0.5), mix(p.band3, p.band4, 0.5), 0.5);
  else if (look.family === 'lush') c = mix(mix(p.forest, p.grass, 0.5), mix(p.deep, p.shallow, 0.4), clamp(0.5 + look.p.sea, 0.1, 0.9));
  else if (look.family === 'lava') c = mix(mix(p.crust, p.ash, 0.4), p.lava, 0.12 * (look.p.rivers + look.p.lakes));
  else if (look.family === 'ice') c = mix(p.snow, p.ice, 0.4);
  else if (look.family === 'moon') c = p.base;
  else c = mix(p.sand, p.sand2, 0.5);
  if (look.clouds) c = mix(c, look.clouds.color, 0.6 * look.clouds.cover);
  return c;
}

// (colours by their distance in RGB, a unit a just-seen step; the params by their share of a range)
const colourGap = (a, b) => {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * 20;
};
export function lookDistance(a, b) {
  if (a.family !== b.family) return 100;
  let d = 0;
  for (const k of Object.keys(a.pal)) d += colourGap(a.pal[k], b.pal[k]);
  for (const k of Object.keys(a.p)) {
    const span = Math.max(1e-6, Math.abs(a.p[k]) + Math.abs(b.p[k]));
    d += (2 * Math.abs(a.p[k] - b.p[k])) / span;
  }
  d += 4 * Math.abs((a.clouds?.cover ?? 0) - (b.clouds?.cover ?? 0));
  if (String(a.flags) !== String(b.flags)) d += 2;
  return d;
}
