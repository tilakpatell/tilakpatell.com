// What a crash throws up that is the planet's own, and what a ring sprays,
// as plain numbers (no three.js), so it's tested in Node: crash.js and its
// node twin emit it (crashBits.js's createFlakes steps it), ringScene.js
// sprays a ring's.
//
// A crash's fire, dust and hull are the same everywhere; on top of them each
// place throws up what it is made of, drawn from one painted sheet of sixteen
// (flakeAtlas.js): the Office's paper, the music planet's notes in brass,
// Mount Doom's embers, Cybertron's energon, the six Stones' light, the blue
// crystal, the portal's goo, the Game Boy's pixels, Earth's leaves, the
// Caribbean's doubloons, a city's rubble, Hogwarts' feathers and its sparks;
// a station its pages; a ring its ice, its grit or its notes. Each kind
// tumbles by its own numbers: paper and leaves and feathers flutter and hang,
// coins and pixels spin fast and fall, embers rise. A flavour has a solid
// kind (lit, tumbling in the light) and a glowing one (added light, over the
// bloom), either or both.
//
//   CELLS, CELL, ATLAS, cellRect(kind) → { u0, v0, u1, v1 }: where a kind is on the sheet
//   MOTION[kind] → how it moves: { drag (1/s), fall (toward the body, × scale /s²), rise (away
//     from it), spin: [least, most] (rad/s), flutter (sideways sway, × scale), size: [least,
//     most] (× scale), life: [least, most] (s), speed: [least, most] (× scale /s), glow, prop (the
//     Meshy model it's drawn as from mid up, meshyProps.js's), cell (the sheet's it's drawn from till
//     then, when not its own name) }
//   CHUNK_PROPS: every model a kind is drawn as
//   FLAVOURS[id] → { solid, glow, tints: { solid: [#hex], glow: [#hex] }, count: { solid, glow } }
//   flavourOf(id) → a place's flavour, or null where it has none (the sun, a gate)
//   bodyFlavour({ giant, colour }) → a generated body's: a giant's ice, anything else's rock in its colour
//   ringFlavour(band, colours) → a ring's spray: ice and glints, grit, or the sitar's notes

import { byId } from './universes';

export const CELLS = Object.freeze(['paper', 'note', 'ember', 'energon', 'gem', 'crystal', 'goo', 'pixel', 'coin', 'leaf', 'rubble', 'star', 'ice', 'grit', 'feather', 'glass']);
export const CELL = Object.freeze(Object.fromEntries(CELLS.map((k, i) => [k, i])));
export const ATLAS = Object.freeze({ cols: 4, rows: 4, cell: 128 });

// where a kind is on the sheet, in uv (the sheet is painted top row first, and a canvas texture
// is flipped as it's sent, so row 0 is the top of v)
export function cellRect(kind) {
  const i = CELL[kind] ?? 0;
  const col = i % ATLAS.cols;
  const row = Math.floor(i / ATLAS.cols);
  return { u0: col / ATLAS.cols, v0: 1 - (row + 1) / ATLAS.rows, u1: (col + 1) / ATLAS.cols, v1: 1 - row / ATLAS.rows };
}

