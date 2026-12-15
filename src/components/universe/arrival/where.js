// Where you were: the ship's place on the map, kept between visits as
// `tp-universe-where` in rt.saves (runtime/saves.js), so a returning pilot
// takes off where they left off. Pure (no three.js, no React, no generator),
// so the flat map and the nav map's Home can read it without loading any of
// the Expanse. The scene writes it; the flat map only reads it; "Start over"
// (lib/restart.js) forgets it with the visit's other keys.
//
// What's kept, and why only that: the sector, where in it, the heading, the
// place you were at and the time on the shared clock. Spec G keeps seeds and
// deltas, never generated content: a generated place is found again from its
// id, so its id is all that's kept of it.
//
// Why the place and `t` are kept beside the position: a generated planet or
// moon goes on round its orbit while you're away. `t` is the shared clock's
// seconds at the save (lane 3's spaceTime, the scene's state.spaceT), the
// clock the place was drawn at, so the resume can find where it was then
// and put the pilot back at the same offset from where it is now. It is
// never the page's own clock, which starts again on each page. A place that
// stays put (a system, a station, a fixed thing) needs neither, and is
// never moved.
//
// Why the sector stops at WHERE.sectors (8,000) each way: 8,000 sectors is
// 9.6 × 10^8 out, inside the 10^9 lane 2 pins its drawing to (a body drawn
// within a pixel). Past that nothing holds the picture, so a save from out
// there, or a hand-edited one, isn't trusted.
//
// Why a save is read only where it's safe: a resume inside a planet's air
// would land at once on that world's page, and one in the Maw's pull would
// fall in. So a save there isn't resumed (clearToResume), and the scene
// never writes one there.
//
// WHERE = { key, version, every, moved, settle, air, maw, far, sectors }: the saves key and its shape's
//   version; a write at most every `every` s of wall clock, after `moved` units of flight or a change
//   of place; a resume by a generated place settled within `settle` s of the scene's clock; no save
//   or resume within `air` radii of a solid, or within the Maw's reach plus `maw`; Home offered past
//   `far` from home; a sector at most `sectors` out on each axis
// Where = { sector: [sx, sy, sz], at: [x, y, z], heading, place, t, round? }: `at` from the sector's
//   centre, to hundredths; `heading` in (−π, π]; `place` a hand-made goal's id or a canonical place id,
//   else null; `t` the shared clock's seconds at the save (0 when unknown); `round: true` when its place
//   went round its star as it was made (goesRound), so the ship was beside where the place was at `t`
// whereOf(ship, { place = null, t }) → Where | null: null for a missing or non-finite ship, or one
//   past WHERE.sectors; `round` set when the place goes round now
// readWhere(value) → Where | null: null for anything it can't trust; a bad place becomes null, a
//   non-finite t 0, unknown keys are dropped
// shipOfWhere(where) → { x, y, z, heading }: the absolute position, in doubles
// goesRound(place) → whether a save beside it keeps the worlds' clock and goes with it: a hand-made
//   world that goes round its star, a deep star’s planet or a moving Solar System body
// shipNow(where, t, { at, movers, laid }) → { x, y, z, heading }: the same,
//   carried with a hand-made world that goes round its star (systems.js) or a deep star's planet
//   (deep.js), when the save's place is one: at the same offset from where the world is at t as the ship was from it at the save's own
//   t. A save marked `round` was made beside the place at its t, and is trusted. One from before the
//   worlds (or the stations, 2026-12-05) went round, unmarked, may have been made beside the world's laid
//   place whatever its t says, and is told by that: of the laid place and the place at the save's t, the
//   nearer to the saved ship is where the world was for it. (The options are the tests': a law of their own.)
// inTheWay({ x, y, z }, ...lists) → { id, at, r } | null: the Maw's row within its reach plus
//   WHERE.maw, else the first solid of SOLIDS or of a further list ([{ id, at, r }], the generated
//   bodies and the stations the scene knows) whose air (WHERE.air × r, plus the ship's radius) the
//   point is in, else null
// clearToResume(p, ...lists) → boolean: nothing in the way
// readSaved(saves) → Where | null; writeSaved(saves, where) → boolean (false for one readWhere
//   wouldn't take); forgetSaved(saves): through rt.saves, never throwing (forgetSaved for a save
//   from the map's old pocket of the Curve, whose pilot the page sends on to /curve)
// farFromHome(ship) → boolean: past WHERE.far from home, and not in the Rick and Morty pocket
//   (its way home is its portal)

import { SECTOR, sectorAt, sectorCentre } from '../../../lib/space/address.js';
import { canonicalPlace } from '../places/ids';
import { LAID, mapSectorOf } from '../layout';
import { MAW } from '../maw';
import { SHIP, SOLIDS, isGoal } from '../ship';
import { MOVERS, systemOf, worldAt } from '../systems';
import { DEEP_LAID, DEEP_MOVERS, deepAt } from '../deep';
import { SOLAR_LAID, SOLAR_MOVERS, solarAt } from '../solarSystem';

export const WHERE = Object.freeze({ key: 'tp-universe-where', version: 1, every: 5, moved: 20, settle: 10, air: 1.25, maw: 20, far: 54000, sectors: 8000 });

