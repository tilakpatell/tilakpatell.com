// Where the hand-made worlds are now. systems.js says where a world is at a
// time (worldAt); this file keeps the map at one time: it moves each world's
// place in layout.js's POSITIONS, in the array every holder of that place
// already has (ship.js's solids, parks and goals, deep.js's PLACES, the nav
// map's destinations), so none of them is left pointing at where the world
// was. Pure (no React, DOM or three.js), tested in Node.
//
// Why in place: a world's place was a constant, read by reference all over
// the map. A second table of “where it is now” would leave every one of
// those holders to be found and changed, and the one missed would be a world
// slid out from under what points at it. Moved in its own array, the holders
// follow by themselves, and what took a copy (a point worked out once from a
// world's place: a ramp, a war's line) rides with it instead: ride().
//
// The clock is the shared one (expanse/gen/orbits.js's spaceTime: seconds
// from the epoch, the same for every pilot), so a world is in the same place
// for everyone at the same moment and nothing is sent. The scene sets it once
// a frame; a page with no scene (the flat map, the home page's mini-map) sets
// it when it draws. Until something does, every world is where it was laid.
//
// setWorldsTime(t, { at = worldAt, ids = MOVERS }) → t: every world in `ids` put where `at(id, t, out)`
//   says, and what rides with it carried as far (the options are the tests': a law and a list of their own);
//   the Solar System on its UTC ephemeris, the deep stars' planets and the Twins (deep.js's moveDeep), and the
//   Maw where its roaming has it (deep.js's mawAt), so they are where they are for every pilot too, in the
//   scene and on a page with no scene alike
// worldsTime() → the time last set (0 before any)
// ride(id, at, { turn = false }) → at: `at` ([x, y, z], its owner's own array) keeps its offset from that
//   world from now on. Plain, the offset keeps its direction on the map (a ramp stays on the side it
//   was laid: what is close by a world). With `turn` it goes round with the world, the same way out
//   from its star as it was laid (a war's line, laid between a world and its star, stays between them:
//   what is far enough from a world that keeping its direction would swing it through the star)
// unride(at) → for a rider that ends (a traffic lane's points): it is carried no more
// worldNow(id) → layout.js's POSITIONS[id], or a wonder world's own `at` (Aurelia, Glacia, the Wanderer: deep.js's
//   WONDERS): the live array (never a copy)
// RIDES_WITH → { placeId: worldId }: a place that is no world but stands by one, and goes with it: the portal into the
//   Curve, beside Rick and Morty's world (its own `at` rides, and whatever rides with it rides with the world)
// worldMoved(id, t0, t1, out?) → [dx, dy, dz]: how far the world goes between two times
// worldsLaid() → every world back where it was laid, the clock at 0, nothing claimed (a test's tidy-up)
// claimWorlds() → release(): a scene's, while it steps the worlds itself each frame
// showWorldsAt(t) → whether it set the time: a page's that only draws them (the flat map, the
//   mini-map), which leaves the clock alone while a scene has it (a scene may hold a pose's time)

import { LAID, POSITIONS } from './layout';
import { moveSolar, solarAt } from './solarSystem';
import { MOVERS, systemOf, worldAt } from './systems';
import { MAW_LAID, MAW_ROAM, WONDERS, mawAt, moveDeep } from './deep';

// (a world's live place: a body's in POSITIONS, a wonder world's its own `at`, which PLACES, the solids and the
// goals hold; and where it was laid: a wonder's row keeps a frozen copy)
// (and the Maw, roaming: deep.js's mawAt. Its ramp rides with it as a world's does)
const WONDER_AT = Object.fromEntries(WONDERS.filter((w) => systemOf(w.id) || w.id === MAW_ROAM.id).map((w) => [w.id, w.at]));
const placeOf = (id) => POSITIONS[id] ?? WONDER_AT[id] ?? null;
const laidOf = (id) => LAID[id] ?? systemOf(id)?.at ?? (id === MAW_ROAM.id ? MAW_LAID : null);
export const RIDES_WITH = Object.freeze({ rmportal: 'rickmorty' });

const riders = new Map();
const moved = new Set();
let now = 0;
const P = [0, 0, 0];
const Q = [0, 0, 0];

