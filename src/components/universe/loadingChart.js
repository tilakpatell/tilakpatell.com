// The loading page's chart (LoadingChart.jsx draws it, “Charting the
// universe”): the universe seen from above as it loads, the home system in
// the middle and the seven neighbourhoods round it, each where it is. A
// neighbourhood's bearing is true; its distance is squeezed by SPAN so the
// farthest (the Maelstrom, 404,600 out) sits just inside the chart's rim.
// Its worlds are spread SPREAD times further from its middle than they lie,
// so each has a dot of its own. Pure, tested in Node.
//
// The chart is charted as the universe loads: everything within reachAt(k)
// of the middle shows. The reach grows fastest at first, so the long wait
// for the shaders has worlds coming in: the home system at once, the first
// worlds as the charts are in (a sixth of the way), all but the far two by
// halfway, those by nine tenths.
//
// Each universe its own chart, so the page charts where the ship is going
// (loadingWhere.js says where): the shared universe's, a pocket universe's
// (the same hand-made middle, as the map's, but its own generated systems
// and its own stars, from its seed) or the Central Finite Curve's, the
// Rick and Morty sector a portal away (its Citadel and sun in the middle,
// its ten worlds round them, its wall the rim). A universe's generated
// systems are the sky's own far stars (expanse/gen/space.js's leadSystems:
// each sector's first LEAD), so a dot is a system that is there; they're
// drawn a band of reach at a time (BANDS), each band lit once the reach has
// passed its outer edge.
//
// CHART: the shared universe's, its generated systems left out (chartFor's
//   are with them): { kind, centre, home: [{ id, label, swatch, x, y }],
//          regions: [{ id, name, about, x, y, r, bearing, side, extent, worlds: [{ id, label, world, swatch, x, y, r, bearing }] }],
//          rings: [{ r, label }], spokes: [bearing…], stars: [{ x, y, s, a }], bands: [{ r, systems: [{ id, x, y, r, c }] }] }
// chartFor(kind = 'universe', universe = UNIVERSE) → a Chart, made once a kind and seed
// markOn(chart, at) → { x, y, r, bearing, out }: where a point (map units) is
//   drawn on a chart: in the home system as its stations are, in a
//   neighbourhood as its worlds are (spread SPREAD times about its middle),
//   elsewhere at its true place; past the rim, on the rim at its bearing,
//   `out` the sectors it is from home (0 inside)
//   x, y: -1…1 across the chart, y down the screen (the map's +z); r: 0…1
//   out from the middle; bearing: degrees clockwise from the top; side: which
//   way a region's name reads, away from the middle (towards it, near the
//   rim: RIM); extent: how far its
//   farthest world is drawn from its middle
// reachAt(k) → 0…1, how far out is charted at progress k (0…1)
// chartedAt(k, chart = CHART) → { worlds, regions, systems, total: { worlds, regions, systems } }
// litBands(k) → how many of a chart's BANDS are lit at progress k

import { HOME_RADIUS, LAID, POSITIONS, RING, SECTORS } from './layout';
import { NEIGHBOURHOODS, neighbourhoodById } from './neighbourhoods';
import { MOONS, UNIVERSES, byId } from './universes';
import { regionAt } from './regions';
import { LEAD, UNIVERSE, leadSystems } from '../expanse/shared/gen';
import { LOADING_WORDS } from './words';

export const SPAN = 430000; // map units across the chart's radius
export const SPREAD = 4; // a world's offset from its neighbourhood's middle, drawn this many times longer
export const HOME_R = 0.035; // the stations' ring, drawn
export const SECTOR = 120000; // map units to a sector (neighbourhoods.js)
export const RIM = 0.85; // a region past this names itself inward: the rim's side of it is the bearings'
export const BANDS = 12; // the generated systems drawn in this many bands of reach, each lit at once
export const CURVE_SPAN = SECTORS.rickmorty.edge; // the Curve's chart: its wall at the rim
const HOME_OUT = 2; // a point within this many home radii of the sun is in the home system, drawn as its stations are
const AREA = 1.5; // a point within this many of its farthest world's distances of a neighbourhood's middle is in it

