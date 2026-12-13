// The catalogue of things in space: the spec's 23 entries (section B), in its
// order, and the 32 kinds they are drawn as. For each kind it says the look,
// what's solid and where it may go, once, so the generator, the near and far
// layers and the cards read the same row. Pure (no three.js), so it runs in
// Node and in the worker.
//
// CATALOGUE: [{ n, name, kinds: string[] }], 25 rows (the spec's 23, a brown dwarf's and a quasar's); name is for tests and docs, never shown
// KINDS: { [kind]: { kind, n, body, disc, lit, tint: [paletteName, k], color: '#rrggbb', near, core } }
//   body: what's solid as one sphere, a share of the row's size, or null for no one sphere
//   disc: the far layer's disc, a share of size, or 0 for none
//   lit: whether the sun lights it (false for a lamp, a glow or a cloud of light)
//   near: false for the kinds others draw (systems, stations, nebulae, pockets, remnants, gargantuans)
//   core: whether it may sit in the core sector
// lookOf(kind) → { color, lit, disc }; an unknown kind reads as a rock: its colour, lit, disc 1
// solidOf(row, at = row.at) → { id, at, r, reach } | null: r = body × size, reach = 1.2 × r;
//   null where body is null, and for a kind the catalogue doesn't know (no wall nobody drew)
// rowSolids(row, at = row.at) → [{ id, at, r, reach }]: everything solid a row adds to the
//   solids, [solidOf(row, at)] or [] where that's null. Read this, never solidOf alone: a
//   fleet is solid ship by ship, not as one sphere, and its ships come in here.
// fleetLayout(row, at = row.at) → [{ k, at, heading, length }]: a fleet's ships (below)
// discRadius(kind, size, { core = false } = {}) → the far layer's disc radius, size × disc.
//   No far glow is bigger than its body (the owner keeps the old sky): a beacon's disc is its
//   own size, a comet's its nucleus and a little of its coma
// hexOf([r, g, b]) → '#rrggbb', from linear light (the inverse of palette.js's linearOf)
// PLANET_SIZE: the weighted mean of PLANET_TYPES' radius midpoints, what "a planet's size" means
// ROGUE_TYPES: [[type, weight]] a rogue world is drawn from; LORE_COUNT: the monoliths' lines
// traitsOf(row) → what a thing is, from its own seed: a rogue's { type, land }, a beacon's
//   { leads: 'distress' | 'treasure' }, a monolith's { lore }, a derelict's { trap }, a pulsar's
//   or magnetar's { spin, period, beam }, a quasar's { axis, jet } (its jets' length in sizes), a
//   brown dwarf's { warmth, bands }; {} for any other kind. Memoised by the row's seed
//   (the last 512), never by its id: a pocket universe's rows share id strings with the
//   shared universe's.
//
// Colours. Every kind is tinted from the palette's nine names, tint(name, k), so a frame
// holds one art. Lane 2's four lattice kinds (rock, ice, derelict, rogue) keep the colours
// they were drawn in before this catalogue: a lane doesn't recolour another's on the way
// past. Their tint is the palette's nearest, kept for the record; their color is lane 2's.
//
// What's solid. The lattice kinds are solid at their size; a comet's nucleus at its size,
// a pulsar or magnetar at a quarter, a forming star's core at 0.12, a rig at 0.6 and a
// shipyard at half. A station's solid is lane 3's, a gargantuan's parts their own.
// Passable on purpose:
// - a storm: you fly in, and its drain is the point
// - a herd and a swarm: they are animals, and the site's leviathans aren't solid either.
//   They swim, so a solid at a frame or two a second would shove the ship through itself,
//   and their drawn count is cut by the tier, so a solid creature would be an invisible
//   wall on a phone
// - battle debris: hull plates and girders a few units across, drawn for salvage
// - a field: its rocks join the rock fields' registry when it's near, so the hull and the
//   bolts meet them as they meet the belt's
// - a pocket and a remnant: clouds
// - a wormhole: its throat is the way through

import { PALETTE, tint } from '../../universe/shared/space';
import { hash64, range, rngOf, weighted } from './seed';
import { PLANET_TYPES } from './tables';

