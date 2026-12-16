// What makes a generated planet its own: its colours, its land's character,
// its sky, weather, flora, fauna, a rare exotic touch and the kinds of place
// on it. A function of the planet's row alone (no sibling is read), so the
// universe and the flight, with any siblings known or none, describe the same
// planet (the endless universe's spec, section E).
//
// Rows outside Astra use the colour tables below. Siblings never look alike: a planet's dominant colour is one slot of its
// family's table, chosen by its index in its system through a shuffle seeded
// by the system, so two siblings of one family take different slots; the
// table keeps every family's slots apart, so siblings of two families do
// too. In the systems the roster's seeded planets sit in, the generated ones
// take only the slots clear of their seeded siblings' template colours. A
// rogue world (a row with `rogue: true`) has none: its own id seeds its shuffle.
//
// Each aspect draws from its own stream (the planet's seed xor a salt), so a
// new aspect never moves another.
//
// Pure: runs in Node and in a worker. Shared by the universe, which draws each planet with
// it, and the landings, which build its ground from it.
//
//   FAMILIES[family] → { slots: [[hue°, lightness]…], sat: [lo, hi] }
//   SLOT_JITTER → { hue, light }: how far a planet's colour strays from its slot
//   colourDistance([h, l], [h, l]) → hypot(Δh/15, Δl/0.08), Δh round the circle
//   dominantOf(palette, water = null) → [h, l] of the mix of low and high (or the water's colour)
//   varietyOf(row) → { family, dominant, palette, water, character, sky, weather, flora,
//     fauna, exotic, poiKinds, settled, sea } (character: { kind, sea, peaks, rough: its hills' scale, scale: its shapes' size };
//     settled: a forest or ocean world with people on it, SETTLED of them)

import { coloursOf, weatherOf } from './worldProfile.js';
import { fold, hash64 } from './hash64.js';
import { seeded } from '../seeded.js';
import { canonicalId } from './planetIds.js';
import { SEEDED_DOMINANT, SEEDED_EXPANSE, TERRAIN, familyOf } from './worldTables.js';


// ── colour ──
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapHue = (h) => ((h % 360) + 360) % 360;

