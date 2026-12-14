// Which generated places a view of the chart lists, from the sectors at hand.
// Pure (no React, DOM or three.js). It reads lane 2's 3 × 3 × 3 (or any
// sectors it's given) and makes none: a sector is 45 to 130 ms to make, so
// it is the worker's, never the main thread's, and a place in a sector that
// isn't at hand is the scene chart's to fetch (sceneChart.js). It is on the
// generator's side, so only the scene imports it; the page takes light rows
// (chart/generated.js) and never this.
//
// The view's level says what it lists (spec F's levels by zoom):
//   - system: what's round the focus by lane 3's own rule (places/around.js's
//     placesAround, its far plane the view's range): every star, planet at
//     its orbit, moon, station, lattice thing and list row within the range.
//   - neighbourhood: the systems, the things in space between them and the
//     gargantuans. Not the lattice: a sector holds thousands of rocks, ice
//     balls and derelicts, and the spec's level names things in space, not
//     every rock. Nor the stations, the bodies or the lists round a system
//     (fields, comets, rigs, fleets, shipyards: w20000 on), which are the
//     system's own detail. The things are the legacy wonders and the lists
//     out between the systems, numbered under THING_BASE (a wormhole,
//     remnants, pulsars, forming stars, storms, pockets, swarms, herds,
//     debris). Every gargantuan is kept; the rest of the room goes to the
//     nearest systems, at least CHARTED.systems of it, then the nearest
//     things, then more systems if the things left room.
//   - universe: the gargantuans in the sectors at hand, and nothing else.
//     The places you know, and the gargantuans past the loaded sectors, are
//     the scene chart's: their sectors are fetched, not read here.
//
// A place's chart is its card's (lane 4a's kinds each carry one). Five of
// lane 3's cards carry none, so each borrows lane 4a's number for its nearest
// kind. Read by the card's chart, a derelict named in flight would never be
// known though drawn at 20; read by chartRow's default dot of 20, every rock
// and ice ball tagged in flight would be, and the table would fill with them.
// A spare is what's drawn and what's known by name alike. A chart a card has
// been given since wins.
//
// SPARE_CHARTS: { rock, ice, derelict (a dot of 15, as a field and debris),
//   nebula (a cloud of 35, as a pocket), pulsar (a star of 30, as a magnetar) }
// chartOf(dest) → { shape, priority } | null: a thing's, an extra's or a
//   legacy wonder's chart, by its card or its spare; null for a system,
//   planet, moon or station (chartRow's own, by place), or no chart at all
// chartPlaces(sectors, focus, t, { level, range, max = CHARTED.max }) →
//   [{ id, at, dist }], nearest first, ids unique, at most max. sectors: a
//   Map or any iterable of sectors; focus: [x, y, z] in the map's frame; t:
//   the shared clock. A system's dist is its star's distance; a thing's and
//   a gargantuan's is to its edge, max(0, |at − focus| − size); at the
//   system level it is placesAround's. [] for a focus that isn't three
//   finite numbers, a range that isn't a finite number over 0, or a level
//   that isn't one of the three.
// offFocus(at, focus, level) → how far off the focus a place is for a
//   view's range: across at the neighbourhood and the universe, by the line
//   at the system level (the scene chart's known places go by it too)
//
// What the range holds. The chart's circle is how far across (projection.js's
// `inside`: a height never takes a place off it, its stem says it), so at the
// neighbourhood and the universe a place is within range by how far across it
// is, however far above or below, and the nearest are still kept first by the
// straight line (dist), so the cap keeps what's round the ship. The system
// level keeps lane 3's ball (placesAround's far plane), on purpose: a
// system's own detail is what's round you, and the column over and under a
// view 10,000 across holds what isn't the system's (round E:1,0's middle, in
// its 3 × 3 × 3: 26 systems and 522 lattice things up to 150,000 above or
// below, where the ball holds 2 and 19), which would fill the cap and the
// rim, and placesAround would read the sectors over and under for it.

import { SECTOR, sectorCentre } from '../../../lib/space/address.js';
import { THING_BASE, THING_KINDS, rowAt } from '../../expanse/shared/gen';
import { CHARTED } from '../chart/generated';
import { AROUND, placesAround } from '../places/around';
import { THING_CARDS, placeReach, thingCardOf } from '../places/cards';

const chart = (shape, priority) => Object.freeze({ shape, priority });
export const SPARE_CHARTS = Object.freeze({
  rock: chart('dot', 15),
  ice: chart('dot', 15),
  derelict: chart('dot', 15),
  nebula: chart('cloud', 35),
  pulsar: chart('star', 30),
});

const CARDED = new Set(['thing', 'extra', 'wonder']);

export function chartOf(dest) {
  if (!dest || !CARDED.has(dest.place)) return null;
  const kind = dest.sub;
  const own = Object.hasOwn(THING_CARDS, kind) ? THING_CARDS[kind].chart : null;
  return own ?? (Object.hasOwn(SPARE_CHARTS, kind) ? SPARE_CHARTS[kind] : null);
}

