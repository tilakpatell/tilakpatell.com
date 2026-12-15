// The universe's galaxies: places, not a backdrop. Space is cut into cells
// GALAXY_CELL sectors a side, and about two cells in five hold one galaxy,
// somewhere in the cell, of its own size, kind, lean and colours, from the
// cell's own numbers: the same galaxy for every pilot, for ever, with
// nothing stored. A smudge of light on the sky is one of these, where it
// lies; fly at it (a long jump) and it grows, its arms open, and inside it
// its disc is the band round your sky and its heart a place.
//
// The galaxy home is in is handed in by whoever knows it (the universe
// map's sky/place.js): this file knows no world. No generated galaxy lies
// in its cell, nor near enough to touch it.
//
// Pure numbers, in the map's units unless said.
//
// GALAXY_CELL (sectors), GALAXY_KINDS
// galaxyIn(cx, cy, cz) → { id: 'G:cx,cy,cz', cell, name, at: [x, y, z], reach (its disc's radius), kind,
//   axis: unit [x, y, z] (its disc's own, turned any way), arms, wind, old, young (linear [r, g, b]: its
//   heart's light and its arms'), seed (0 … 1) } | null (a cell with none)
// galaxyCell([x, y, z]) → [cx, cy, cz]
// galaxiesNear([x, y, z], { home, most = 48, rings = 3 }) → the galaxies round a point, the biggest on its sky
//   first: [{ ...galaxy, dist, over (dist over reach), span (its radius on the sky, radians) }]; `home`, the
//   hand-made one ({ id, name, at, reach, … }), among them
// nearestGalaxy([x, y, z], { home }) → the one the point is deepest in (least `over`), with dist and over
// galaxyById(id, { home }) → the galaxy an id names, or null
// galaxyShown(cx, cy, cz, { home }) → the galaxy a cell holds as the sky has it: none in home's cell, nor one too near
//   home (what galaxiesNear walks; the deep field, universe/sky/deep.js, walks further with it)

import { SECTOR } from './address.js';

export const GALAXY_CELL = 240;
export const GALAXY_KINDS = Object.freeze(['spiral', 'spiral', 'barred', 'elliptical', 'ring']);

const SHARE = 0.4; // of cells that hold one
const REACH = [7, 15]; // sectors: its disc's radius
const CELL = GALAXY_CELL * SECTOR;