const m = (o) => Object.freeze({ drag: 1, fall: 0.3, rise: 0, spin: [2, 6], flutter: 0, size: [0.04, 0.08], life: [1.6, 2.6], speed: [0.6, 2], glow: false, prop: null, cell: null, ...o });
export const MOTION = Object.freeze({
  paper: m({ drag: 2.4, fall: 0.18, spin: [0.8, 2.6], flutter: 0.35, size: [0.06, 0.1], life: [2.6, 3.8], speed: [0.6, 1.8] }),
  note: m({ prop: 'note', drag: 1.4, fall: 0.1, rise: 0.08, spin: [0.5, 1.6], flutter: 0.15, size: [0.06, 0.1], life: [2, 3], speed: [0.5, 1.5] }),
  ember: m({ drag: 1.6, fall: 0, rise: 0.35, spin: [1, 3], flutter: 0.12, size: [0.02, 0.05], life: [1.4, 2.6], speed: [0.8, 2.4], glow: true }),
  energon: m({ drag: 1.1, fall: 0.25, spin: [2, 7], size: [0.03, 0.07], life: [1.6, 2.4], speed: [0.8, 2.2], glow: true }),
  gem: m({ drag: 1, fall: 0.15, spin: [1.5, 4], size: [0.04, 0.07], life: [1.8, 2.8], speed: [0.6, 1.8], glow: true }),
  crystal: m({ prop: 'blueshard', drag: 0.9, fall: 0.4, spin: [3, 9], size: [0.03, 0.07], life: [1.6, 2.4], speed: [0.8, 2.2] }),
  goo: m({ drag: 1.8, fall: 0.35, spin: [0.5, 2], size: [0.05, 0.1], life: [1.6, 2.6], speed: [0.6, 1.8], glow: true }),
  pixel: m({ drag: 0.8, fall: 0.5, spin: [2, 5], size: [0.03, 0.06], life: [1.6, 2.4], speed: [0.8, 2.2] }),
  coin: m({ prop: 'doubloon', drag: 0.7, fall: 0.55, spin: [6, 14], size: [0.035, 0.055], life: [1.8, 2.6], speed: [0.8, 2.2] }),
  leaf: m({ drag: 2.2, fall: 0.15, spin: [0.8, 2.4], flutter: 0.4, size: [0.05, 0.09], life: [2.6, 3.6], speed: [0.5, 1.6] }),
  rubble: m({ prop: 'asteroidlo', drag: 0.8, fall: 0.6, spin: [2, 6], size: [0.03, 0.08], life: [1.6, 2.4], speed: [0.8, 2.4] }),
  star: m({ drag: 1.6, fall: 0, rise: 0.12, spin: [0.5, 1.5], flutter: 0.1, size: [0.025, 0.05], life: [1, 1.8], speed: [0.8, 2.6], glow: true }),
  ice: m({ prop: 'icelo', drag: 0.6, fall: 0, spin: [2, 8], size: [0.02, 0.05], life: [1.4, 2.4], speed: [0.4, 1.4] }),
  grit: m({ prop: 'asteroidlo', drag: 0.7, fall: 0, spin: [2, 6], size: [0.015, 0.04], life: [1.2, 2.2], speed: [0.3, 1.2] }),
  feather: m({ drag: 2.6, fall: 0.12, spin: [0.6, 1.8], flutter: 0.45, size: [0.06, 0.1], life: [2.8, 4], speed: [0.5, 1.4] }),
  glass: m({ drag: 0.9, fall: 0.5, spin: [3, 9], size: [0.025, 0.06], life: [1.4, 2.2], speed: [0.8, 2.4] }),
  // (kinds that are a model alone, drawn from a cell of the sheet till it comes)
  prism: m({ prop: 'energon', cell: 'energon', drag: 1.1, fall: 0.25, spin: [2, 6], size: [0.04, 0.08], life: [1.8, 2.6], speed: [0.8, 2.2] }),
  jewel: m({ prop: 'gem', cell: 'gem', drag: 1, fall: 0.2, spin: [1.5, 4], size: [0.035, 0.06], life: [1.8, 2.8], speed: [0.6, 1.8] }),
  concrete: m({ prop: 'concrete', cell: 'rubble', drag: 0.8, fall: 0.6, spin: [2, 5], size: [0.04, 0.09], life: [1.6, 2.4], speed: [0.8, 2.4] }),
});

// every Meshy model a kind is drawn as (meshyProps.js's PROPS has each), once a pool
export const CHUNK_PROPS = Object.freeze([...new Set(Object.values(MOTION).map((mo) => mo.prop).filter(Boolean))]);

export const COUNT = Object.freeze({ solid: 26, glow: 22 }); // each pool's most: a crash fills them, a ring's spray a share

const f = (solid, glow, solidTints = [], glowTints = [], count = {}) => Object.freeze({ solid, glow, tints: Object.freeze({ solid: Object.freeze(solidTints), glow: Object.freeze(glowTints) }), count: Object.freeze({ solid: solid ? (count.solid ?? COUNT.solid) : 0, glow: glow ? (count.glow ?? COUNT.glow) : 0 }) });