export function hexOf(h, s, l) {
  h = wrapHue(h);
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function hslOf([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [wrapHue(h * 60), s, l];
}

export function colourDistance([h1, l1], [h2, l2]) {
  const dh = Math.abs(wrapHue(h1 - h2));
  return Math.hypot(Math.min(dh, 360 - dh) / 15, (l1 - l2) / 0.08);
}

export function dominantOf(palette, water = null) {
  if (water?.colour) {
    const [h, , l] = hslOf(rgbOf(water.colour));
    return [h, l];
  }
  const a = rgbOf(palette.low);
  const b = rgbOf(palette.high);
  const [h, , l] = hslOf(a.map((v, i) => (v + b[i]) / 2));
  return [h, l];
}

// ── the slots ──
const grid = (hues, lights) => hues.flatMap((h) => lights.map((l) => [h, l]));
const GAS = { slots: [...grid([266, 289, 312], [0.55, 0.67]), ...grid([20, 42], [0.94])], sat: [0.25, 0.55] };
export const FAMILIES = {
  lava: { slots: grid([335, 0, 25, 50], [0.1, 0.21]), sat: [0.15, 0.35] },
  rock: { slots: grid([335, 0, 25, 50], [0.33, 0.45]), sat: [0.1, 0.45] },
  desert: { slots: grid([20, 42, 64], [0.58, 0.7, 0.82]), sat: [0.35, 0.6] },
  forest: { slots: grid([85, 108, 131, 154], [0.26, 0.38]), sat: [0.3, 0.55] },
  ocean: { slots: grid([178, 200, 222, 244], [0.28, 0.4]), sat: [0.4, 0.7] },
  ice: { slots: grid([178, 200, 222, 244], [0.72, 0.86]), sat: [0.25, 0.6] },
  gas: GAS,
  ringed: GAS,
};
export const SLOT_JITTER = { hue: 2, light: 0.01 };
const JITTER = Math.hypot(SLOT_JITTER.hue / 15, SLOT_JITTER.light / 0.08);

// one stream an aspect
const SALT = { palette: 0x1f3a5b7d, character: 0x2c4e6a80, sky: 0x3d5f7b91, weather: 0x4e608ca2, flora: 0x5f719db3, fauna: 0x6082aec4, exotic: 0x7193bfd5, poi: 0x82a4c0e6, water: 0x93b5d1f7, settled: 0xb5d7e319, sea: 0xc6e8f42b };
const streamOf = (row, aspect) => seeded(fold(BigInt(row.seed)) ^ SALT[aspect]);
const between = (rnd, [a, b]) => a + rnd() * (b - a);
function weighted(rnd, table) {
  const entries = Object.entries(table);
  let r = rnd() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of entries) if ((r -= w) < 0) return k;
  return entries[entries.length - 1][0];
}

function shuffled(n, seed) {
  const rnd = seeded(fold(seed));
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const SEEDED_BY_SYSTEM = new Map();
for (const [id, type] of SEEDED_EXPANSE) {
  const key = id.slice(0, id.lastIndexOf(':'));
  if (!SEEDED_BY_SYSTEM.has(key)) SEEDED_BY_SYSTEM.set(key, []);
  SEEDED_BY_SYSTEM.get(key).push(SEEDED_DOMINANT[type]);
}

// the planet's slot, from its id alone: [h, l] before the jitter. A rogue world has no system
// and no siblings: its own id keys the shuffle, and it takes the first slot of it
function slotOf(id, family, alone = false) {
  const key = alone ? id : id.slice(0, id.lastIndexOf(':'));
  const index = alone ? 0 : Number(id.slice(id.lastIndexOf(':') + 1));
  const seededHere = SEEDED_BY_SYSTEM.get(key) ?? [];
  let slots = FAMILIES[family].slots;
  let at = index;
  if (seededHere.length && id.split(':').length === 4) {
    slots = slots.filter((s) => seededHere.every((t) => colourDistance(s, t) >= 1 + 2 * JITTER));
    at = index - seededHere.length;
  }
  const perm = shuffled(slots.length, hash64('slots', key));
  const slot = slots[perm[((at % slots.length) + slots.length) % slots.length]];
  // (past its family's slots, a sibling takes the same slot with the family's whole band of light moved
  // clear of itself, so a ninth moon never wears the first's colour: rock and ice, a planet's only
  // moons, hold sixteen apart; a system's planets stop at seven)
  const past = OVERFLOW_LIGHT[family];
  return at >= slots.length && past != null ? [slot[0], slot[1] + past] : slot;
}
// (rock's 0.33 and 0.45 up to 0.57 and 0.69; ice's 0.72 and 0.86 down to 0.48 and 0.62)
const OVERFLOW_LIGHT = { rock: 0.24, ice: -0.24 };

// ── the tables ──
// (every family wears most of the eight, its own the likeliest: an ice world may be a snow erg,
// a forest world a canyonland, an ocean's islands a range's crests)
const CHARACTER_WEIGHTS = {
  rock: { craters: 3, mesas: 2, canyons: 2, ridges: 1.5, plateaus: 1.5, dunes: 0.6, continents: 0.6 },
  ice: { ridges: 2, plateaus: 2, continents: 2, craters: 1.5, canyons: 1, mesas: 0.7, dunes: 0.7 },
  desert: { dunes: 3, mesas: 2, canyons: 2, plateaus: 1, craters: 1, ridges: 1 },
  forest: { continents: 3, ridges: 1.5, archipelago: 1.5, plateaus: 1, canyons: 1, mesas: 0.6 },
  lava: { ridges: 2, craters: 2, canyons: 1.5, continents: 1, plateaus: 1, mesas: 0.6 },
  ocean: { archipelago: 3, continents: 2, ridges: 0.8, plateaus: 0.6 },
};
// how much of an ocean world is sea, whatever its land's kind: an ocean's ridges are island arcs
const OCEAN_SEA = [0.6, 0.82];
// a land's own size: the character's shapes (a mesa's width, a crater's, a dune's wavelength)
// drawn this much larger or smaller, so two worlds of one kind differ in shape, not only colour
const FEATURE_SCALE = [0.65, 1.5];

// hue, [skyLow L, S], [skyHigh L, S], haze, clouds
const SKIES = {
  ice: { hue: [195, 215], low: [0.88, 0.3], high: [0.62, 0.45], haze: [0.1, 0.4], clouds: [0.2, 0.5], cloud: '#f2f4f6' },
  desert: { hue: [200, 215], low: [0.82, 0.45], high: [0.58, 0.5], haze: [0.2, 0.5], clouds: [0, 0.2], cloud: '#d8c4a0' },
  forest: { hue: [190, 210], low: [0.86, 0.35], high: [0.55, 0.55], haze: [0.1, 0.35], clouds: [0.3, 0.7], cloud: '#f2f4f6' },
  ocean: { hue: [185, 205], low: [0.88, 0.35], high: [0.55, 0.6], haze: [0.1, 0.3], clouds: [0.4, 0.8], cloud: '#f2f4f6' },
  lava: { hue: [10, 25], low: [0.32, 0.55], high: [0.1, 0.5], haze: [0.6, 0.9], clouds: [0.1, 0.3], cloud: '#5a5048' },
  rock: { hue: 'ground', low: [0.7, 0.25], high: [0.4, 0.3], haze: [0.2, 0.5], clouds: [0, 0.1], cloud: '#d8c4a0' },
  gas: { hue: 'dominant', low: [0.85, 0.4], high: [0.6, 0.5], haze: [0.4, 0.7], clouds: [0.7, 1], cloud: 'high' },
};
const WEATHER = {
  ice: { snow: 3, none: 2 },
  desert: { dust: 3, none: 2 },
  lava: { ash: 4, none: 1 },
  forest: { rain: 3, spores: 1, none: 2 },
  ocean: { rain: 3, none: 2 },
  rock: { dust: 1, none: 3 },
  gas: { none: 1 },
};
const FLORA = {
  forest: [['forest', [0.8, 1.6]], ['temperate', [0.6, 1.2]]],
  ocean: [['ocean', [0.4, 1]]],
  desert: [['desert', [0.1, 0.5]]],
  ice: [['ice', [0, 0.3]]],
  lava: [['volcanic', [0, 0.3]]],
  rock: [['desert', [0, 0.2]]],
};
const FAUNA_DENSITY = { ice: [1, [0.3, 1]], desert: [1, [0.2, 0.8]], forest: [1, [0.6, 1.4]], ocean: [1, [0.4, 1]], rock: [0.2, [0.2, 0.5]], lava: [0.1, [0.2, 0.4]] };
const BODIES = { beast: ['herd', [4, 8]], flyer: ['flock', [4, 8]], walker: ['wander', [1, 3]] };
export const EXOTICS = ['crystal', 'glowing', 'floating', 'spires'];
const POI_COUNT = { 0: 1, 1: 3, 2: 3, 3: 2 };
const POI_KINDS = { ruins: 3, wreck: 2, outpost: 2, monolith: 1, signal: 2 };

// the palette round the slot: low and high either side of it (so their mix is the slot's
// colour), a per-planet spread of hue and light between them, a rock and an accent
function paletteOf(family, [h, l], rnd) {
  // (a pale colour keeps its hue through #rrggbb only with chroma enough: at lightness 0.95 a
  // saturation of 0.3 leaves a dozen levels, and the hue drifts several degrees)
  const s = Math.max(between(rnd, FAMILIES[family].sat), l > 0.85 ? 0.75 : 0);
  const spread = between(rnd, [12, 40]) * (rnd() < 0.5 ? -1 : 1);
  const dl = between(rnd, [0.06, 0.13]);
  const rockHue = between(rnd, [-35, 35]);
  const accentHue = between(rnd, [-40, 40]);
  if (family === 'ocean') {
    // its land is sand, drawn from the desert's range; its accent is its water
    const sh = between(rnd, [20, 64]);
    const ss = between(rnd, FAMILIES.desert.sat);
    const sl = between(rnd, [0.58, 0.82]);
    const water = hexOf(h, s, l);
    return { low: hexOf(sh - spread / 2, ss, sl - dl), high: hexOf(sh + spread / 2, 0.9 * ss, sl + dl), rock: hexOf(sh + rockHue, 0.5 * ss, 0.55 * sl), accent: water, deep: hexOf(sh, ss, 0.7 * sl) };
  }
  const accent = {
    lava: () => hexOf(between(rnd, [10, 45]), 1, 0.55),
    forest: () => hexOf(h + 25 + accentHue / 2, s + 0.1, l + 0.12),
    desert: () => hexOf(h - 12 + accentHue, s, l - 0.1),
    rock: () => hexOf(h + 15 + accentHue, s + 0.1, l + 0.15),
    ice: () => hexOf(h + accentHue, s + 0.1, l - 0.1),
  }[family] ?? (() => hexOf(h + 40 + accentHue, s, l));
  // low and high round an aim, the aim moved until their mix is the planet's colour: a mix of two
  // #rrggbb's of different chroma leans toward the stronger, and a pale or dark end clamps, so
  // drawn round the slot itself the mix drifted up to 1.5 off it and siblings met (found on
  // claude/trusting-sagan-tda0fm, the endless universe's first branch)
  const d = Math.min(dl, Math.max(0.01, l - 0.02), Math.max(0.01, 0.98 - l));
  const pair = (ah, al) => ({ low: hexOf(ah - spread / 2, s, al - d), high: hexOf(ah + spread / 2, 0.9 * s, al + d) });
  let [ah, al] = [h, l];
  let ends = pair(ah, al);
  for (let i = 0; i < 6; i++) {
    const [mh, ml] = dominantOf(ends);
    const dh = ((h - mh + 540) % 360) - 180;
    if (Math.abs(dh) < 0.05 && Math.abs(l - ml) < 0.0005) break;
    ah += dh;
    al += l - ml;
    ends = pair(ah, al);
  }
  return { ...ends, rock: hexOf(h + rockHue, 0.5 * s, 0.6 * l), accent: accent(), deep: hexOf(h, s, 0.7 * l) };
}

// an exotic world wears it in its accent and rock (never its low and high, which the sibling
// distance holds): crystal's facets, a glow, a lift's pale stone, spires of another colour
function exoticPalette(palette, exotic, [h, l], rnd) {
  const off = between(rnd, [140, 220]);
  if (exotic === 'crystal') return { ...palette, accent: hexOf(h + off, 0.85, 0.66), rock: hexOf(h + off + 20, 0.55, 0.45) };
  if (exotic === 'glowing') return { ...palette, accent: hexOf(h + off, 1, 0.58) };
  if (exotic === 'floating') return { ...palette, accent: hexOf(h + off / 3, 0.5, Math.min(0.9, l + 0.2)) };
  if (exotic === 'spires') return { ...palette, rock: hexOf(h + off, 0.45, 0.3) };
  return palette;
}

function waterOf(family, palette, row) {
  if (family === 'ocean') return { kind: 'sea', colour: palette.accent };
  if (family === 'forest') {
    const rnd = streamOf(row, 'water');
    // (a forest world's sea its own: teal to deep blue, clear to dark)
    return { kind: 'sea', colour: hexOf(between(rnd, [168, 236]), between(rnd, [0.35, 0.6]), between(rnd, [0.22, 0.36])) };
  }
  if (family === 'lava') return { kind: 'lava' };
  return null;
}

const ALIEN_SKY = 0.35;
// how many living worlds are settled
export const SETTLED = 0.4;

function skyOf(family, row, palette, dominant) {
  const t = SKIES[family === 'ringed' ? 'gas' : family];
  const rnd = streamOf(row, 'sky');
  const native = t.hue === 'ground' ? dominant[0] + between(rnd, [-15, 15]) : t.hue === 'dominant' ? dominant[0] + 20 : between(rnd, t.hue);
  // about one sky in three is another world's colour altogether: green, rose, amber, violet
  const alien = family !== 'gas' && family !== 'ringed' && rnd() < ALIEN_SKY;
  const hue = alien ? between(rnd, [0, 360]) : native;
  const sat = alien ? 1.5 : 1;
  const low = hexOf(hue, t.low[1] * sat, t.low[0]);
  const high = hexOf(hue + (alien ? between(rnd, [-30, 30]) : 0), t.high[1] * sat, t.high[0]);
  return {
    low,
    high,
    haze: between(rnd, t.haze),
    clouds: between(rnd, t.clouds),
    cloudColour: t.cloud === 'high' ? palette.high : t.cloud,
    rings: Boolean(row.rings),
    moons: row.moons ?? 0,
  };
}

function faunaOf(family, row, palette) {
  const d = FAUNA_DENSITY[family];
  if (!d) return null;
  const rnd = streamOf(row, 'fauna');
  const density = rnd() < d[0] ? between(rnd, d[1]) : 0;
  const bodies = Object.keys(BODIES);
  const n = 1 + Math.floor(rnd() * 3);
  const plans = [];
  for (let i = 0; i < n; i++) {
    const body = bodies.splice(Math.floor(rnd() * bodies.length), 1)[0];
    const [role, group] = BODIES[body];
    plans.push({ body, role, tint: rnd() < 0.5 ? palette.rock : palette.accent, group });
  }
  return { density, plans };
}

function poiKindsOf(family, row) {
  if (family === 'gas' || family === 'ringed') return [];
  const rnd = streamOf(row, 'poi');
  const count = Number(weighted(rnd, POI_COUNT));
  const weights = { ...POI_KINDS };
  const held = row.system?.faction?.id && row.system.faction.id !== 'independent';
  if (held) weights.outpost *= 2;
  if (row.system?.hazard === 'pirates') weights.wreck *= 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    const k = weighted(rnd, weights);
    out.push(k);
    delete weights[k];
  }
  return out;
}

// A world's own sea (an ocean's or a forest's), from a stream of its own so nothing else moves: its
// kind leans on its other traits (an archipelago tropical, an exotic world murky), its colours turned
// from its water by the kind, each a little its own; its chop from its weather. Read from space for
// its shallows, deep and caps (./planetLook.js) and on the ground for its colour, glint and clarity.
//   kind: tropical | open | cold | glassy | murky; shallow, deep: '#rrggbb'; chop 0..1;
//   rough: the ground sea's roughness; clear: its opacity; caps: the least polar cap from space
export const SEA_KINDS = { tropical: 3, open: 3, cold: 2, glassy: 1.5, murky: 1 };
const MURK_HUES = [80, 40, 285];
function seaOf(family, water, character, weather, exotic, rnd) {
  if (!water?.colour || (family !== 'ocean' && family !== 'forest')) return null;
  const weights = { ...SEA_KINDS };
  if (character?.kind === 'archipelago') weights.tropical += 2;
  if (exotic) weights.murky += 6;
  const kind = weighted(rnd, weights);
  const [h0, s0, l0] = hslOf(rgbOf(water.colour));
  // (each sea a little its own within its kind: its hue, light and colour's strength, and how far
  // its shallows stand from its deep)
  const dh = between(rnd, [-20, 20]);
  const dl = between(rnd, [-0.06, 0.06]);
  const ds = between(rnd, [-0.12, 0.12]);
  const gap = between(rnd, [-0.05, 0.05]);
  const murk = MURK_HUES[Math.floor(rnd() * MURK_HUES.length)];
  const [shallow, deep] = {
    tropical: () => [hexOf(176 + dh, 0.6 + ds, 0.5 + dl + gap), hexOf(h0 + dh, Math.max(s0, 0.55) + ds, 0.22 + dl)],
    open: () => [hexOf(h0 + dh, s0 + ds, l0 + 0.04 + dl + gap), hexOf(h0 + 8 + dh, 0.62 + ds, 0.13 + dl / 2)],
    cold: () => [hexOf(198 + dh, 0.26 + ds / 2, 0.44 + dl + gap), hexOf(205 + dh, 0.3 + ds / 2, 0.2 + dl)],
    glassy: () => [hexOf(h0 + dh, s0 * 0.85 + ds, l0 + 0.16 + dl + gap), hexOf(h0 + dh, s0 + ds, 0.26 + dl)],
    murky: () => [hexOf(murk + dh, 0.34 + ds / 2, 0.36 + dl + gap), hexOf(murk + dh, 0.38 + ds / 2, 0.17 + dl)],
  }[kind]();
  const wind = weather?.kind === 'rain' || weather?.kind === 'storm' ? 0.35 * (weather.amount ?? 0.5) : 0;
  const chop = Math.round(Math.min(1, (between(rnd, [0, 0.55]) + wind) * (kind === 'glassy' ? 0.3 : 1)) * 100) / 100;
  const clear = { glassy: 0.78, tropical: 0.8, open: 0.86, cold: 0.88, murky: 0.95 }[kind];
  const caps = kind === 'cold' ? Math.round(between(rnd, [0.12, 0.24]) * 100) / 100 : 0;
  return { kind, shallow, deep, chop, rough: Math.round((0.04 + 0.26 * chop) * 100) / 100, clear, caps };
}

// Astra fixes the colours and weather before the map draws its first disc.
// Use the same data as the spec without importing flight or making terrain.
function fromProfile(row) {
  const o = row.astra;
  const family = familyOf(row.type);
  const { palette, sky } = coloursOf(o, row);
  const wet = o.k === 1 || (o.ocean ?? 0) > 0;
  const water = wet ? { kind: 'sea', colour: palette.deep } : family === 'lava' ? { kind: 'lava' } : null;
  const character = { kind: 'astra', sea: o.ocean ?? 0, peaks: 300, rough: 1, scale: 1 };
  return {
    family, dominant: dominantOf(palette, water), palette, water, character, sky,
    weather: weatherOf(o), flora: null, fauna: null, exotic: null,
    poiKinds: poiKindsOf(family, row), settled: false, sea: null,
  };
}

export function varietyOf(row) {
  if (row.address && row.astra) return fromProfile(row);
  const id = canonicalId(row.id) ?? String(row.id).toLowerCase();
  const family = row.type === 'ringed' ? 'ringed' : familyOf(row.type);
  const palRnd = streamOf(row, 'palette');
  const slot = slotOf(id, family, row.rogue === true);
  const dominant = [wrapHue(slot[0] + (palRnd() * 2 - 1) * SLOT_JITTER.hue), slot[1] + (palRnd() * 2 - 1) * SLOT_JITTER.light];
  const palette = paletteOf(family, dominant, palRnd);
  const water = waterOf(family, palette, row);
  const charRnd = streamOf(row, 'character');
  const kind = CHARACTER_WEIGHTS[family] ? weighted(charRnd, CHARACTER_WEIGHTS[family]) : null;
  const character = kind && { kind, sea: between(charRnd, TERRAIN[kind].sea), peaks: between(charRnd, TERRAIN[kind].peaks), rough: Math.round(between(charRnd, [0.5, 1.8]) * 100) / 100 };
  if (character) {
    // (drawn after the first four, so they stand as they were for a planet whose kind did)
    character.scale = Math.round(between(charRnd, FEATURE_SCALE) * 100) / 100;
    if (family === 'ocean') character.sea = Math.max(character.sea, between(charRnd, OCEAN_SEA));
  }
  const sky = skyOf(family, row, palette, dominant);
  palette.skyLow = sky.low;
  palette.skyHigh = sky.high;
  const exRnd = streamOf(row, 'exotic');
  // (a giant has no ground for crystals, islands or spires: its one exotic is a glow, as rare)
  const giant = family === 'gas' || family === 'ringed';
  const rare = exRnd() < 0.05;
  const pick = EXOTICS[Math.floor(exRnd() * EXOTICS.length)];
  const exotic = rare ? (giant ? 'glowing' : pick) : null;
  Object.assign(palette, exoticPalette(palette, exotic, dominant, exRnd));
  const wRnd = streamOf(row, 'weather');
  const weather = exotic === 'glowing' ? { kind: 'spores', amount: between(wRnd, [0.2, 1]) } : { kind: weighted(wRnd, WEATHER[family === 'ringed' ? 'gas' : family]), amount: between(wRnd, [0.2, 1]) };
  if (weather.kind === 'none') weather.amount = 0;
  const fl = FLORA[family];
  let flora = null;
  if (fl) {
    const rnd = streamOf(row, 'flora');
    const [fam, range] = fl[Math.floor(rnd() * fl.length)];
    flora = { family: fam, density: between(rnd, range), pick: rnd() };
  }
  // (a living world with people on it: its towns lit by night from space, ./planetLook.js. Its own
  // stream, so nothing above moves)
  const settled = (family === 'forest' || family === 'ocean') && streamOf(row, 'settled')() < SETTLED;
  // (its sea: its own stream, so nothing above moves)
  const sea = seaOf(family, water, character, weather, exotic, streamOf(row, 'sea'));
  return { family, dominant, palette, water, character, sky, weather, flora, fauna: faunaOf(family, row, palette), exotic, poiKinds: poiKindsOf(family, row), settled, sea };
}