export const CATALOGUE = Object.freeze(
  [
    [1, 'star systems', ['system']],
    [2, 'rogue planets', ['rogue']],
    [3, 'comets', ['comet']],
    [4, 'asteroid and ice fields', ['field', 'icefield', 'rock', 'ice']],
    [5, 'nebula pockets', ['pocket', 'nebula']],
    [6, 'pulsars and magnetars', ['pulsar', 'magnetar']],
    [7, 'supernova remnants', ['remnant']],
    [8, 'forming stars', ['protostar']],
    [9, 'ion storms', ['storm']],
    [10, 'wormholes', ['wormhole']],
    [11, 'stations', ['station']],
    [12, 'outposts', ['outpost']],
    [13, 'derelicts', ['derelict']],
    [14, 'debris fields', ['debris']],
    [15, 'fleets at anchor', ['fleet']],
    [16, 'mining rigs', ['rig']],
    [17, 'beacons', ['beacon']],
    [18, 'relay arrays', ['relay']],
    [19, 'monoliths', ['monolith']],
    [20, 'shipyards', ['shipyard']],
    [21, 'herds', ['herd']],
    [22, 'swarms', ['swarm']],
    [23, 'gargantuans', ['hole', 'arc', 'hulk', 'giant', 'dyson']],
    // (the generated-planets lane's, 2026-11-20: after the spec's 23)
    [24, 'brown dwarfs', ['dwarf']],
    [25, 'quasars', ['quasar']],
  ].map(([n, name, kinds]) => Object.freeze({ n, name, kinds: Object.freeze(kinds) })),
);

const LANE2 = { rock: '#8a8178', ice: '#cfe3ee', derelict: '#6d727c', rogue: '#4a3f38' };
// (a brown dwarf is too cool to shine but a dull ember red, a colour no tint of the palette's
// reaches: the one kind of the 25 given its own)
const OWN = { dwarf: '#7a2a1e' };
const LATTICE = ['rock', 'ice', 'derelict', 'rogue', 'outpost', 'beacon', 'relay', 'monolith'];
const OTHERS_DRAW = ['system', 'station', 'nebula', 'pocket', 'remnant', 'hole', 'arc', 'hulk', 'giant', 'dyson'];
const UNLIT = ['beacon', 'comet', 'pulsar', 'magnetar', 'protostar', 'storm', 'wormhole', 'swarm', 'dwarf', 'quasar'];
const CORE = [...LATTICE, 'field', 'icefield', 'comet', 'rig', 'system', 'station', 'nebula'];

// kind: [tint, body, disc]
const ROWS = {
  system: [['star', 0], null, 0],
  rogue: [['sky', 0.05], 1, 1],
  comet: [['star', 0], 1, 1.5],
  field: [['grey', 0.25], null, 0],
  icefield: [['engine', 0.6], null, 0],
  // (a lone rock's and an ice shard's body is twice its size, as scene/nearThings.js draws it: a ship meets the skin it sees)
  rock: [['grey', 0.15], 2, 1],
  ice: [['engine', 0.45], 2, 1],
  pocket: [['nebula', 0.15], null, 0],
  nebula: [['star', 0], null, 0],
  pulsar: [['engine', 0.5], 0.25, 0.5],
  magnetar: [['nebula', 0.5], 0.25, 0.5],
  remnant: [['engine', 0.2], null, 0],
  protostar: [['sun', 0.2], 0.12, 0.6],
  storm: [['engine', 0], null, 0],
  wormhole: [['nebula', 0.3], null, 0.6],
  station: [['star', 0], null, 0],
  outpost: [['bone', 0], 1, 1],
  derelict: [['grey', 0.1], 1, 1],
  debris: [['grey', 0.1], null, 0],
  fleet: [['bone', 0.2], null, 0.4],
  rig: [['sun', 0], 0.6, 1],
  beacon: [['shot', 0], 1, 1],
  relay: [['ink', 0.3], 1, 1],
  monolith: [['sky', 0.05], 1, 1],
  shipyard: [['bone', 0.3], 0.5, 0.8],
  herd: [['nebula', 0.4], null, 0],
  swarm: [['engine', 0.3], null, 0],
  hole: [['sun', 0], null, 0],
  arc: [['bone', 0], null, 0],
  hulk: [['grey', 0], null, 0],
  giant: [['sun', 0.3], null, 0],
  dyson: [['star', 0], null, 0],
  dwarf: [['shot', 0], 1, 1],
  quasar: [['engine', 0.7], 0.08, 0.35],
};

const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const byte = (c) => Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255);

export function hexOf(linear) {
  return `#${linear.map((c) => byte(c).toString(16).padStart(2, '0')).join('')}`;
}

const N = Object.fromEntries(CATALOGUE.flatMap((c) => c.kinds.map((k) => [k, c.n])));

export const KINDS = Object.freeze(
  Object.fromEntries(
    Object.entries(ROWS).map(([kind, [t, body, disc]]) => {
      if (!PALETTE[t[0]]) throw new Error(`${kind}'s tint ${t[0]} isn't one of the palette's names`);
      return [
        kind,
        Object.freeze({
          kind,
          n: N[kind],
          body,
          disc,
          lit: !UNLIT.includes(kind),
          tint: Object.freeze(t),
          color: LANE2[kind] ?? OWN[kind] ?? hexOf(tint(...t)),
          near: !OTHERS_DRAW.includes(kind),
          core: CORE.includes(kind),
        }),
      ];
    }),
  ),
);

