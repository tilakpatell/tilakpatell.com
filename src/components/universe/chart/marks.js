// What the charts show, as place.js's marks, read from the map's own data:
// every place on the nav map (nav.js's DESTINATIONS, the galaxy's systems
// left to the list: they all sit at the gate), the chart's own three (the
// sun, the home system's name, the Curve's), the rings round the home
// system, the belt and the Curve, and the live marks from the scene's
// where() (the other pilots, the far fights, the generated planets round the
// ship: places/genMarks.js). Lane 6b adds the other generated places and events
// here, as more marks.
// And the chart's presets: the chips' views (CHART_VIEWS' names, middles and
// ranges), which one a view is looking at, and the view the nav map opens on,
// each the stage's (stage.js: seen through its camera, at its tilt).
//
// HAND_MARKS, markById(id), REGIONS, liveMarks(now)
// presetView(id, ship), presetOf(view), openView(ship)

import { STAGE } from './stage';
import { CHART_VIEWS, DESTINATIONS } from '../nav';
import { BELT, HOME_RADIUS, SECTORS, SUN } from '../layout';
import { byId } from '../universes';
import { NEIGHBOURHOODS, neighbourhoodById } from '../neighbourhoods';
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

// the scene's where(): the other pilots (unnamed, as they always were) and
// the far fights. Neither carries a height yet, so both sit level with the
// ship, on no stem (lane 6b adds it).
export function liveMarks(now) {
  if (!now) return [];
  const y = Number.isFinite(now.ship?.y) ? now.ship.y : 0;
  const ok = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z);
  return [
    ...(Array.isArray(now.pilots) ? now.pilots : []).filter(ok).map((p) => ({ id: `pilot:${p.id}`, kind: 'pilot', name: '', at: [p.x, y, p.z], priority: 70, color: '#9fd8ff', levels: NEAR, shape: 'pilot', pickable: false })),
    ...(Array.isArray(now.farFights) ? now.farFights : []).filter(ok).map((f) => ({ id: `fight:${f.id}`, kind: 'fight', name: f.label ?? '', at: [f.x, y, f.z], priority: 35, color: '#ff8a5c', levels: NEAR, shape: 'fight', pickable: false })),
    // (the Expanse's named regions round the ship: regionMarks.js)
    ...regionMarks(now.ship),
    // (the generated planets round the ship, in their own looks' colours, with their traits' tags: places/genMarks.js)
    ...generatedMarks(now.generated),
  ];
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
