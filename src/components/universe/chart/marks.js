// What the charts show, as place.js's marks, read from the map's own data:
// every place on the nav map (nav.js's DESTINATIONS, the galaxy's systems
// left to the list: they all sit at the gate), the parts of space (groups.js), the rings round the home
// system and the belt, and the live marks from the scene's
// where(): the other pilots, the far fights, the traffic, the events going
// on and the way back, each at its own height; and with them the generated
// planets round the ship (places/genMarks.js) and the rich fields scanned round it
// (cargo/richFields.js), which stay put. (The other generated places,
// the scene's chart's, are generated.js's marks.)
// And the chart's presets: the chips' views (CHART_VIEWS' names, middles and
// ranges), which one a view is looking at, and the view the nav map opens on,
// each the stage's (stage.js: seen through its camera, at its tilt).
//
// HAND_MARKS, markById(id), REGIONS
// liveMarks(now) → marks from where()'s pilots[] and farFights[] ({ id, x,
//   y, z }), traffic[] ({ id, kind, x, y, z }), events[] ({ id, kind, name,
//   x, y, z, big }) and cameFrom ({ id, name, at, key }), in that order, then
//   the planets of where()'s generated[], then its rich fields, ore[] ({ id, name, type, at }):
//   each a pickable wonder, its name with “· rich” as the scene made it, an ore's gold, `named`: named
//   on the chart as a place of the core's is, not given way like the rest of the generated (NavChart.jsx)
// isLive(mark) → whether it's one of what moves or passes among liveMarks()'s
//   (a pilot, a fight, the traffic, an event, the way back): no place of the
//   core's and no generated place
// presetView(id, ship), presetOf(view), openView(ship)
// navOpen(ship, selected) → the Solar System at home, shipView(ship) elsewhere
// OPEN, shipView(ship) → close in on the ship, at
//   the map's scale, as wide as it takes to have the nearest place on the
//   stage; with no ship, everything, STAGE.open times wider than openView's

import { STAGE } from './stage';
import { CHART_VIEWS, DESTINATIONS } from '../nav';
import { EARTH, HOME_AT, HOME_RADIUS, SUN } from '../layout';
import { orbitOf } from '../../../lib/space/milkyway';
import { SOLAR_PLANETS } from '../solarSystem';
import { byId } from '../universes';
import { neighbourhoodById } from '../neighbourhoods';
import { canonicalPlace } from '../places/ids';
import { CHART_WORDS } from '../words';
import { CHART, createView, levelOf } from './projection';
import { generatedMarks } from '../places/genMarks';
import { GROUP, GROUPS, groupOf } from './groups';

const ALL = ['system', 'neighbourhood', 'universe'];
// (the Curve's moons are named close in only)
const LEVELS = { station: ['system'], moon: ['system'], world: ALL, wonder: ALL };
const PRIORITY = { world: 60, wonder: 50, moon: 45, station: 40 };
const SHAPES = { Nebula: 'cloud', 'Black hole': 'hole', Star: 'star', Portal: 'portal' };
const NEAR = ['system', 'neighbourhood'];
// (the old pocket's places, still in nav.js's DESTINATIONS for Fly to till 4b-4 settles them: close in only, in no
// part of space, so from outside nothing of the Curve is drawn on the map: it's a universe of its own, /curve)
const CURVE_LEVELS = ['system'];

const placeMark = (d) => {
  const kind = d.kind === 'world' && byId(d.id)?.kind === 'moon' ? 'moon' : d.kind;
  const shape = d.id === 'sun' ? 'sun' : SHAPES[d.type] ?? 'dot';
  return Object.freeze({
    id: d.id,
    kind,
    name: d.name,
    at: d.at,
    solar: d.solar || d.id === EARTH,
    priority: shape === 'sun' ? 95 : shape === 'portal' ? 30 : PRIORITY[kind],
    color: d.color,
    levels: d.id === 'moon' ? LEVELS.moon : d.sector === 'rickmorty' ? CURVE_LEVELS : LEVELS[kind],
    shape,
    reach: d.reach,
    pickable: true,
    // (the part of space it belongs to: named when that's open on the chart, a light in it when it's closed, groups.js)
    group: groupOf(d.id),
  });
};

