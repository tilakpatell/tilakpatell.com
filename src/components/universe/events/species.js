// Who lives out there, as rules: the universe's wildlife by kind, each with
// a place it lives, a temper of its own (temper.js: how it takes a pilot)
// and a look, so a herd crossing the Rime is rays that bolt, one in a
// Graveyard is stone grazers that guard their ground, and a Star Wars crew
// meets the purrgil it knows. Pure (no React, DOM or three.js), tested in
// Node.
//
// Each kind has a role in what's out there (the research: a species is
// told apart by its silhouette at range, lives where its food is, and how it
// takes you follows from what it is), never a reskin of another:
// - purrgil: the Star Wars crews' own, travellers between stars; aloof, and
//   shot at they go into hyperspace one after another
// - whale (drift whales): grazers of the gas, at home in the reefs and the
//   deep; curious, a slow ship is paced by the nearest, a fast or armed one
//   sends the pod diving
// - ray (rime rays): schooling gliders of the ice; skittish, they keep away
//   from a ship by more the faster it comes, and bolt as one
// - grazer (stone grazers): rock-eaters of the wrecks' and the works' fields;
//   territorial, a ship that comes in hard or shoots near is charged by the
//   biggest, which stops short and goes back
// - jelly (lantern jellies): drifters that live on light; drawn to a ship's
//   lamps when it comes slowly, their pulses falling into step, and a boost
//   or a shot through them is a flash and a scatter
// - skitter (ember skitters): a nebula's swarms, drawn to a drive's heat;
//   a ship that boosts through is circled for a while, a shot scatters them
//
// SPECIES: { [id]: { id, one, many, model, temper, painted, colours, note, startled, drawn? } }:
//   `one` and `many` its names, `model` the prop it's drawn with (meshyProps.js's PROPS),
//   `temper` temper.js's row, `painted` whether the map paints it (creatureLook.js: a model with no
//   maps of its own) in `colours` ({ back, belly, glow }), `note` what the HUD says on sighting
//   it, `startled` what it says when they take fright, `drawn` when they come to you
// MIGRANTS, DWELLERS: { [region kind]: { [species]: weight } } (and `other` for anywhere else):
//   who a migration is and who a herd of the Expanse is, by the kind of space
// SIDE_MIGRANTS: { [side's leviathan]: { [species]: weight } }: a side's own, added
// pick(weights, u) → the species u (0 … 1) falls on, walking the weights in their order
// migrantOf({ region, side, u }) → a migration's species
// dwellerOf({ region, u }) → a herd's species (u from the row's own seed: the same for every pilot)
// BLOOM_TINTS: { [region kind]: [from, to] } and bloomTints(region) → a bloom's two colours there
// shade(species, up, out = [r, g, b]) → out: the colour at a point whose normal is `up` (−1 … 1)
//   along the creature's up: dark above and pale below (countershading, as a sea animal is), in
//   linear 0 … 1

export const SPECIES = Object.freeze({
  purrgil: Object.freeze({
    id: 'purrgil',
    one: 'purrgil',
    many: 'purrgil',
    model: 'purrgil',
    temper: 'jumper',
    painted: true,
    colours: Object.freeze({ back: '#4a3f8a', belly: '#b9b4d8', glow: '#7fd8ff' }),
    note: 'Purrgil, crossing. They go where hyperspace goes.',
    startled: 'The purrgil jump, one after another.',
  }),
  whale: Object.freeze({
    id: 'whale',
    one: 'drift whale',
    many: 'drift whales',
    model: 'creature',
    temper: 'curious',
    painted: false,
    colours: Object.freeze({ back: '#2f4a5c', belly: '#9fc3cf', glow: '#8ff0ff' }),
    note: 'Drift whales. Come in slowly and one may come to look.',
    startled: 'The drift whales sound and dive.',
    drawn: 'A drift whale turns to pace you.',
  }),
  ray: Object.freeze({
    id: 'ray',
    one: 'rime ray',
    many: 'rime rays',
    model: 'ray',
    temper: 'skittish',
    painted: true,
    colours: Object.freeze({ back: '#2d4d6b', belly: '#d6eef9', glow: '#9fe8ff' }),
    note: 'Rime rays. They bolt from anything fast.',
    startled: 'The rime rays wheel away as one.',
  }),
  grazer: Object.freeze({
    id: 'grazer',
    one: 'stone grazer',
    many: 'stone grazers',
    model: 'grazer',
    temper: 'territorial',
    painted: false,
    colours: Object.freeze({ back: '#5b4a3c', belly: '#8d7c6a', glow: '#ffb040' }),
    note: 'Stone grazers. Keep it slow: they guard their ground.',
    startled: 'The biggest grazer turns and comes at you.',
  }),
  jelly: Object.freeze({
    id: 'jelly',
    one: 'lantern jelly',
    many: 'lantern jellies',
    model: 'jelly',
    temper: 'drawn',
    painted: true,
    colours: Object.freeze({ back: '#5aa8d8', belly: '#d8c4ff', glow: '#9ff6ff' }),
    note: 'Lantern jellies. Ease off and they come to your lights.',
    startled: 'The jellies flash and scatter.',
    drawn: 'The jellies drift in, pulsing together.',
  }),
  skitter: Object.freeze({
    id: 'skitter',
    one: 'ember skitter',
    many: 'ember skitters',
    model: 'skitter',
    temper: 'seeker',
    painted: true,
    colours: Object.freeze({ back: '#2a1d1a', belly: '#7a4426', glow: '#ff9a3c' }),
    note: 'Ember skitters. They chase a hot drive.',
    startled: 'The skitters scatter.',
    drawn: 'Skitters, circling your drive.',
  }),
});

