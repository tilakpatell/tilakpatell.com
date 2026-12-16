// node scripts/astra-switches-measure.mjs [--list a,b,c | --all] [--n 4000]
//
// The ground a set of Astra's switches makes, read on the CPU twin
// (src/astra/terrain.js's terrainHeight, through src/lib/space/world.js's
// heightOf, the call the flight and the walker make), for one world of each
// kind with ground: airless rock, wet (temperate), dry, ice and lava.
//
// For each world: the height range (m over the datum), the share of land above
// 1 km and above 3 km, and the slope shares over a 120 m baseline (under 5°,
// 5 to 15°, 15 to 30°, over 30°), on a Fibonacci set of directions over the
// whole sphere. Land is ground above the sea's level (the datum) on a wet
// world, and all the ground elsewhere.
//
// Astra reads its switches once, as its first module is evaluated, so one
// process measures one list: run it twice to compare (no flag = the visitors'
// list, src/lib/space/astraSwitches.js's ELEVATE).

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};
const all = process.argv.includes('--all');
const given = arg('--list');
const N = Number(arg('--n') || 4000);
const STEP = 120; // metres between the two points a slope is read over

if (all) globalThis.__ASTRA_ELEVATE__ = ['all'];
else if (given != null) globalThis.__ASTRA_ELEVATE__ = given.split(',');

const { ELEVATE } = await import('../src/lib/space/astraSwitches.js');
const { elevations } = await import('../src/astra/elevate.js');
const { worldOf, heightOf } = await import('../src/lib/space/world.js');

export const WORLDS = [
  ['rock', 'u1:mw:8:0'],
  ['wet', 'u1:mw:0:2'],
  ['dry', 'u1:mw:0:1'],
  ['ice', 'u1:mw:0:6'],
  ['lava', 'u1:mw:0:0'],
];

function fibonacci(i, n) {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), y, r * Math.sin(a)];
}
function tangent([x, y, z]) {
  const up = Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let t = [up[1] * z - up[2] * y, up[2] * x - up[0] * z, up[0] * y - up[1] * x];
  const l = Math.hypot(...t);
  t = t.map((v) => v / l);
  const b = [y * t[2] - z * t[1], z * t[0] - x * t[2], x * t[1] - y * t[0]];
  return [t, b];
}
const along = (d, t, s) => {
  const p = [d[0] + t[0] * s, d[1] + t[1] * s, d[2] + t[2] * s];
  const l = Math.hypot(...p);
  return p.map((v) => v / l);
};

export function measure(o, n = N) {
  const m = o.r * 1000;
  const s = STEP / m;
  let low = Infinity, high = -Infinity, land = 0, over1 = 0, over3 = 0;
  const slopes = [0, 0, 0, 0];
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const d = fibonacci(i, n);
    const h = heightOf(o, d);
    low = Math.min(low, h);
    high = Math.max(high, h);
    const isLand = o.k !== 1 || h > 0.5;
    if (!isLand) continue;
    land++;
    if (h > 1000) over1++;
    if (h > 3000) over3++;
    const [t, b] = tangent(d);
    const gx = (heightOf(o, along(d, t, s)) - heightOf(o, along(d, t, -s))) / (2 * STEP);
    const gy = (heightOf(o, along(d, b, s)) - heightOf(o, along(d, b, -s))) / (2 * STEP);
    const deg = (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI;
    slopes[deg < 5 ? 0 : deg < 15 ? 1 : deg < 30 ? 2 : 3]++;
  }
  const pct = (v, of) => (of ? Math.round((1000 * v) / of) / 10 : 0);
  return {
    low: Math.round(low),
    high: Math.round(high),
    land: pct(land, n),
    over1km: pct(over1, land),
    over3km: pct(over3, land),
    slope: { under5: pct(slopes[0], land), to15: pct(slopes[1], land), to30: pct(slopes[2], land), over30: pct(slopes[3], land) },
    ms: Math.round(performance.now() - t0),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = { switches: elevations(), visitors: ELEVATE, n: N, worlds: {} };
  for (const [kind, id] of WORLDS) {
    const o = worldOf(id);
    out.worlds[kind] = { id, k: o.k, r: o.r, climate: o.eq || o.temp || 0, ...measure(o) };
    console.error(kind, JSON.stringify(out.worlds[kind]));
  }
  console.log(JSON.stringify(out, null, 1));
}