// how far round its ring a world at `to` is from where it was laid, as [cos, sin] (level, about
// the ring's middle; [1, 0] for a world with no ring)
const C = [1, 0];
function turned(id, to) {
  const ring = systemOf(id)?.ring;
  C[0] = 1;
  C[1] = 0;
  if (!ring) return C;
  const laid = laidOf(id);
  const lx = laid[0] - ring.centre[0];
  const lz = laid[2] - ring.centre[2];
  const nx = to[0] - ring.centre[0];
  const nz = to[2] - ring.centre[2];
  const k = Math.hypot(lx, lz) * Math.hypot(nx, nz);
  if (!(k > 0)) return C;
  C[0] = (lx * nx + lz * nz) / k;
  C[1] = (lx * nz - lz * nx) / k;
  return C;
}

function put(id, to) {
  const at = placeOf(id);
  if (to[0] === at[0] && to[1] === at[1] && to[2] === at[2]) return;
  at[0] = to[0];
  at[1] = to[1];
  at[2] = to[2];
  const list = riders.get(id);
  if (!list) return;
  const [c, k] = turned(id, to);
  // (from the world's place and the rider's kept offset, never by adding steps: a sum of ten
  // million small steps would wander)
  for (const r of list) {
    r.at[0] = to[0] + (r.turn ? r.off[0] * c - r.off[2] * k : r.off[0]);
    r.at[1] = to[1] + r.off[1];
    r.at[2] = to[2] + (r.turn ? r.off[0] * k + r.off[2] * c : r.off[2]);
  }
}

export function setWorldsTime(t, { at = worldAt, ids = MOVERS } = {}) {
  now = t;
  for (const id of ids) {
    if (!placeOf(id)) continue;
    const to = at(id, t, P);
    if (!to) continue;
    put(id, to);
    moved.add(id);
  }
  moveDeep(t);
  moveSolar(t);
  put(MAW_ROAM.id, mawAt(t, P));
  moved.add(MAW_ROAM.id);
  return t;
}

export const worldsTime = () => now;
export const worldNow = (id) => placeOf(id);

export function ride(by, at, { turn = false } = {}) {
  const id = RIDES_WITH[by] ?? by;
  const world = placeOf(id);
  if (!world) return at;
  if (!riders.has(id)) riders.set(id, []);
  const off = [at[0] - world[0], at[1] - world[1], at[2] - world[2]];
  if (turn) {
    // (kept as it would be with the world where it was laid: turned back by as far as the world has gone)
    const [c, k] = turned(id, world);
    [off[0], off[2]] = [off[0] * c + off[2] * k, -off[0] * k + off[2] * c];
  }
  riders.get(id).push({ at, off, turn });
  return at;
}

export function unride(at) {
  for (const list of riders.values()) {
    const i = list.findIndex((r) => r.at === at);
    if (i >= 0) list.splice(i, 1);
  }
}

export function worldMoved(id, t0, t1, out = [0, 0, 0]) {
  const a = worldAt(id, t0, P) ?? solarAt(id, t0, P);
  const b = a && (worldAt(id, t1, Q) ?? solarAt(id, t1, Q));
  out[0] = b ? b[0] - a[0] : 0;
  out[1] = b ? b[1] - a[1] : 0;
  out[2] = b ? b[2] - a[2] : 0;
  return out;
}

export function worldsLaid() {
  for (const id of moved) put(id, laidOf(id));
  moved.clear();
  moveSolar(0);
  now = 0;
  claims = 0;
}

let claims = 0;
export function claimWorlds() {
  claims += 1;
  let held = true;
  return () => {
    if (held) claims -= 1;
    held = false;
  };
}

export function showWorldsAt(t) {
  if (claims > 0) return false;
  setWorldsTime(t);
  return true;
}

// (the portal into the Curve stands 2.5 of the world's reaches off Rick and Morty's world, as deep.js laid it: it
// goes round Schism with the world, keeping its side, and its ramp, its grab and its crossing go with it)
for (const [place, world] of Object.entries(RIDES_WITH)) {
  const w = WONDERS.find((x) => x.id === place);
  if (w) ride(world, w.at);
}