export const FLAVOURS = Object.freeze({
  music: f('note', 'star', ['#f2cf86', '#e0a94a', '#c98b2e'], ['#ffd98a', '#fff0c4'], { glow: 14 }),
  middleearth: f('rubble', 'ember', ['#3a3330', '#2a2522', '#4a3d34'], ['#ff8a2a', '#ffb347', '#ff5a1a']),
  transformers: f('prism', 'energon', ['#9af4ff', '#6fe0ff', '#e2a8ff'], ['#4fe3ff', '#7af0ff', '#c45cff'], { solid: 16 }),
  marvel: f('jewel', 'gem', ['#5f8fff', '#ff5a5a', '#ffe066', '#ffa040', '#5fe895', '#c07bff'], ['#3f7bff', '#ff3b3b', '#ffd23a', '#ff8a1f', '#38e07b', '#b35cff'], { solid: 12, glow: 18 }),
  breakingbad: f('crystal', null, ['#7fd8ff', '#a9e8ff', '#5cc4f2']),
  office: f('paper', null, ['#ffffff', '#f6f2e6', '#fdf7dc', '#eef3fb']),
  rickmorty: f(null, 'goo', [], ['#7dff4a', '#b6ff6a', '#4dff8a']),
  gaming: f('pixel', null, ['#9bbc0f', '#8bac0f', '#306230', '#0f380f']),
  travel: f('leaf', null, ['#4c8a2f', '#7fae3a', '#d98a2b', '#b8452a']),
  caribbean: f('coin', 'star', ['#f2c14e', '#e0a93a', '#ffd36a'], ['#fff2c0'], { glow: 10 }),
  invincible: f('concrete', null, ['#ffffff', '#e6e2da', '#cfcac0']),
  potter: f('feather', 'star', ['#efe8d6', '#d8c7a6', '#8a6a4a'], ['#ffd76a', '#fff1b8']),
});

// a station (the site's own pages): its pages, tinted toward its colour
const pages = (swatch) => f('paper', null, ['#ffffff', '#f6f4ee', swatch ?? '#ffffff'], [], { solid: 22 });
// the terminal: its screen's green, in pixels
const TERMINAL = f('pixel', null, ['#7dff9a', '#3fd16a', '#1c6b35']);

export function flavourOf(id) {
  if (FLAVOURS[id]) return FLAVOURS[id];
  const u = id ? byId(id) : null;
  if (!u || u.portal) return null;
  if (u.id === 'terminal') return TERMINAL;
  if (u.kind === 'core') return pages(u.swatch);
  // (Rick's sector's planets: through his portals, so its goo)
  if (typeof u.to === 'string' && u.to.startsWith('/c-137')) return FLAVOURS.rickmorty;
  return null;
}

// a generated body's: into a giant's clouds, ice and glints; anything else, its rock in its colour
export function bodyFlavour({ giant = false, colour = null } = {}) {
  if (giant) return f('ice', 'star', ['#e6f4ff', '#cfe6ff', colour ?? '#ffffff'], ['#ffffff'], { solid: 18, glow: 10 });
  return f('rubble', null, [colour ?? '#8a8278', '#6a645c', '#9a9288']);
}

// a ring's spray: the sitar's notes and gold; dust, its grit; anything else's ice and the sun's glints off it
export function ringFlavour(band, colours = []) {
  if (band === 'music') return FLAVOURS.music;
  if (band === 'dust') return f('grit', null, colours.length ? colours : ['#dc966e', '#a86e4e']);
  return f('ice', 'star', ['#eef8ff', '#cde8ff', ...colours.slice(0, 2)], ['#ffffff', '#dff2ff'], { glow: 12 });
}

// One axis of a flake's flight over dt, exactly: dv/dt = a − k·v (a pull of `a`, a drag of `k`
// a second), solved rather than stepped, so a flake lands in the same place at 30 frames a second
// as at 144: v(dt) = a/k + (v − a/k)·e^(−k·dt), and x moves by its integral, a/k·dt +
// (v − a/k)·(1 − e^(−k·dt))/k. → [x, v]
export function drift(x, v, a, k, dt) {
  if (!(k > 0)) return [x + v * dt + 0.5 * a * dt * dt, v + a * dt];
  const e = Math.exp(-k * dt);
  const vt = a / k;
  return [x + vt * dt + ((v - vt) * (1 - e)) / k, vt + (v - vt) * e];
}
