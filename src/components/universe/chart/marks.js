// What the charts show, as place.js's marks, read from the map's own data:
// every place on the nav map (nav.js's DESTINATIONS, the galaxy's systems
// left to the list: they all sit at the gate), the chart's own three (the
// sun, the home system's name, the Curve's), the rings round the home
// system, the belt and the Curve, and the live marks from the scene's
// where(): the other pilots, the far fights, the traffic, the events going
// on and the way back, each at its own height; and with them the Expanse's
// named regions round the ship (regionMarks.js) and the generated planets
// round it (places/genMarks.js), which stay put. (The other generated places,
// the scene's chart's, are generated.js's marks.)
// And the chart's presets: the chips' views (CHART_VIEWS' names, middles and
// ranges), which one a view is looking at, and the view the nav map opens on,
// each the stage's (stage.js: seen through its camera, at its tilt).
//
// HAND_MARKS, markById(id), REGIONS
// liveMarks(now) → marks from where()'s pilots[] and farFights[] ({ id, x,
//   y, z }), traffic[] ({ id, kind, x, y, z }), events[] ({ id, kind, name,
//   x, y, z, big }) and cameFrom ({ id, name, at, key }), in that order, then
//   the regions round the ship and the planets of where()'s generated[]
// isLive(mark) → whether it's one of what moves or passes among liveMarks()'s
//   (a pilot, a fight, the traffic, an event, the way back): no place of the
//   core's, no region and no generated place
// presetView(id, ship), presetOf(view), openView(ship)
// OPEN, navOpen(ship) → the view the nav map opens on: close in on the ship, at
//   the map's scale, as wide as it takes to have the nearest place on the
//   stage; with no ship, everything, STAGE.open times wider than openView's

import { STAGE } from './stage';
import { CHART_VIEWS, DESTINATIONS } from '../nav';
import { BELT, HOME_RADIUS, SECTORS, SUN } from '../layout';
import { byId } from '../universes';
import { NEIGHBOURHOODS, neighbourhoodById } from '../neighbourhoods';
import { canonicalPlace } from '../places/ids';
import { CHART_WORDS } from '../words';
import { regionMarks } from './regionMarks';
import { CHART, createView, levelOf } from './projection';
import { generatedMarks } from '../places/genMarks';

const ALL = ['system', 'neighbourhood', 'universe'];
// (the Curve's moons are its own chart's: from outside it, its name stands for them)
const LEVELS = { station: ['system'], moon: ['system'], world: ALL, wonder: ALL };
const PRIORITY = { world: 60, wonder: 50, moon: 45, station: 40 };
const SHAPES = { Nebula: 'cloud', 'Black hole': 'hole', Star: 'star', Portal: 'portal' };
const NEAR = ['system', 'neighbourhood'];
// (everything in the Curve is its own chart's: from outside, it folds into the Curve's one mark, which opens it)
const CURVE_LEVELS = ['system'];

const placeMark = (d) => {
  const kind = d.kind === 'world' && byId(d.id)?.kind === 'moon' ? 'moon' : d.kind;
  const shape = SHAPES[d.type] ?? 'dot';
  return Object.freeze({
    id: d.id,
    kind,
    name: d.name,
    at: d.at,
    priority: shape === 'portal' ? 30 : PRIORITY[kind],
    color: d.color,
    levels: d.sector === 'rickmorty' ? CURVE_LEVELS : LEVELS[kind],
    shape,
    reach: d.reach,
    pickable: true,
  });
};