// The galaxy's systems, through the Star Wars gate: nav.js has each at the gate's own place (a trip to one is a
// trip to the gate, and on through it), so on the chart they were one dot, left to the list. Close in, each is its
// own star on a ring round the gate's dot, evenly spaced, in its own colour, to pick as the list picks it. Where
// it's drawn only: its destination, its trips and its distances are the gate's, as before. In the gate's part of
// space (its group's, groups.js): named when that's open, a light when it's closed, never some of each; thinned
// where they crowd as any names are. Not the mini-map's (its own small map): NavMap.jsx merges them in.
// The gate goes round with its world (worldsNow.js moves its `at` in place), so the ring is laid round where it
// is when it's asked for, never kept: a ring kept would be left behind (worldsFollow.test.js).
// FAN: { ring } (the ring's radius, in the gate's reaches); fanMarks() → the marks, round the gate as it is now
export const FAN = Object.freeze({ ring: 2.5 });
const GATE = DESTINATIONS.find((d) => d.id === 'starwars');
const FANNED = GATE ? DESTINATIONS.filter((d) => d.kind === 'system' && d.via === GATE.id) : [];
const FAN_LEVELS = Object.freeze(['system']);
export function fanMarks() {
  if (!GATE) return [];
  const g = GATE.at;
  const r = GATE.reach * FAN.ring;
  return FANNED.map((d, i) => {
    const a = (i / FANNED.length) * Math.PI * 2;
    return { id: d.id, kind: 'system', name: d.name, at: [g[0] + Math.cos(a) * r, g[1], g[2] + Math.sin(a) * r], priority: 35, color: d.color, levels: FAN_LEVELS, shape: 'star', reach: 0, pickable: true, group: groupOf(GATE.id), fan: GATE.id };
  });
}

const PRIORITY_OF = { 'chart:core': 92, 'chart:home': 90 };
export const HAND_MARKS = Object.freeze([
  ...DESTINATIONS.filter((d) => d.kind !== 'system').map(placeMark),
  // (each part of space's name over its middle, groups.js: the Core, the home system (prefixed: 'home' is a station's
  // id) and the neighbourhoods. At every level: whether one is on the chart is its group's to say, by its
  // size on the page. `sub` is what's in it, said beside its name while it's closed)
  ...GROUPS.map((g) => Object.freeze({ id: g.id, kind: 'region', name: g.name, sub: g.sub, at: g.at, priority: PRIORITY_OF[g.id] ?? 80, color: '#9fd8ff', levels: ALL, shape: 'dot', reach: g.radius, pickable: false, group: g.parent })),
]);
// The Moon belongs beside Earth in the list even when its orbit is smaller than a pixel.
export const SOLAR_ORDER = ['sun', ...SOLAR_PLANETS.flatMap(({ id }) => id === EARTH ? [id, 'moon'] : [id])];
const BY_ID = new Map(HAND_MARKS.map((m) => [m.id, m]));
export const markById = (id) => BY_ID.get(id) ?? null;

// the rings the chart draws round parts of the map (there's no edge any
// more: space goes on, so the main map's old dashed edge isn't one)
export const REGIONS = Object.freeze([
  { id: 'home', centre: HOME_AT, radius: HOME_RADIUS, levels: ['neighbourhood', 'universe'] },
  // the main belt round the Sun, at its middle (2.7 AU on the site's one scale, lib/space/milkyway.js), not round home
  { id: 'belt', centre: SUN.at, radius: orbitOf(2.7), levels: ['system'] },
]);

