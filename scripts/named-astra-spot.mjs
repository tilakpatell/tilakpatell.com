// Candidate landing spots on a named world's base (src/lib/land/flight/namedAstra.js's `spot`): Astra's own height
// read on a grid of latitudes and longitudes, so a row's spot is chosen by hand from measured ground and written
// down. For each grid point: its height over the datum, the steepest fall across a place of `--place` metres, the
// relief within `--view` kilometres (what there is to look at), how much of that ring is sea, and the land on the
// horizon at three times the view (`farLand`, its share; `farHigh`, its highest point). Prints the
// gentlest dry spots with the most to see; `--sea` asks instead for open water with no land in view (a world
// whose places are afloat), the most land on the horizon first; `--at lat,lon` reads one spot alone.
//
//   node scripts/named-astra-spot.mjs --base u1:mw:27563:2 [--r 3600] [--step 6] [--lat -60,60] [--place 300]
//     [--view 8] [--slope 0.05] [--coast] [--sea] [--most 12] [--at 10,-170]
//   --r: the named world's own radius in km (the row's astra.r), the base's own unless given
//   --coast: only spots with sea in view (between a tenth and two thirds of the ring)
//   --places "x,z,r;x,z,r" with --at: each place's height and its steepest fall across its own r, metres from the spot

// (Astra's switches first, as every site file that reaches Astra: the ground measured is the ground the site draws)
import '../src/lib/space/astraSwitches.js';
import { lookup } from '../src/astra/expedition.js';
import { heightOn, hostedOf } from '../src/lib/land/flight/hosted.js';
import { chartOf } from '../src/lib/land/flight/sphere.js';
import { profileOf } from '../src/lib/land/flight/astraSpec.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? true);
};
const pair = (name, fallback) => (arg(name) ? String(arg(name)).split(',').map(Number) : fallback);
const base = lookup(String(arg('base')));
if (!base || base.k === 7) throw new Error(`no world at ${arg('base')}`);
const r = Number(arg('r', base.r));
const step = Number(arg('step', 6));
const [lat0, lat1] = pair('lat', [-60, 60]);
const place = Number(arg('place', 300));
const view = Number(arg('view', 8)) * 1000;
const gentle = Number(arg('slope', 0.05));
const most = Number(arg('most', 12));
const sea = process.argv.includes('--sea');
const coast = process.argv.includes('--coast');

const hosted = hostedOf(profileOf(Object.assign(Object.create(base), { r })));
if (!hosted) throw new Error(`${base.id} has no ground (a giant)`);
const DEG = Math.PI / 180;
const dirOf = (lat, lon) => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG)];

export function read(lat, lon) {
  const chart = chartOf(dirOf(lat, lon), r * 1000);
  const h = (x, z) => heightOn(hosted, chart.toDir(x, z));
  const here = h(0, 0);
  const slope = Math.max(...[[place, 0], [-place, 0], [0, place], [0, -place]].map(([x, z]) => Math.abs(h(x, z) - here))) / place;
  let lo = here, hi = here, wet = 0;
  const ring = [];
  for (const d of [view / 3, (view * 2) / 3, view]) for (let a = 0; a < 12; a++) ring.push(h(Math.cos((a * Math.PI) / 6) * d, Math.sin((a * Math.PI) / 6) * d));
  for (const y of ring) {
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
    if (y <= 0) wet++;
  }
  // (and past the view, at three times it: how much land stands on the horizon, and how high: a spot over open
  // water with islands to look at)
  const far = Array.from({ length: 16 }, (_, a) => h(Math.cos((a * Math.PI) / 8) * view * 3, Math.sin((a * Math.PI) / 8) * view * 3));
  return { lat, lon, h: Math.round(here), slope: +slope.toFixed(3), relief: Math.round(hi - Math.max(lo, 0)), sea: +(wet / ring.length).toFixed(2), farLand: +(far.filter((y) => y > 0).length / far.length).toFixed(2), farHigh: Math.round(Math.max(...far)) };
}

const one = pair('at');
if (one) {
  console.log(JSON.stringify(read(one[0], one[1])));
  const chart = chartOf(dirOf(one[0], one[1]), r * 1000);
  const h = (x, z) => heightOn(hosted, chart.toDir(x, z));
  for (const [x, z, pr] of String(arg('places', '')).split(';').filter(Boolean).map((p) => p.split(',').map(Number))) {
    const here = h(x, z);
    const fall = Math.max(...[[pr, 0], [-pr, 0], [0, pr], [0, -pr]].map(([dx, dz]) => Math.abs(h(x + dx, z + dz) - here))) / pr;
    console.log(JSON.stringify({ at: [x, z], r: pr, h: Math.round(here), slope: +fall.toFixed(3) }));
  }
} else {
  const out = [];
  for (let lat = lat0; lat <= lat1; lat += step) for (let lon = -180; lon < 180; lon += step) out.push(read(lat, lon));
  const kept = sea
    ? out.filter((s) => s.h <= 0 && s.sea === 1)
    : out.filter((s) => s.h >= 30 && s.h <= 1200 && s.slope <= gentle && (!coast || (s.sea >= 0.1 && s.sea <= 0.67)));
  kept.sort((a, b) => (sea ? b.farHigh * b.farLand - a.farHigh * a.farLand : b.relief - a.relief));
  const dry = out.filter((s) => s.h > 0).length;
  console.log(`${base.id} at ${r} km: ${out.length} points, ${Math.round((dry / out.length) * 100)}% dry, ${kept.length} kept`);
  for (const s of kept.slice(0, most)) console.log(JSON.stringify(s));
}