const HALF = SECTOR / 2;
const finite3 = (a) => Array.isArray(a) && a.length >= 3 && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2]);
const sectorsOf = (sectors) => (!sectors ? [] : typeof sectors.values === 'function' ? sectors.values() : sectors);
const away = (at, f) => Math.sqrt((at[0] - f[0]) ** 2 + (at[1] - f[1]) ** 2 + (at[2] - f[2]) ** 2);
const across = (at, f) => Math.sqrt((at[0] - f[0]) ** 2 + (at[2] - f[2]) ** 2);
export const offFocus = (at, focus, level) => (level === 'system' ? away(at, focus) : across(at, focus));
const sizeOf = (row) => (Number.isFinite(row.size) ? row.size : 0);
// (a list row's number, read off its id's tail, `…:w<n>`: cheaper than the
// address's whole parse)
function numberOf(id) {
  const i = typeof id === 'string' ? id.lastIndexOf(':w') : -1;
  return i < 0 ? NaN : Number(id.slice(i + 2));
}

const originOf = (sector) => sector.origin ?? (Number.isFinite(sector.sx) && Number.isFinite(sector.sz) ? sectorCentre(sector.sx, sector.sy ?? 0, sector.sz) : null);

// how far a point is from a sector's cube (0 inside it), or with `flat` how far across from its column
function offCube(p, o, flat = false) {
  const bx = Math.max(0, Math.abs(p[0] - o[0]) - HALF);
  const by = flat ? 0 : Math.max(0, Math.abs(p[1] - o[1]) - HALF);
  const bz = Math.max(0, Math.abs(p[2] - o[2]) - HALF);
  return Math.sqrt(bx * bx + by * by + bz * bz);
}

// How far past its cube anything a sector lists can reach, worked out once a
// sector (a WeakMap: gone with it), so a sector whose cube, grown by that,
// is out of range has nothing in range and isn't read. At the system level
// that leaves lane 3's placesAround a sector or a few to read, not 27.
//   - A system reaches twice its reach past its star, as far as placesAround
//     looks for its bodies, and its star its own reach. Its planets aren't
//     read: lane 2's sectors make a planet's moons when first asked for
//     (withMoons), and only what's near should pay for that.
//   - A mover reaches to the edge of its whole path (lane 4a's movers are
//     their rows' paths, by rowAt). One that moves with no path can't be
//     bounded, so its sector is always read.
//   - The lattice is in its cube's cells, as placesAround's own gate for it
//     takes it: it reaches past the cube by its biggest thing's reach.
//   - Anything else reaches its own reach, or its size where that's more.
const margins = new WeakMap();
const LATTICE_REACH = Math.max(...THING_KINDS.map(({ kind, size }) => placeReach('thing', { kind, size: size[1] })));
const LATTICE_MOVES = THING_KINDS.some(({ kind }) => Boolean(thingCardOf(kind).move));

function pathBall(path) {
  if (path.type === 'kepler') return [path.focus, (path.q / (1 - path.e)) * (1 + path.e)];
  return [path.centre, path.radius];
}

function thingMargin(row, place, o) {
  const own = Math.max(sizeOf(row), placeReach(place, row));
  if (row.path) {
    const [c, r] = pathBall(row.path);
    return offCube(c, o) + r + own;
  }
  return thingCardOf(row.kind).move ? Infinity : offCube(row.at, o) + own;
}

function marginOf(sector, o) {
  let m = margins.get(sector);
  if (m !== undefined) return m;
  m = 0;
  for (const sys of sector.systems ?? []) m = Math.max(m, offCube(sys.at, o) + Math.max(placeReach('system', sys), 2 * sys.reach));
  for (const st of sector.stations ?? []) m = Math.max(m, offCube(st.at, o) + placeReach('station', st));
  for (const w of sector.wonders ?? []) m = Math.max(m, thingMargin(w, 'wonder', o));
  for (const rows of Object.values(sector.extras ?? {})) for (const row of rows) m = Math.max(m, thingMargin(row, 'extra', o));
  if (sector.things?.count) m = LATTICE_MOVES ? Infinity : Math.max(m, LATTICE_REACH);
  if (Number.isNaN(m)) m = Infinity; // (a broken row: read the sector)
  margins.set(sector, m);
  return m;
}

// whether anything of a sector can be within range of the focus (with `flat`, across: a margin past the
// cube bounds how far across past its column anything reaches too)
function reaches(sector, f, range, flat = false) {
  const o = originOf(sector);
  if (!o) return true;
  const d = offCube(f, o, flat);
  return d <= range || d <= range + marginOf(sector, o);
}

// The candidates of a call, kept between calls: each one's id, where it is
// and how far, and three lists of their indexes (the gargantuans, the
// systems, the things)
const ids = [];
const ats = [];
let far = new Float64Array(1024);
const BIG = [];
const SYSTEMS = [];
const THINGS = [];