export const HAND_MARKS = Object.freeze([
  ...DESTINATIONS.filter((d) => d.kind !== 'system').map(placeMark),
  // (prefixed: 'home' is already a station's id)
  Object.freeze({ id: 'chart:sun', kind: 'sun', name: '', at: SUN.at, priority: 95, color: '#ffbf5e', levels: ALL, shape: 'sun', reach: SUN.r, pickable: false }),
  Object.freeze({ id: 'chart:home', kind: 'region', name: CHART_VIEWS.home.name, at: [0, 0, 0], priority: 90, color: '#9fd8ff', levels: ['neighbourhood', 'universe'], shape: 'dot', pickable: false }),
  // (each neighbourhood's name over its middle, from far enough out to see it whole)
  ...NEIGHBOURHOODS.map((n) => Object.freeze({ id: `chart:${n.id}`, kind: 'region', name: n.name, at: n.centre, priority: 80, color: '#9fd8ff', levels: ['neighbourhood', 'universe'], shape: 'dot', pickable: false })),
  Object.freeze({ id: 'chart:curve', kind: 'region', name: CHART_VIEWS.rickmorty.name, at: SECTORS.rickmorty.origin, priority: 85, color: '#9fd8ff', levels: ['neighbourhood', 'universe'], shape: 'dot', pickable: false }),
]);
const BY_ID = new Map(HAND_MARKS.map((m) => [m.id, m]));
export const markById = (id) => BY_ID.get(id) ?? null;

// the rings the chart draws round parts of the map (there's no edge any
// more: space goes on, so the main map's old dashed edge isn't one)
export const REGIONS = Object.freeze([
  { id: 'home', centre: [0, 0, 0], radius: HOME_RADIUS, levels: ['neighbourhood', 'universe'] },
  { id: 'belt', centre: [0, 0, 0], radius: (BELT.inner + BELT.outer) / 2, levels: ['system'] },
  { id: 'curve', centre: SECTORS.rickmorty.origin, radius: SECTORS.rickmorty.edge, levels: NEAR },
]);

// the scene's where(), each at its own height on its stem: the other pilots
// (unnamed, as they always were, and at every level: another pilot is worth
// seeing from anywhere), the far fights, the traffic close in (unnamed), the
// events going on by their names, and the way back. A height missing (an
// older pilot's pose, a where() from before the traffic) sits level with the
// ship, as everything did before. An entry with no id, a second with the same
// id, or one with no place in space is left out. The way back is a place
// travel takes you to when its id is one (a wormhole), else only a mark.
// After them, what's named round the ship but doesn't move: the Expanse's
// regions and the generated planets of where()'s `generated`.
export function liveMarks(now) {
  if (!now) return [];
  const shipY = Number.isFinite(now.ship?.y) ? now.ship.y : 0;
  const at = (e) => [e.x, Number.isFinite(e.y) ? e.y : shipY, e.z];
  const seen = new Set();
  const fresh = (id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const ok = (e) => e?.id != null && Number.isFinite(e.x) && Number.isFinite(e.z);
  const each = (list, prefix, mark) => (Array.isArray(list) ? list : []).filter((e) => ok(e) && fresh(`${prefix}:${e.id}`)).map((e) => ({ id: `${prefix}:${e.id}`, at: at(e), ...mark(e) }));
  return [
    ...each(now.pilots, 'pilot', () => ({ kind: 'pilot', name: '', priority: 70, color: '#9fd8ff', levels: ALL, shape: 'pilot', pickable: false })),
    ...each(now.farFights, 'fight', (f) => ({ kind: 'fight', name: f.label ?? '', priority: 35, color: '#ff8a5c', levels: NEAR, shape: 'fight', pickable: false })),
    ...each(now.traffic, 'traffic', () => ({ kind: 'traffic', name: '', priority: 10, color: '#9fd8ff', levels: ['system'], shape: 'traffic', pickable: false })),
    ...each(now.events, 'event', (e) => ({ kind: 'event', name: typeof e.name === 'string' ? e.name : '', priority: e.big ? 48 : 36, color: '#ffb347', levels: NEAR, shape: 'event', pickable: false })),
    ...wayBack(now.cameFrom),
    // (the Expanse's named regions round the ship: regionMarks.js)
    ...regionMarks(now.ship),
    // (the generated planets round the ship, in their own looks' colours, with their traits' tags: places/genMarks.js)
    ...generatedMarks(now.generated),
  ];
}

const LIVE = new Set(['pilot', 'fight', 'traffic', 'event', 'came']);
export const isLive = (mark) => LIVE.has(mark?.kind);

function wayBack(c) {
  const a = c?.at;
  if (c?.id == null || !Array.isArray(a) || a.length < 3 || !a.slice(0, 3).every(Number.isFinite)) return [];
  const place = canonicalPlace(c.id);
  return [{ id: place ?? `came:${c.id}`, kind: 'came', name: CHART_WORDS.cameFrom, at: [a[0], a[1], a[2]], priority: 75, color: '#9fd8ff', levels: ALL, shape: 'portal', pickable: place !== null }];
}

// the chart's region names, each a button: the mark's id → the view it opens
// (CHART_VIEWS' own, or a neighbourhood's, zoomed in on it)
export const REGION_OF = Object.freeze({ 'chart:home': 'home', 'chart:curve': 'rickmorty', ...Object.fromEntries(NEIGHBOURHOODS.map((n) => [`chart:${n.id}`, n.id])) });
// (every view the nav map is sent to is the stage's: through its camera, at its tilt)
const LENS = { lens: STAGE.lens, pitch: STAGE.pitch };
const NEIGHBOURHOOD_RANGE = 30000; // (a neighbourhood's places a few thousand apart, all on the chart, its names apart)

export function presetView(id, ship) {
  const n = neighbourhoodById(id);
  if (n) return createView({ ...LENS, focus: [...n.centre], range: NEIGHBOURHOOD_RANGE, follow: false });
  const c = CHART_VIEWS[id] ?? CHART_VIEWS.all;
  const y = Number.isFinite(ship?.y) ? ship.y : 0;
  return createView({ ...LENS, focus: [c.origin[0], y, c.origin[2]], range: c.r, follow: false });
}

const curveFrom = (f) => Math.hypot(f[0] - SECTORS.rickmorty.origin[0], f[2] - SECTORS.rickmorty.origin[2]);
// which part of space the chart is looking at, for the chips' pressed one
export function presetOf(view) {
  const f = view.focus;
  if (curveFrom(f) <= SECTORS.rickmorty.edge) return 'rickmorty';
  if (Math.hypot(f[0], f[2]) <= 2 * HOME_RADIUS && levelOf(view.range) === 'system') return 'home';
  return 'all';
}

export function openView(ship) {
  if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) return presetView('all', null);
  const focus = [ship.x, Number.isFinite(ship.y) ? ship.y : 0, ship.z];
  // (out wide enough to see every neighbourhood from anywhere near the Core: nav.js's Universe view)
  return createView({ ...LENS, focus, range: curveFrom(focus) <= SECTORS.rickmorty.edge ? CHART_VIEWS.rickmorty.r : Math.max(CHART.range.open, CHART_VIEWS.all.r), follow: true });
}