const round = (v) => Math.round(v * 10000) / 10000;
const bearingOf = (x, y) => round((((Math.atan2(x, -y) * 180) / Math.PI) % 360 + 360) % 360);

// a seeded pick, so the stars are the same each time (and in a test)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const starsOf = (seed) => {
  const pick = seeded(seed);
  return Array.from({ length: 150 }, () => ({ x: round(pick() * 2.4 - 1.2), y: round(pick() * 2.4 - 1.2), s: round(0.4 + pick() * 1.1), a: round(0.15 + pick() * 0.6) }));
};
const spokes = () => Array.from({ length: 12 }, (_, i) => i * 30); // (numbered at the four quarters: the rest are the names')
const sideOf = (x, r) => ((x < 0) === (r <= RIM) ? 'left' : 'right');

// where a point is drawn on the universe's chart (markOn's rule): the home
// system as its stations, a neighbourhood spread about its middle as its
// worlds, anywhere else where it is
const HOME_AT = HOME_R / RING;
const AREAS = NEIGHBOURHOODS.filter((n) => Object.keys(n.members).length).map((n) => ({
  n,
  r: AREA * Math.max(...[...Object.values(n.members), ...Object.values(n.landmarks)].map(([dx, , dz]) => Math.hypot(dx, dz))),
}));
function areaOf(x, y, z) {
  const region = regionAt(x, y, z);
  const n = region?.neighbourhood ? neighbourhoodById(region.neighbourhood) : null;
  return n ?? AREAS.find((a) => Math.hypot(x - a.n.centre[0], z - a.n.centre[2]) <= a.r)?.n ?? null;
}
function universeAt([x, y, z]) {
  if (Math.hypot(x, z) <= HOME_RADIUS * HOME_OUT) return [x * HOME_AT, z * HOME_AT];
  const n = areaOf(x, y, z);
  if (!n) return [x / SPAN, z / SPAN];
  const [cx, , cz] = n.centre;
  return [(cx + (x - cx) * SPREAD) / SPAN, (cz + (z - cz) * SPREAD) / SPAN];
}
const curveAt = ([x, , z]) => {
  const [ox, , oz] = SECTORS.rickmorty.origin;
  return [(x - ox) / CURVE_SPAN, (z - oz) / CURVE_SPAN];
};

function build() {
  const stations = UNIVERSES.filter((u) => u.kind === 'core');
  const home = stations.map((u) => {
    const [x, , z] = POSITIONS[u.id];
    const d = Math.hypot(x, z) || 1;
    return { id: u.id, label: u.label, swatch: u.swatch, x: round((x / d) * HOME_R), y: round((z / d) * HOME_R) };
  });
  const regions = NEIGHBOURHOODS.filter((n) => Object.keys(n.members).length).map((n) => {
    const [cx, , cz] = n.centre;
    const worlds = Object.entries(n.members).map(([id, [dx, , dz]]) => {
      const u = byId(id);
      const wx = round((cx + dx * SPREAD) / SPAN);
      const wy = round((cz + dz * SPREAD) / SPAN);
      return { id, label: u.label, world: u.world ?? u.label, swatch: u.swatch, x: wx, y: wy, r: round(Math.hypot(wx, wy)), bearing: bearingOf(wx, wy) };
    });
    // (its middle drawn where its worlds are, so its ring rounds them)
    const x = round(worlds.reduce((t, w) => t + w.x, 0) / worlds.length);
    const y = round(worlds.reduce((t, w) => t + w.y, 0) / worlds.length);
    const extent = round(Math.max(0, ...worlds.map((w) => Math.hypot(w.x - x, w.y - y))));
    const r = round(Math.hypot(x, y));
    return { id: n.id, name: n.name, about: n.about, x, y, r, bearing: bearingOf(x, y), side: sideOf(x, r), extent, worlds };
  });
  const rings = [1, 2, 3].map((n) => ({ r: round((n * SECTOR) / SPAN), label: `${n} sector${n > 1 ? 's' : ''}` }));
  return { kind: 'universe', centre: LOADING_WORDS.centre.universe, home, regions, rings, spokes: spokes(), stars: starsOf(0x5eed), bands: [] };
}

