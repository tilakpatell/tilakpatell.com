// The one ruler's rule for anything the site loads: what a thing is says the size it may be, in metres; its file's
// bounds times the scale its scene applies says the size it is. Pure: scripts/scale-check.mjs reads the files.
// The owner, 2026-12-17: “make sure that whatever gets generated … things are to scale … that things all go through
// proper scaling and so it makes snese”. The ruler is src/data/hulls.js's MAP_METRE; this works in metres.
//
//   CLASSES → { name: { range: [lo, hi] m, axis, thing } }: the sizes a kind of thing may be
//   canonical(path) → the path under public/, a cut of a model (.lo, .hq, .pbr, .lodN) read as the model
//   declarationOf(table, path) → the most particular row of the declared table that covers the file, or null
//   along(axis, size) → the measure a class is held to: 'y' (height, Y up), 'x', 'z', 'long' (across the ground), 'max'
//   judge(decl, bounds, { hulls }) → { status: ok | out | fitted | undeclared | unreadable | skipped, metres, want, off, why }
//   ranked(rows) → the rows that do not pass, worst first
//
// A declaration: { match, is, unit?, fit?, hull?, range?, axis?, lane?, why? }.
//   match  a file under public/ (`models/galaxy/xwing.glb`) or a folder (`models/galaxy/troops/`)
//   is     a class of CLASSES, `hull` (held to its row of HULLS, `hull: '<id>'`), or `skip` (not a model to
//          measure, with `why`)
//   unit   metres one file unit stands for once the scene has scaled it (1: the file is in metres and drawn as it
//          is; 1 / MAP_METRE: the file is in map units)
//   fit    the scene scales the file to a size of its own and its bounds do not matter: the metres it is fitted to,
//          which are held to the class; `true` for a hull (its row); `true` elsewhere: sized in code by a figure the
//          gate does not read yet (`fitted`, counted apart, neither passed nor failed)
//   range, axis  a range or an axis of the row's own over its class's

export const CLASSES = Object.freeze({
  person: { range: [1.5, 2.1], axis: 'y', thing: 'a person standing' },
  child: { range: [0.7, 1.5], axis: 'y', thing: 'a child standing' },
  creature: { range: [0.1, 12], axis: 'max', thing: 'an animal or a creature' },
  door: { range: [1.9, 3.5], axis: 'y', thing: 'a door' },
  handheld: { range: [0.05, 1.6], axis: 'max', thing: 'a thing held in the hand: a sabre, a blaster, a cup' },
  prop: { range: [0.1, 4], axis: 'max', thing: 'a prop: a crate, a chair, a barrel, a lamp' },
  machine: { range: [0.5, 12], axis: 'max', thing: 'a machine on the ground: a vaporator, a generator, a turret' },
  vehicle: { range: [1.5, 20], axis: 'long', thing: 'a ground vehicle or speeder' },
  walker: { range: [3, 40], axis: 'y', thing: 'a walker' },
  storey: { range: [2.4, 4.5], axis: 'y', thing: 'a building storey' },
  building: { range: [2.5, 150], axis: 'y', thing: 'a building' },
  room: { range: [2.2, 60], axis: 'max', thing: 'a room or an interior set' },
  tree: { range: [2, 90], axis: 'y', thing: 'a tree' },
  plant: { range: [0.03, 6], axis: 'y', thing: 'a plant, a shrub, a flower' },
  rock: { range: [0.05, 40], axis: 'max', thing: 'a stone, a rock or a boulder' },
  dune: { range: [3, 300], axis: 'max', thing: 'a dune or a mound' },
  terrain: { range: [10, 100000], axis: 'long', thing: 'a terrain tile (declare its metres a side with range)' },
  crater: { range: [1, 300000], axis: 'long', thing: 'a crater' },
  asteroid: { range: [1, 1000000], axis: 'max', thing: 'an asteroid' },
  station: { range: [50, 200000], axis: 'max', thing: 'a space station' },
  furnishing: { range: [0.05, 30], axis: 'max', thing: 'a furnishing of a room or a deck: a cup to a wall' },
  catalogued: { range: [0.01, 1e7], axis: 'y', thing: 'a model whose catalogue row states its metres (give range and axis)' },
  hull: { thing: 'a ship, held to its row of src/data/hulls.js' },
});

