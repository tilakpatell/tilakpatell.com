// Candidate Astra worlds for a named world's `base` (src/lib/land/flight/namedAstra.js): numbered systems of the
// Milky Way searched for planets of a kind near a radius and a temperature, so a row's base is chosen by hand
// from real candidates and written down, never left to a seed's luck. Prints one line a candidate, nearest in
// radius first; the choice between them is made by eye, on the world's picture.
//
//   node scripts/named-astra-find.mjs --k 2 --r 5232 [--within 500] [--temp 295,335] [--pressure 0.3,2.5]
//     [--moons 3] [--rings] [--star K] [--systems 40000] [--most 30] [--moon [--of 3,4]]
//   --moon: search the moons of planets instead (a forest moon of a giant), `--of` their planet's kind
//   k: Astra's kind (0 rock, 1 wet, 2 dry, 6 ice; 3 and 4 giants)

import { lookup } from '../src/astra/expedition.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? true);
};
const pair = (name) => (arg(name) ? String(arg(name)).split(',').map(Number) : null);
const k = Number(arg('k', 2));
const r = Number(arg('r', 6371));
const within = Number(arg('within', 500));
const temp = pair('temp');
const pressure = pair('pressure');
const moons = arg('moons') === undefined ? null : Number(arg('moons'));
const rings = process.argv.includes('--rings');
const star = arg('star', null);
const systems = Number(arg('systems', 40000));
const most = Number(arg('most', 30));
const moon = process.argv.includes('--moon');
const of = pair('of');

const out = [];
for (let n = 1; n <= systems; n++) {
  const s = lookup(`u1:mw:${n}`);
  if (star && !String(s?.spec ?? '').startsWith(star)) continue;
  const bodies = moon ? (s?.planets ?? []).flatMap((q) => (of && !of.includes(q.k) ? [] : q.moons)) : (s?.planets ?? []);
  for (const p of bodies) {
    if (p.k !== k || Math.abs(p.r - r) > within) continue;
    if (temp && !(p.temp >= temp[0] && p.temp <= temp[1])) continue;
    if (pressure && !(p.pressure >= pressure[0] && p.pressure <= pressure[1])) continue;
    if (moons !== null && (p.moons?.length ?? 0) !== moons) continue;
    if (rings && !p.rings) continue;
    out.push({ id: p.id, kind: p.kind, r: Math.round(p.r), temp: Math.round(p.temp), bar: +p.pressure.toFixed(2), g: +p.g.toFixed(1), day: +p.spin.toFixed(2), tilt: Math.round(p.tilt), moons: p.moons?.length ?? 0, ...(moon ? { of: p.primary?.kind, ofR: Math.round(p.primary?.r ?? 0) } : {}), rings: Boolean(p.rings), ocean: +(p.ocean ?? 0).toFixed(2), cloud: +(p.cloud ?? 0).toFixed(2), star: s.spec, tint: p.tint.toString(16) });
  }
}
out.sort((a, b) => Math.abs(a.r - r) - Math.abs(b.r - r));
console.log(`${out.length} candidates`);
for (const o of out.slice(0, most)) console.log(JSON.stringify(o));