function add(group, id, at, d) {
  const i = ids.length;
  if (i >= far.length) {
    const more = new Float64Array(far.length * 2);
    more.set(far);
    far = more;
  }
  ids.push(id);
  ats.push(at);
  far[i] = d;
  group.push(i);
}

function clear() {
  ids.length = 0;
  ats.length = 0;
  BIG.length = 0;
  SYSTEMS.length = 0;
  THINGS.length = 0;
}

// (nearer first, a tie to the one found first: a total order, so which are
// kept is the same whatever order the selection meets them in)
const nearer = (a, b) => (far[a] < far[b] ? -1 : far[a] > far[b] ? 1 : a - b);

// The k nearest of a into its first k places, in no order: a quickselect,
// since only the kept are sorted after (as around.js's)
function nearestFirst(a, k) {
  if (k <= 0 || k >= a.length) return;
  let lo = 0;
  let hi = a.length - 1;
  const at = k - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    const x = a[lo];
    const y = a[m];
    const z = a[hi];
    const p = nearer(x, y) < 0 ? (nearer(y, z) < 0 ? y : nearer(x, z) < 0 ? z : x) : nearer(x, z) < 0 ? x : nearer(y, z) < 0 ? z : y;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (nearer(a[i], p) < 0) i++;
      while (nearer(a[j], p) > 0) j--;
      if (i <= j) {
        const s = a[i];
        a[i] = a[j];
        a[j] = s;
        i++;
        j--;
      }
    }
    if (at <= j) hi = j;
    else if (at >= i) lo = i;
    else return;
  }
}

function keep(out, group, k) {
  nearestFirst(group, k);
  for (let j = 0; j < Math.min(k, group.length); j++) out.push(group[j]);
}

// the kept, nearest first, each id once, as rows of their own
function rowsOf(kept) {
  kept.sort(nearer);
  const out = [];
  const seen = new Set();
  for (const i of kept) {
    if (seen.has(ids[i])) continue;
    seen.add(ids[i]);
    const at = ats[i];
    out.push({ id: ids[i], at: [at[0], at[1], at[2]], dist: far[i] });
  }
  return out;
}

// a list row or legacy wonder where it is at t, to its edge, if within range across
function addThing(group, row, f, t, range) {
  const at = rowAt(row, t);
  const size = sizeOf(row);
  if (Math.max(0, across(at, f) - size) <= range) add(group, row.id, at, Math.max(0, away(at, f) - size));
}

function gather(sectors, f, t, range, level) {
  clear();
  for (const sector of sectorsOf(sectors)) {
    if (!sector || !reaches(sector, f, range, true)) continue;
    if (level === 'neighbourhood') {
      for (const sys of sector.systems ?? []) if (!sys.host && across(sys.at, f) <= range) add(SYSTEMS, sys.id, sys.at, away(sys.at, f));
      for (const w of sector.wonders ?? []) addThing(THINGS, w, f, t, range);
    }
    // (a list's rows are numbered on from its base, so its first says which
    // side of THING_BASE it is: a list round the systems is passed over but
    // for a gargantuan, with no number read)
    for (const rows of Object.values(sector.extras ?? {})) {
      const between = level === 'neighbourhood' && rows.length > 0 && numberOf(rows[0].id) < THING_BASE;
      for (const row of rows) {
        if (row.gargantuan === true) addThing(BIG, row, f, t, range);
        else if (between && numberOf(row.id) < THING_BASE) addThing(THINGS, row, f, t, range);
      }
    }
  }
}

function aroundFocus(sectors, f, t, range, max) {
  const near = [];
  for (const sector of sectorsOf(sectors)) if (sector && reaches(sector, f, range)) near.push(sector);
  const out = [];
  const seen = new Set();
  // (nearest first: the first past the range ends it)
  for (const r of placesAround(near, f, t, { ...AROUND, far: range, max })) {
    if (r.dist > range || out.length >= max) break;
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ id: r.id, at: r.at, dist: r.dist });
  }
  return out;
}

export function chartPlaces(sectors, focus, t, { level, range, max = CHARTED.max } = {}) {
  if (!finite3(focus) || !Number.isFinite(range) || !(range > 0)) return [];
  const n = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : CHARTED.max;
  if (level === 'system') return n ? aroundFocus(sectors, focus, t, range, n) : [];
  if (level !== 'neighbourhood' && level !== 'universe') return [];
  gather(sectors, focus, t, range, level);
  const kept = [];
  const big = Math.min(BIG.length, n);
  keep(kept, BIG, big);
  const room = n - big;
  const first = Math.min(SYSTEMS.length, Math.ceil(room * CHARTED.systems));
  const things = Math.min(THINGS.length, room - first);
  keep(kept, THINGS, things);
  keep(kept, SYSTEMS, Math.min(SYSTEMS.length, room - things));
  const out = rowsOf(kept);
  clear(); // (so a sector let go isn't held here)
  return out;
}