// (who a migration is: the rays in the ice and the nursery's cold edges, the whales in the
// reefs and the deep; somewhere else as likely either)
export const MIGRANTS = Object.freeze({
  reef: Object.freeze({ whale: 3, ray: 1 }),
  deep: Object.freeze({ whale: 3, ray: 0.5 }),
  ice: Object.freeze({ ray: 4, whale: 1 }),
  cradle: Object.freeze({ ray: 2, whale: 1 }),
  other: Object.freeze({ whale: 2, ray: 1 }),
});
// (a side's own, beside whatever lives there: the Star Wars crews meet the purrgil they know)
export const SIDE_MIGRANTS = Object.freeze({ purrgil: Object.freeze({ purrgil: 4 }) });
// (a herd of the Expanse: the grazers where there are wrecks and works to graze, the rays in
// the ice, the whales where the gas is)
export const DWELLERS = Object.freeze({
  reef: Object.freeze({ whale: 3, ray: 1 }),
  deep: Object.freeze({ whale: 3 }),
  ice: Object.freeze({ ray: 3, whale: 1 }),
  grave: Object.freeze({ grazer: 3, whale: 1 }),
  forge: Object.freeze({ grazer: 3, ray: 1 }),
  haven: Object.freeze({ grazer: 2, ray: 1 }),
  cradle: Object.freeze({ ray: 2, grazer: 1 }),
  other: Object.freeze({ whale: 2, grazer: 1, ray: 1 }),
});

const kindOf = (region) => region?.kind ?? null;
const tableFor = (table, region) => table[kindOf(region)] ?? table.other;

export function pick(weights, u) {
  const rows = Object.entries(weights).filter(([, w]) => w > 0);
  if (!rows.length) return null;
  const total = rows.reduce((s, [, w]) => s + w, 0);
  let r = Math.min(Math.max(u, 0), 1 - 1e-12) * total;
  for (const [id, w] of rows) if ((r -= w) < 0) return id;
  return rows[rows.length - 1][0];
}

export function migrantOf({ region = null, side = null, u = 0 } = {}) {
  const own = SIDE_MIGRANTS[side?.leviathan] ?? {};
  return pick({ ...tableFor(MIGRANTS, region), ...own }, u);
}

export const dwellerOf = ({ region = null, u = 0 } = {}) => pick(tableFor(DWELLERS, region), u);

// a bloom's colours where it is: the nursery's warm, the ice's pale, the reef's cyan to violet,
// the deep's blue, the graveyard's sickly green, the forge's sparks
export const BLOOM_TINTS = Object.freeze({
  cradle: Object.freeze(['#ffb067', '#ff6fa8']),
  ice: Object.freeze(['#bfe9ff', '#f2fbff']),
  reef: Object.freeze(['#7fd8ff', '#b48cff']),
  deep: Object.freeze(['#5f8bff', '#9b7bff']),
  grave: Object.freeze(['#9dffb0', '#d6ff7a']),
  forge: Object.freeze(['#ffcf6a', '#ff8a4a']),
  haven: Object.freeze(['#ff7f9f', '#b48cff']),
  other: Object.freeze(['#7fd8ff', '#b48cff']),
});
export const bloomTints = (region) => tableFor(BLOOM_TINTS, region);

// '#rrggbb' to linear 0 … 1
const linear = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
};
const LIN = new Map();
const lin = (hex) => {
  if (!LIN.has(hex)) LIN.set(hex, linear(hex));
  return LIN.get(hex);
};
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
// (the band where back meets belly: a lighter line along the flank, as a dolphin's)
const FLANK = 0.12;

export function shade(species, up, out = [0, 0, 0]) {
  const c = SPECIES[species]?.colours ?? SPECIES.whale.colours;
  const back = lin(c.back);
  const belly = lin(c.belly);
  const k = smooth(-0.35, 0.35, up);
  const flank = Math.max(0, 1 - Math.abs(up) / 0.25) * FLANK;
  for (let i = 0; i < 3; i++) out[i] = Math.min(1, belly[i] + (back[i] - belly[i]) * k + flank);
  return out;
}