export const HULL_TOLERANCE = 0.1;
// a person or a door whose longest side lies this much past its height is lying down: not exported Y up
const LYING = 1.6;
const UPRIGHT = new Set(['person', 'child', 'door', 'storey']);

const CUT = /\.(lo|hq|pbr|ultra|far|lod\d*)(?=\.glb$)/;
export const canonical = (path) => path.replace(/^\.?\/?public\//, '').replace(/^\//, '').replace(CUT, '');

export function declarationOf(table, path) {
  const file = canonical(path);
  let best = null;
  for (const row of table) {
    const hit = row.match.endsWith('/') ? file.startsWith(row.match) : canonical(row.match) === file;
    if (hit && (!best || row.match.length > best.match.length)) best = row;
  }
  return best;
}

export function along(axis, [x, y, z]) {
  if (axis === 'x') return x;
  if (axis === 'y') return y;
  if (axis === 'z') return z;
  if (axis === 'long') return Math.max(x, z);
  return Math.max(x, y, z);
}

const offBy = (metres, [lo, hi]) => (metres < lo ? metres / lo : metres > hi ? metres / hi : 1);

export function judge(decl, bounds, { hulls = {} } = {}) {
  if (!decl) return { status: 'undeclared', why: 'no row of the declared table covers it' };
  if (decl.is === 'skip') return { status: 'skipped', why: decl.why ?? 'not a model to measure' };
  let want;
  let axis;
  if (decl.is === 'hull') {
    const row = hulls[decl.hull];
    if (!row) return { status: 'undeclared', why: `no row '${decl.hull}' in src/data/hulls.js` };
    want = [row.metres * (1 - HULL_TOLERANCE), row.metres * (1 + HULL_TOLERANCE)];
    axis = decl.axis ?? 'long';
  } else {
    const c = CLASSES[decl.is];
    if (!c) return { status: 'undeclared', why: `no class '${decl.is}'` };
    want = decl.range ?? c.range;
    axis = decl.axis ?? c.axis;
  }
  if (decl.fit === true && decl.is !== 'hull') return { status: 'fitted', want, why: decl.why ?? 'sized by its scene; the gate does not read that size yet' };
  if (decl.fit !== undefined && decl.fit !== false) {
    const metres = decl.fit === true ? (want[0] + want[1]) / 2 : decl.fit;
    const off = offBy(metres, want);
    return { status: off === 1 ? 'ok' : 'out', metres, want, off, why: off === 1 ? 'fitted by its scene' : 'its scene fits it outside its class' };
  }
  if (!bounds) return { status: 'unreadable', want, why: 'no mesh to measure' };
  const size = bounds.size.map((n) => n * (decl.unit ?? 1));
  const metres = along(axis, size);
  const off = offBy(metres, want);
  if (UPRIGHT.has(decl.is) && Math.max(size[0], size[2]) > LYING * size[1]) {
    return { status: 'out', metres, want, off: off === 1 ? Math.max(size[0], size[2]) / size[1] : off, size, why: 'lying down: not exported Y up' };
  }
  return { status: off === 1 ? 'ok' : 'out', metres, want, off, size, why: off === 1 ? '' : off < 1 ? `${fmt(1 / off)}× too small` : `${fmt(off)}× too big` };
}

const fmt = (n) => (n >= 10 ? Math.round(n).toString() : n.toFixed(1));

const ORDER = { out: 0, undeclared: 1, unreadable: 2 };
export const ranked = (rows) =>
  rows
    .filter((r) => r.status in ORDER)
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || Math.abs(Math.log(b.off ?? 1)) - Math.abs(Math.log(a.off ?? 1)) || a.file.localeCompare(b.file));
