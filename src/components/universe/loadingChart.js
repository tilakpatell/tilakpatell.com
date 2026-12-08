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
// CHART: { home: [{ id, label, swatch, x, y }],
//          regions: [{ id, name, about, x, y, r, bearing, side, extent, worlds: [{ id, label, world, swatch, x, y, r, bearing }] }],
//          rings: [{ r, label }], spokes: [bearing…], stars: [{ x, y, s, a }] }
//   x, y: -1…1 across the chart, y down the screen (the map's +z); r: 0…1
//   out from the middle; bearing: degrees clockwise from the top; side: which
//   way a region's name reads, away from the middle (towards it, near the
//   rim: RIM); extent: how far its
//   farthest world is drawn from its middle
// reachAt(k) → 0…1, how far out is charted at progress k (0…1)
// chartedAt(k) → { worlds, regions, total: { worlds, regions } }

import { POSITIONS } from './layout';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { UNIVERSES, byId } from './universes';

export const SPAN = 430000; // map units across the chart's radius
export const SPREAD = 4; // a world's offset from its neighbourhood's middle, drawn this many times longer
export const HOME_R = 0.035; // the stations' ring, drawn
export const SECTOR = 120000; // map units to a sector (neighbourhoods.js)
export const RIM = 0.85; // a region past this names itself inward: the rim's side of it is the bearings'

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
    return { id: n.id, name: n.name, about: n.about, x, y, r, bearing: bearingOf(x, y), side: (x < 0) === (r <= RIM) ? 'left' : 'right', extent, worlds };
  });
  const rings = [1, 2, 3].map((n) => ({ r: round((n * SECTOR) / SPAN), label: `${n} sector${n > 1 ? 's' : ''}` }));
  const spokes = Array.from({ length: 12 }, (_, i) => i * 30); // (numbered at the four quarters: the rest are the names')
  const pick = seeded(0x5eed);
  const stars = Array.from({ length: 150 }, () => ({ x: round(pick() * 2.4 - 1.2), y: round(pick() * 2.4 - 1.2), s: round(0.4 + pick() * 1.1), a: round(0.15 + pick() * 0.6) }));
  return { home, regions, rings, spokes, stars };
}

export const CHART = build();

const clamp01 = (k) => (Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0);
export const reachAt = (k) => round(0.06 + 0.94 * clamp01(k) ** 0.4);

const WORLDS = CHART.regions.flatMap((r) => r.worlds);
export function chartedAt(k) {
  const reach = reachAt(k);
  return {
    worlds: WORLDS.filter((w) => w.r <= reach).length,
    regions: CHART.regions.filter((r) => r.worlds.some((w) => w.r <= reach)).length,
    total: { worlds: WORLDS.length, regions: CHART.regions.length },
  };
}