// a cell's own numbers, 0 … 1 (an integer hash: the same everywhere, every time). A cell number past 32 bits folds
// its high part in (`wide`), so cells 2³² apart are not one galaxy twice: the universe has no wrap (the owner,
// "infinite obviously"; universe/unbounded.test.js); every cell from −2³¹ to 2³¹ is as it always was
const wide = (v) => (v | 0) ^ Math.imul(((v - (v | 0)) / 4294967296) | 0, 0x2545f491);
function rand(cx, cy, cz, salt) {
  let h = (Math.imul(wide(cx), 0x27d4eb2d) ^ Math.imul(wide(cy), 0x1b873593) ^ Math.imul(wide(cz), 0x165667b1) ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// a heart's light, from deep gold to pale, and its arms', from blue through teal to violet
const OLD = [
  [1, 0.64, 0.37],
  [1, 0.74, 0.5],
  [1, 0.56, 0.4],
  [1, 0.86, 0.68],
];
const YOUNG = [
  [0.46, 0.63, 1],
  [0.4, 0.8, 0.95],
  [0.66, 0.56, 1],
  [0.56, 0.72, 1],
];
const FIRST = ['Var', 'Kes', 'Ol', 'Thra', 'Mir', 'Ash', 'Bel', 'Cor', 'Dun', 'Eld', 'Fen', 'Hol', 'Ith', 'Jor', 'Kal', 'Lur', 'Mor', 'Nym', 'Os', 'Pell', 'Rhy', 'Sel', 'Tor', 'Ul', 'Vey', 'Wyr', 'Xan', 'Yr', 'Zeph'];
const LAST = ['ara', 'eth', 'ion', 'ax', 'une', 'emar', 'ador', 'alis', 'ovane', 'irn', 'essa', 'oth'];
const NOUN = { spiral: 'Spiral', barred: 'Bar', elliptical: 'Cloud', ring: 'Ring' };

const made = new Map();
export function galaxyIn(cx, cy, cz) {
  const key = `${cx},${cy},${cz}`;
  if (made.has(key)) return made.get(key);
  let g = null;
  if (rand(cx, cy, cz, 1) < SHARE) {
    const r = (salt) => rand(cx, cy, cz, salt);
    const reach = (REACH[0] + (REACH[1] - REACH[0]) * r(2) * r(2)) * SECTOR;
    // (somewhere in its cell, a galaxy's own reach in from every side: none crosses into the next cell)
    const room = CELL / 2 - reach;
    const at = [(cx + (r(3) * 2 - 1) * (room / CELL)) * CELL, (cy + (r(4) * 2 - 1) * (room / CELL)) * CELL, (cz + (r(5) * 2 - 1) * (room / CELL)) * CELL];
    const kind = GALAXY_KINDS[Math.floor(r(6) * GALAXY_KINDS.length)];
    // (turned any way at all, each way as likely: its axis anywhere on the half of a sphere)
    const lean = Math.acos(r(7));
    const turn = r(8) * Math.PI * 2;
    const pick = (list, salt) => list[Math.floor(r(salt) * list.length)];
    g = Object.freeze({
      id: `G:${key}`,
      cell: Object.freeze([cx, cy, cz]),
      name: `The ${pick(FIRST, 9)}${pick(LAST, 10)} ${NOUN[kind]}`,
      at: Object.freeze(at),
      reach,
      kind,
      axis: Object.freeze([Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn)]),
      arms: kind === 'barred' ? 2 : 2 + Math.floor(r(11) * 3),
      wind: 2.2 + r(12) * 2.6,
      old: Object.freeze(pick(OLD, 13)),
      young: Object.freeze(pick(YOUNG, 14)),
      seed: r(15),
    });
  }
  // (enough for the deep field's whole walk on the high tier, 19³ cells, and the near walks beside it)
  if (made.size > 8000) made.clear();
  made.set(key, g);
  return g;
}

const num = (v) => (Number.isFinite(v) ? v : 0);
export const galaxyCell = (point) => [0, 1, 2].map((i) => Math.round(num(point?.[i]) / CELL) + 0);

const seenFrom = (g, p) => {
  const dist = Math.hypot(g.at[0] - p[0], g.at[1] - p[1], g.at[2] - p[2]);
  return { ...g, dist, over: dist / g.reach, span: Math.atan2(g.reach, Math.max(dist, 1)) };
};
// (none where the home galaxy is: not in its cell, and not within two of both their reaches of it)
const clearOf = (g, home) => !home || Math.hypot(g.at[0] - home.at[0], g.at[1] - home.at[1], g.at[2] - home.at[2]) > 2 * (g.reach + home.reach);

export function galaxyShown(cx, cy, cz, { home = null } = {}) {
  if (home) {
    const mine = galaxyCell(home.at);
    if (cx === mine[0] && cy === mine[1] && cz === mine[2]) return null;
  }
  const g = galaxyIn(cx, cy, cz);
  return g && clearOf(g, home) ? g : null;
}

function around(point, home, rings, each) {
  const p = [0, 1, 2].map((i) => num(point?.[i]));
  const c = galaxyCell(p);
  if (home) each(seenFrom(home, p));
  for (let z = -rings; z <= rings; z++)
    for (let y = -rings; y <= rings; y++)
      for (let x = -rings; x <= rings; x++) {
        const g = galaxyShown(c[0] + x, c[1] + y, c[2] + z, { home });
        if (g) each(seenFrom(g, p));
      }
}

export function galaxiesNear(point, { home = null, most = 48, rings = 3 } = {}) {
  const out = [];
  around(point, home, rings, (g) => out.push(g));
  out.sort((a, b) => b.span - a.span || (a.id < b.id ? -1 : 1));
  return out.slice(0, Math.max(0, most));
}

export function nearestGalaxy(point, { home = null } = {}) {
  let best = null;
  // (a galaxy reaches no further than its cell, so the one a point is in is in its own cell or one beside it)
  around(point, home, 1, (g) => {
    if (!best || g.over < best.over) best = g;
  });
  return best;
}

const ID = /^G:(-?\d+),(-?\d+),(-?\d+)$/;
export function galaxyById(id, { home = null } = {}) {
  if (home && id === home.id) return home;
  const m = typeof id === 'string' && ID.exec(id);
  if (!m) return null;
  const g = galaxyIn(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!g || !clearOf(g, home)) return null;
  const mine = home ? galaxyCell(home.at) : null;
  return mine && g.cell.every((v, i) => v === mine[i]) ? null : g;
}