// The nav map opens close in on the ship, at the map's own scale: near
// enough that the ship (helm.js's shipLength: a piece on the board, SHIP_AS long)
// is a ship among what's round it, a station near its size, a world or the
// sun well over it. Opened on everything, the ship was a marker bigger than a
// neighbourhood and the map a knot of lights under it. It opens as near as
// OPEN.near when the ship is at a place (helm.js's SHIP_AT), and wider the further the nearest one is
// (OPEN.room times as far as its middle: the place inside the stage, not on its edge, and a world the ship
// is beside a globe on the stage, not a wall across it), so
// there's always somewhere on the stage to drive to, out to OPEN.far, and
// no wider: the ship is what the map opens on, big enough to see and drive.
// The Universe chip is the way out to everything. With no ship
// there's none to size the map by: everything, STAGE.open times wider than
// the hand-made places need, the Expanse's regions round them.
export const OPEN = Object.freeze({ near: 210, far: 2400, room: 1.15, pad: 60 });
export function navOpen(ship) {
  const v = openView(ship);
  if (!v.follow) return levelOf(v.range) === 'universe' ? { ...v, range: v.range * STAGE.open } : v;
  // (how far the nearest place's edge is, across the plane: the sun too, the home system's middle)
  let gap = Infinity;
  let reach = 0;
  for (const m of HAND_MARKS) {
    if (!m.pickable && m.kind !== 'sun') continue;
    const g = Math.hypot(m.at[0] - v.focus[0], m.at[2] - v.focus[2]) - (m.reach ?? 0);
    if (g < gap) [gap, reach] = [g, m.reach ?? 0];
  }
  return { ...v, range: Math.min(OPEN.far, Math.max(OPEN.near, (Math.max(0, gap) + reach) * OPEN.room + OPEN.pad)) };
}