// the scene's where(), each at its own height on its stem: the other pilots
// (unnamed, as they always were, and at every level: another pilot is worth
// seeing from anywhere), the far fights, the traffic close in (unnamed), the
// hunters still after you, close in (unnamed, a red chevron each), the
// events going on by their names, and the way back. A height missing (an
// older pilot's pose, a where() from before the traffic) sits level with the
// ship, as everything did before. An entry with no id, a second with the same
// id, or one with no place in space is left out. The way back is a place
// travel takes you to when its id is one (a wormhole), else only a mark.
// After them, what's named round the ship but doesn't move: the generated
// planets of where()'s `generated`.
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
    // (the hunters still after you, close in: unnamed, as the traffic is, so no name gives way to them)
    ...each(now.hunters, 'hunter', () => ({ kind: 'hunter', name: '', priority: 40, color: '#ff5a4e', levels: NEAR, shape: 'hunter', pickable: false })),
    ...each(now.events, 'event', (e) => ({ kind: 'event', name: typeof e.name === 'string' ? e.name : '', priority: e.big ? 48 : 36, color: '#ffb347', levels: NEAR, shape: 'event', pickable: false })),
    ...wayBack(now.cameFrom),
    // (the generated planets round the ship, in their own looks' colours, with their traits' tags: places/genMarks.js)
    ...generatedMarks(now.generated),
    // (the rich fields scanned round the ship with ore left, named “· rich”: cargo/richFields.js; a lean one never)
    ...oreMarks(now.ore, fresh),
    // (your cargo pod, where you went down, on every level: signatures/pod.js; a course to it from the Cargo tab)
    ...podMarks(now.pod),
  ];
}

function podMarks(pod) {
  const a = pod?.at;
  if (!Array.isArray(a) || a.length < 3 || !a.slice(0, 3).every(Number.isFinite)) return [];
  return [{ id: 'pod', kind: 'pod', name: CHART_WORDS.pod(pod.units ?? 0), at: [a[0], a[1], a[2]], priority: 80, color: '#ffd166', levels: ALL, shape: 'dot', pickable: false, named: true }];
}

// (over the plainest generated planet and under a hand-made name, as a planet with traits is: places/genMarks.js)
const ORE = Object.freeze({ priority: 22, color: '#e8b04a', levels: Object.freeze(['system', 'neighbourhood']) });
function oreMarks(list, fresh) {
  const ok = (f) => canonicalPlace(f?.id) !== null && Array.isArray(f.at) && f.at.length >= 3 && f.at.slice(0, 3).every(Number.isFinite);
  return (Array.isArray(list) ? list : []).filter((f) => ok(f) && fresh(canonicalPlace(f.id))).map((f) => ({ id: canonicalPlace(f.id), kind: 'wonder', name: f.name ?? '', type: f.type, at: [f.at[0], f.at[1], f.at[2]], priority: ORE.priority, color: ORE.color, levels: ORE.levels, shape: 'dot', pickable: true, generated: true, named: true }));
}

const LIVE = new Set(['pilot', 'fight', 'traffic', 'event', 'came', 'wake', 'hunter']); // (the Maw's wake's name too: chart/wake.js; the hunters after you)
export const isLive = (mark) => LIVE.has(mark?.kind);

function wayBack(c) {
  const a = c?.at;
  if (c?.id == null || !Array.isArray(a) || a.length < 3 || !a.slice(0, 3).every(Number.isFinite)) return [];
  const place = canonicalPlace(c.id);
  return [{ id: place ?? `came:${c.id}`, kind: 'came', name: CHART_WORDS.cameFrom, at: [a[0], a[1], a[2]], priority: 75, color: '#9fd8ff', levels: ALL, shape: 'portal', pickable: place !== null }];
}