export const CHART = build();

// a universe's generated systems, the sky's far stars, in BANDS of reach
function bandsOf(universe) {
  const most = Math.ceil(SPAN / SECTOR);
  const bands = Array.from({ length: BANDS }, (_, i) => ({ r: round((i + 1) / BANDS), systems: [] }));
  for (let sx = -most; sx <= most; sx++)
    for (let sz = -most; sz <= most; sz++)
      for (const s of leadSystems(universe, sx, 0, sz, LEAD)) {
        const x = round(s.at[0] / SPAN);
        const y = round(s.at[2] / SPAN);
        const r = round(Math.hypot(x, y));
        if (r > 1) continue;
        bands[Math.min(BANDS - 1, Math.floor(r * BANDS))].systems.push({ id: s.id, x, y, r, c: s.star.color });
      }
  return bands;
}

// the Central Finite Curve's chart: the Citadel and its sun in the middle, each of its worlds a region of its own
function buildCurve() {
  const regions = MOONS.map((m) => {
    const [x0, y0] = curveAt(LAID[m.id]);
    const x = round(x0);
    const y = round(y0);
    const r = round(Math.hypot(x, y));
    const w = { id: m.id, label: m.label, world: m.label, swatch: m.swatch, x, y, r, bearing: bearingOf(x, y) };
    return { id: m.id, name: m.label, about: '', x, y, r, bearing: w.bearing, side: sideOf(x, r), extent: 0, worlds: [w] };
  });
  const rings = [2000, 4000].map((d) => ({ r: round(d / CURVE_SPAN), label: `${d.toLocaleString('en-GB')} out` }));
  return { kind: 'curve', centre: LOADING_WORDS.centre.curve, home: [], regions, rings, spokes: spokes(), stars: starsOf(0xc137), bands: [] };
}

const made = new Map();
export function chartFor(kind = 'universe', universe = UNIVERSE) {
  const key = kind === 'curve' ? 'curve' : `universe|${universe}`;
  if (!made.has(key)) {
    const seed = typeof universe === 'bigint' ? Number(BigInt.asUintN(32, universe)) : 0;
    made.set(key, kind === 'curve' ? buildCurve() : { ...CHART, stars: universe === UNIVERSE ? CHART.stars : starsOf(seed), bands: bandsOf(universe) });
  }
  return made.get(key);
}

export function markOn(chart, at) {
  const [x0, y0] = chart.kind === 'curve' ? curveAt(at) : universeAt(at);
  const r = Math.hypot(x0, y0);
  const bearing = bearingOf(x0, y0);
  if (r <= 1) return { x: round(x0), y: round(y0), r: round(r), bearing, out: 0 };
  // (past the rim: on it, at its bearing, with how far out it is)
  const b = (bearing * Math.PI) / 180;
  return { x: round(Math.sin(b)), y: round(-Math.cos(b)), r: 1, bearing, out: Math.max(1, Math.round(Math.hypot(at[0], at[2]) / SECTOR)) };
}

const clamp01 = (k) => (Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0);
export const reachAt = (k) => round(0.06 + 0.94 * clamp01(k) ** 0.4);
export const litBands = (k) => Math.min(BANDS, Math.floor(reachAt(k) * BANDS + 1e-9));

export function chartedAt(k, chart = CHART) {
  const reach = reachAt(k);
  const worlds = chart.regions.flatMap((r) => r.worlds);
  const lit = litBands(k);
  return {
    worlds: worlds.filter((w) => w.r <= reach).length,
    regions: chart.regions.filter((r) => r.worlds.some((w) => w.r <= reach)).length,
    systems: chart.bands.slice(0, lit).reduce((t, b) => t + b.systems.length, 0),
    total: { worlds: worlds.length, regions: chart.regions.length, systems: chart.bands.reduce((t, b) => t + b.systems.length, 0) },
  };
}
