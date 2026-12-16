// Where a world of the owner's atlas stands on the galaxy map: one rule for every lane that puts one there.
//
// The atlas (the owner's 73 worlds, 2026-12-16; `atlas/star-wars-73-worlds.json` on `claude/atlas-73-worlds`) gives
// each world a region and a square of the films' map grid (5,000 light-years a side: systems.js's GRID, A to U west
// to east, 1 to 21 north to south; a position is [x, z] in squares, so the square R-16 is x 17 to 18, z 15 to 16).
// The rule, in order:
//   1. a world the map already has (systems.js's SYSTEMS, by its name or its system's, as wilds.js's atlasKey matches
//      them) stays where it is: nothing that is drawn today moves;
//   2. a world with no square (Kamino, Peridea: "No Grid Match") has no place by this rule: null;
//   3. any other is put in its square at the first of a run of points seeded from its name that is on the disc, in
//      its region (regionAt; Hutt Space is whose it is, not where, so any region), and clear of every system already
//      on the map and every landmark (landmarks.js's nebulae and black holes, their radius and a margin), and of the
//      atlas worlds placed before it, in the atlas's own order, by the region's spacing (wilds.js's: the crowded core
//      closer). Failing that, the region is let go; then the spacing halved; then the square's middle.
// The whole atlas is placed at once, in its order, so two lanes asking for worlds of one square get the same answer
// and never stack, and a world added to SYSTEMS later is not counted against the others (the atlas's own names are
// left out of what they keep clear of), so nothing moves as the lanes land.
//
//   ATLAS_WORLDS → [[name, region, square | null], …], the atlas's worlds in its order, less the eleven of the sequel
//     era, which the site never shows (the owner's rule, ./sequel.js): 62
//   atlasPlaceOf(name) → { name, pos: [x, z], grid, region, how: 'kept' | 'placed' | 'loose' | 'middle' } | null
//     (how: 'kept' where the map already has it, 'placed' by the rule, 'loose' with the region or the spacing let go,
//     'middle' the square's middle; null for a name not in the atlas or a world with no square)
//   atlasPlaces() → every one of them, by name

import { CORE, RIM, SYSTEMS, gridAt, regionAt } from './systems.js';
import { LANDMARKS } from './landmarks.js';
import { atlasKey } from './wilds.js';

export const ATLAS_WORLDS = Object.freeze([
  ["Tatooine", "Outer Rim", "R-16"],
  ["Coruscant", "Core Worlds", "L-9"],
  ["Naboo", "Mid Rim", "O-17"],
  ["Hoth", "Outer Rim", "K-18"],
  ["Bespin", "Outer Rim", "K-18"],
  ["Endor", "Outer Rim", "H-16"],
  ["Yavin 4", "Outer Rim", "P-6"],
  ["Alderaan", "Core Worlds", "M-10"],
  ["Dagobah", "Outer Rim", "M-19"],
  ["Kamino", "Wild Space", null],
  ["Geonosis", "Outer Rim", "R-16"],
  ["Mustafar", "Outer Rim", "L-19"],
  ["Kashyyyk", "Mid Rim", "P-9"],
  ["Utapau", "Outer Rim", "N-19"],
  ["Scarif", "Outer Rim", "S-15"],
  ["Jedha", "Mid Rim", "H-10"],
  ["Mandalore", "Outer Rim", "O-7"],
  ["Lothal", "Outer Rim", "U-7"],
  ["Dathomir", "Outer Rim", "O-6"],
  ["Ryloth", "Outer Rim", "R-17"],
  ["Mon Cala", "Outer Rim", "U-6"],
  ["Kessel", "Outer Rim", "T-10"],
  ["Corellia", "Core Worlds", "M-11"],
  ["Ilum", "Unknown Regions", "G-7"],
  ["Ferrix", "Outer Rim", "Q-3"],
  ["Narkina 5", "Outer Rim", "S-15"],
  ["Aldhani", "Outer Rim", "M-6"],
  ["Ghorman", "Colonies", "L-13"],
  ["Chandrila", "Core Worlds", "L-9"],
  ["Niamos", "Outer Rim", "R-6"],
  ["Mina-Rau", "Outer Rim", "O-6"],
  ["Morlana One", "Outer Rim", "Q-3"],
  ["Lah'mu", "Outer Rim", "L-3"],
  ["Eadu", "Outer Rim", "U-10"],
  ["Nevarro", "Outer Rim", "K-20"],
  ["Kalevala", "Outer Rim", "O-7"],
  ["Sorgan", "Outer Rim", "Q-17"],
  ["Trask", "Outer Rim", "R-16"],
  ["Peridea", "Far Galaxy", null],
  ["At Attin", "Outer Rim", "N-6"],
  ["Koboh", "Outer Rim", "H-19"],
  ["Tanalorr", "Outer Rim", "H-19"],
  ["Zeffo", "Outer Rim", "M-3"],
  ["Bogano", "Outer Rim", "N-3"],
  ["Nur", "Outer Rim", "L-19"],
  ["Toshara", "Outer Rim", "T-8"],
  ["Akiva", "Outer Rim", "O-6"],
  ["Wayland", "Outer Rim", "N-7"],
  ["Serenno", "Outer Rim", "P-5"],
  ["Felucia", "Outer Rim", "R-6"],
  ["Moraband", "Outer Rim", "R-5"],
  ["Malachor", "Outer Rim", "S-4"],
  ["Tython", "Deep Core", "K-10"],
  ["Nar Shaddaa", "Hutt Space", "S-12"],
  ["Korriban", "Outer Rim", "R-5"],
  ["Taris", "Outer Rim", "N-7"],
  ["Manaan", "Inner Rim", "O-11"],
  ["Dantooine", "Outer Rim", "L-4"],
  ["Dromund Kaas", "Outer Rim", "R-5"],
  ["Lehon", "Unknown Regions", "G-11"],
  ["Telos IV", "Outer Rim", "Q-4"],
  ["Malachor V", "Outer Rim", "S-4"],
].map(Object.freeze));