// the chart's region names, each a button: the mark's id → the view it opens
// (CHART_VIEWS' own, or a neighbourhood's, zoomed in on it)
export const REGION_OF = Object.freeze(Object.fromEntries(GROUPS.map((g) => [g.id, g.key])));
// (every view the nav map is sent to is the stage's: through its camera, at its tilt)
const LENS = { lens: STAGE.lens, pitch: STAGE.pitch };
// A neighbourhood opens GROUP.fit times as wide as it reaches (groups.js): its
// places all on the chart, and wide enough on any stage, a phone's too, that
// it's open and they're named. The Core opens on all of it, a little past its edge.
const CORE_FIT = 1.4;
const GROUP_BY_KEY = Object.fromEntries(GROUPS.map((g) => [g.key, g]));
export function presetView(id, ship) {
  const y = Number.isFinite(ship?.y) ? ship.y : 0;
  const c = CHART_VIEWS[id];
  if (id === 'solar') return createView({ ...LENS, solar: true, focus: SUN.at, range: c.r });
  if (c) return createView({ ...LENS, focus: [c.origin[0], y, c.origin[2]], range: c.r, follow: false });
  const g = GROUP_BY_KEY[id];
  if (!g) return presetView('all', ship);
  const n = neighbourhoodById(id);
  return createView({ ...LENS, focus: n ? [...n.centre] : [g.at[0], y, g.at[2]], range: g.radius * (g.plain ? CORE_FIT : GROUP.fit), follow: false });
}

// which part of space the chart is looking at, for the chips' pressed one
export function presetOf(view) {
  const f = view.focus;
  if (view.solar && !view.follow && view.range <= CHART_VIEWS.solar.r * 2 && levelOf(view.range) !== 'system' && Math.hypot(f[0] - SUN.at[0], f[2] - SUN.at[2]) < view.range) return 'solar';
  if (Math.hypot(f[0], f[2]) <= 2 * HOME_RADIUS && levelOf(view.range) === 'system') return 'home';
  return 'all';
}

export function openView(ship) {
  if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) return presetView('all', null);
  const focus = [ship.x, Number.isFinite(ship.y) ? ship.y : 0, ship.z];
  // (out wide enough to see every neighbourhood from anywhere near the Core: nav.js's Universe view)
  return createView({ ...LENS, focus, range: Math.max(CHART.range.open, CHART_VIEWS.all.r), follow: true });
}

// The home arrival and the stations open on the Solar System. Away from home
// the chart opens close in on the ship, as the Back to the ship button always can.
export function navOpen(ship, selected = null) {
  // A new visitor can browse home before picking a ship. Preserve the
  // wider view when opening the chart from a different world’s page.
  if (!ship && (!selected || SOLAR_ORDER.includes(selected))) return presetView('solar', null);
  // Portrait arrivals can be farther from Earth than the local view's zoom
  // limit. Use the chart's system distance for home, independent of zoom.
  if (ship && Math.hypot(ship.x, ship.y ?? 0, ship.z) < CHART.levels[0].upTo) return presetView('solar', ship);
  return shipView(ship);
}

// The local view is close in on the ship, at the map's own scale: near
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
// the hand-made places need, the Expanse's open plane round them.
export const OPEN = Object.freeze({ near: 210, far: 2400, room: 1.15, pad: 60 });
export function shipView(ship) {
  const v = openView(ship);
  if (!v.follow) return levelOf(v.range) === 'universe' ? { ...v, range: v.range * STAGE.open } : v;
  // (how far the nearest place's edge is, across the plane: including the Sun)
  let gap = Infinity;
  let reach = 0;
  for (const m of HAND_MARKS) {
    if (!m.pickable) continue;
    const g = Math.hypot(m.at[0] - v.focus[0], m.at[2] - v.focus[2]) - (m.reach ?? 0);
    if (g < gap) [gap, reach] = [g, m.reach ?? 0];
  }
  return { ...v, range: Math.min(OPEN.far, Math.max(OPEN.near, (Math.max(0, gap) + reach) * OPEN.room + OPEN.pad)) };
}