const LOOKS = Object.fromEntries(
  Object.values(KINDS).map((k) => [k.kind, Object.freeze({ color: k.color, lit: k.lit, disc: k.disc })]),
);

export function lookOf(kind) {
  return Object.hasOwn(LOOKS, kind) ? LOOKS[kind] : LOOKS.rock;
}

export function solidOf(row, at = row.at) {
  const body = Object.hasOwn(KINDS, row.kind) ? KINDS[row.kind].body : null;
  if (body == null) return null;
  const r = body * row.size;
  return { id: row.id, at, r, reach: 1.2 * r };
}

export function rowSolids(row, at = row.at) {
  if (row.kind === 'fleet') return fleetLayout(row, at).map((sh) => ({ id: `${row.id}:s${sh.k}`, at: sh.at, r: 0.3 * sh.length, reach: 0.3 * sh.length }));
  const s = solidOf(row, at);
  return s ? [s] : [];
}

// A fleet's ships: a loose line abreast through `at`, all on one heading, the capital
// (ship 0, 0.48 × size long) in the middle and the escorts (0.16 × size) on alternate sides at
// 0.3, 0.6 and 0.9 × size along the line, each jittered by up to 0.03 × size. Every ship's
// sphere (0.3 × its length) is then within `size` of `at`, and no two overlap. The one place
// they are: the solids and the drawing both read it.
export function fleetLayout(row, at = row.at) {
  const rng = rngOf(hash64(row.seed, 'ships'));
  const heading = rng() * 2 * Math.PI;
  const side = [Math.cos(heading + Math.PI / 2), 0, Math.sin(heading + Math.PI / 2)];
  const out = [{ k: 0, at: [at[0], at[1], at[2]], heading, length: 0.48 * row.size }];
  for (let k = 1; k < row.ships; k++) {
    const along = (k % 2 ? 1 : -1) * [0.3, 0.6, 0.9][Math.floor((k - 1) / 2)] * row.size;
    const j = () => range(rng, -0.03, 0.03) * row.size;
    out.push({ k, at: [at[0] + side[0] * along + j(), at[1] + j(), at[2] + side[2] * along + j()], heading, length: 0.16 * row.size });
  }
  return out;
}

export function discRadius(kind, size) {
  return size * lookOf(kind).disc;
}

const PLANET_WEIGHT = PLANET_TYPES.reduce((s, p) => s + p.weight, 0);
export const PLANET_SIZE =
  PLANET_TYPES.reduce((s, p) => s + (p.weight * (p.radius[0] + p.radius[1])) / 2, 0) / PLANET_WEIGHT;

export const ROGUE_TYPES = Object.freeze([['rock', 4], ['ice', 3], ['desert', 1], ['gas', 2]]);
export const LORE_COUNT = 12;

const TRAITS = {
  rogue: (rng) => {
    const type = weighted(rng, ROGUE_TYPES, (x) => x[1])[0];
    return { type, land: type !== 'gas' };
  },
  beacon: (rng) => ({ leads: rng() < 0.6 ? 'distress' : 'treasure' }),
  monolith: (rng) => ({ lore: Math.floor(rng() * LORE_COUNT) }),
  derelict: (rng) => ({ trap: rng() < 1 / 6 }),
  pulsar: (rng) => spun(rng),
  magnetar: (rng) => spun(rng),
  // (its jets along its spin, fixed: a quasar's axis doesn't sweep)
  quasar: (rng) => ({ axis: spun(rng).spin, jet: range(rng, 6, 12) }),
  // (how warm it still is: the deeper the red, the older)
  dwarf: (rng) => ({ warmth: range(rng, 0.25, 1), bands: Math.round(range(rng, 3, 9)) }),
};
function spun(rng) {
  // (a direction even over the sphere: z even in [-1, 1], an even angle round it)
  const z = rng() * 2 - 1;
  const a = rng() * 2 * Math.PI;
  const r = Math.sqrt(1 - z * z);
  return { spin: [r * Math.cos(a), r * Math.sin(a), z], period: range(rng, 1.5, 6), beam: 25 };
}

const memo = new Map();
const MEMO = 512;
export function traitsOf(row) {
  const make = Object.hasOwn(TRAITS, row.kind) ? TRAITS[row.kind] : null;
  if (!make) return {};
  const key = `${row.kind}:${String(row.seed)}`;
  let t = memo.get(key);
  if (!t) {
    t = Object.freeze(make(rngOf(hash64(row.seed, 'traits'))));
    if (memo.size >= MEMO) memo.delete(memo.keys().next().value);
    memo.set(key, t);
  }
  return t;
}