// the atlas's names for the map's regions
const REGION = { 'Outer Rim': 'Outer Rim Territories' };
// grid squares from any other system, at least, by region (wilds.js's APART)
const APART = { 'Deep Core': 0.13, 'Core Worlds': 0.2, Colonies: 0.24, 'Inner Rim': 0.26, 'Expansion Region': 0.26 };
const apartIn = (region) => APART[region] ?? 0.3;
const MARGIN = 0.12; // squares clear of a landmark's edge
const TRIES = 24;
const INSET = 0.08; // a world is not put on its square's edge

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

export const squareOf = (grid) => {
  const m = /^([A-U])-(\d{1,2})$/.exec(grid ?? '');
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 21) return null;
  return [m[1].charCodeAt(0) - 65, Number(m[2]) - 1];
};

const OURS = new Set(ATLAS_WORLDS.map(([name]) => atlasKey(name)));
const keyOf = (s) => [s.name, s.system].filter(Boolean).map(atlasKey);
const kept = (name) => SYSTEMS.find((s) => keyOf(s).includes(atlasKey(name))) ?? null;
// what every placed world keeps clear of: the map's systems that are not the atlas's own, and the landmarks
const OTHERS = SYSTEMS.filter((s) => !keyOf(s).some((k) => OURS.has(k))).map((s) => s.pos);
const MARKS = LANDMARKS.map((l) => ({ pos: l.pos, r: l.r + MARGIN }));
const onDisc = ([x, z]) => Math.hypot(x - CORE[0], z - CORE[1]) <= RIM;
const clear = (pos, list, by) => list.every((p) => Math.hypot(p[0] - pos[0], p[1] - pos[1]) >= by);
const clearOfMarks = (pos) => MARKS.every((m) => Math.hypot(m.pos[0] - pos[0], m.pos[1] - pos[1]) >= m.r);
const round = (pos) => pos.map((v) => Math.round(v * 1000) / 1000);

function place(name, region, grid, taken) {
  const [col, row] = squareOf(grid);
  const want = REGION[region] ?? region;
  const rand = rngOf(`atlas place ${name} ${grid}`);
  const points = Array.from({ length: TRIES }, () => [col + INSET + rand() * (1 - 2 * INSET), row + INSET + rand() * (1 - 2 * INSET)]);
  const by = apartIn(want);
  const fits = (pos, inRegion, apart) =>
    onDisc(pos) && clearOfMarks(pos) && clear(pos, OTHERS, apart) && clear(pos, taken, apart) && (!inRegion || region === 'Hutt Space' || regionAt(pos) === want);
  const steps = [[true, by, 'placed'], [false, by, 'loose'], [false, by / 2, 'loose']];
  for (const [inRegion, apart, how] of steps) {
    const pos = points.find((p) => fits(p, inRegion, apart));
    if (pos) return { pos: round(pos), how };
  }
  return { pos: [col + 0.5, row + 0.5], how: 'middle' };
}

let made = null;
export function atlasPlaces() {
  if (made) return made;
  made = new Map();
  const taken = [];
  for (const [name, region, grid] of ATLAS_WORLDS) {
    const have = kept(name);
    if (have) {
      made.set(name, Object.freeze({ name, pos: [...have.pos], grid: gridAt(have.pos), region: have.region, how: 'kept' }));
      continue;
    }
    if (!squareOf(grid)) continue;
    const { pos, how } = place(name, region, grid, taken);
    taken.push(pos);
    made.set(name, Object.freeze({ name, pos, grid: gridAt(pos), region: regionAt(pos), how }));
  }
  return made;
}

export const atlasPlaceOf = (name) => atlasPlaces().get(name) ?? null;