const TAU = Math.PI * 2;
const fin = (n) => typeof n === 'number' && Number.isFinite(n);
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const three = (v, ok) => Array.isArray(v) && v.length === 3 && v.every(ok);
// (into (−π, π]: % keeps the sign, so one turn either way at most)
const wrap = (a) => {
  const h = a % TAU;
  return h > Math.PI ? h - TAU : h <= -Math.PI ? h + TAU : h;
};
const hundredths = (n) => Math.round(n * 100) / 100 + 0;
// (a hand-made goal by its own id, a generated place in the generator's own spelling)
const placeOf = (id) => (typeof id !== 'string' ? null : isGoal(id) ? id : canonicalPlace(id));
const inSector = (n) => Number.isInteger(n) && Math.abs(n) <= WHERE.sectors;
const inCube = (n) => fin(n) && Math.abs(n) <= SECTOR / 2 + 1000;

export function readWhere(value) {
  if (!plain(value)) return null;
  const { sector, at, heading, place, t, round } = value;
  if (!three(sector, inSector) || !three(at, inCube) || !fin(heading)) return null;
  const out = { sector: sector.map((n) => n + 0), at: [...at], heading: wrap(heading), place: placeOf(place), t: fin(t) ? t : 0 };
  if (round === true && out.place) out.round = true;
  return out;
}

export function whereOf(ship, { place = null, t } = {}) {
  if (!ship || ![ship.x, ship.y, ship.z, ship.heading].every(fin)) return null;
  const sector = sectorAt(ship.x, ship.y, ship.z);
  const c = sectorCentre(...sector);
  return readWhere({ sector, at: [hundredths(ship.x - c[0]), hundredths(ship.y - c[1]), hundredths(ship.z - c[2])], heading: ship.heading, place, t, round: goesRound(placeOf(place)) });
}

export function shipOfWhere(where) {
  const c = sectorCentre(...where.sector);
  return { x: c[0] + where.at[0], y: c[1] + where.at[1], z: c[2] + where.at[2], heading: where.heading };
}

const far2 = (p, at) => (p.x - at[0]) ** 2 + (p.y - at[1]) ** 2 + (p.z - at[2]) ** 2;
const GOING_ROUND = [...MOVERS, ...DEEP_MOVERS, ...SOLAR_MOVERS];
// (a wonder going round, Aurelia, Glacia or the Wanderer, has no row in LAID: its system's row keeps where it was laid)
const ROUND_LAID = { ...LAID, ...Object.fromEntries(MOVERS.filter((id) => !LAID[id]).map((id) => [id, systemOf(id).at])), ...DEEP_LAID, ...SOLAR_LAID };
const roundAt = (id, t, out) => worldAt(id, t, out) ?? deepAt(id, t, out) ?? solarAt(id, t, out);
export const goesRound = (place) => GOING_ROUND.includes(place);

export function shipNow(where, t, { at = roundAt, movers = GOING_ROUND, laid = ROUND_LAID } = {}) {
  const ship = shipOfWhere(where);
  if (!where.place || !movers.includes(where.place)) return ship;
  const then = at(where.place, where.t);
  const now = then && at(where.place, t);
  if (!now) return ship;
  const was = where.round || far2(ship, then) <= far2(ship, laid[where.place]) ? then : laid[where.place];
  return { ...ship, x: ship.x + (now[0] - was[0]), y: ship.y + (now[1] - was[1]), z: ship.z + (now[2] - was[2]) };
}

// (the Maw's own row of SOLIDS: its body, out past its shadow)
const MAW_ROW = SOLIDS.find((o) => o.id === MAW.id) ?? { id: MAW.id, at: MAW.at, r: MAW.shadow };
const within = (p, at, d) => (p.x - at[0]) ** 2 + (p.y - at[1]) ** 2 + (p.z - at[2]) ** 2 < d * d;

export function inTheWay(p, ...lists) {
  if (within(p, MAW.at, MAW.reach + WHERE.maw)) return MAW_ROW;
  for (const list of [SOLIDS, ...lists]) {
    for (const o of list ?? []) if (o?.at && within(p, o.at, WHERE.air * o.r + SHIP.radius)) return o;
  }
  return null;
}

export const clearToResume = (p, ...lists) => inTheWay(p, ...lists) === null;

// (register only sets a map entry, so whoever reads first, the scene or the flat map, can call it)
const registered = (saves) => {
  saves.register({ key: WHERE.key, version: WHERE.version });
  return saves;
};

export function readSaved(saves) {
  try {
    return readWhere(registered(saves).get(WHERE.key));
  } catch {
    return null;
  }
}

export function forgetSaved(saves) {
  try {
    registered(saves).remove(WHERE.key);
  } catch {
    // (a store that can't be written forgets nothing, as it kept nothing)
  }
}

export function writeSaved(saves, where) {
  const w = readWhere(where);
  if (!w) return false;
  try {
    registered(saves).set(WHERE.key, w);
  } catch {
    return false;
  }
  return true;
}

export function farFromHome(ship) {
  if (!ship || ![ship.x, ship.y, ship.z].every(fin)) return false;
  return ship.x * ship.x + ship.y * ship.y + ship.z * ship.z > WHERE.far * WHERE.far && mapSectorOf(ship.x, ship.y, ship.z) !== 'rickmorty';
}
