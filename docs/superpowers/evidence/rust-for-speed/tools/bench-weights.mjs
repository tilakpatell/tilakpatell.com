// lib/land/flight/biomes.js's weightsAt as it is, against the same sum with
// no arrays made but the one it returns (Math.hypot kept: the same bits), and
// with Math.sqrt for Math.hypot as well: 200,000 climate points over the
// first roster planet's biomes. A JavaScript fix, measured for the note
// beside the Rust ports.
//
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-weights.mjs
import { median, siteModules } from './vite.mjs';

const [biomesMod, planetSpec] = await siteModules(['/src/lib/land/flight/biomes.js', '/src/lib/land/flight/planetSpec.js']);
const { weightsAt } = biomesMod;
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const sum = (dist) => (biomes, t, m) => {
  const n = biomes.length;
  const w = new Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const b = biomes[i];
    const v = 1 - smoothstep(b.reach * 0.6, b.reach, dist(t - b.at[0], m - b.at[1]));
    w[i] = v;
    total += v;
  }
  if (total < 1) {
    w[0] += 1 - total;
    total = 1;
  }
  for (let i = 0; i < n; i++) w[i] /= total;
  return w;
};
const ways = { 'as it is': weightsAt, 'no arrays': sum(Math.hypot), 'no arrays, sqrt': sum((x, y) => Math.sqrt(x * x + y * y)) };
const biomes = planetSpec.planetSpecOf(planetSpec.planetsOf()[0].id).biomes;
const pts = Array.from({ length: 200000 }, (_, i) => [Math.sin(i * 1.3) * 0.5 + 0.5, Math.cos(i * 0.7) * 0.5 + 0.5]);
const off = Object.fromEntries(Object.keys(ways).map((k) => [k, 0]));
for (const [t, m] of pts.slice(0, 20000)) {
  const want = weightsAt(biomes, t, m);
  for (const [k, f] of Object.entries(ways)) f(biomes, t, m).forEach((v, i) => (off[k] = Math.max(off[k], Math.abs(v - want[i]))));
}
const run = (f) => {
  const t0 = performance.now();
  for (const [t, m] of pts) f(biomes, t, m);
  return performance.now() - t0;
};
for (const f of Object.values(ways)) for (let i = 0; i < 3; i++) run(f);
const times = Object.fromEntries(Object.keys(ways).map((k) => [k, []]));
for (let r = 0; r < 9; r++) for (const [k, f] of Object.entries(ways)) times[k].push(run(f));
const base = median(times['as it is']);
console.log(`${biomes.length} biomes, ${pts.length} points`);
for (const [k, t] of Object.entries(times)) console.log(`  ${k.padEnd(16)} ${((1e6 * median(t)) / pts.length).toFixed(0).padStart(4)} ns a call  ${(base / median(t)).toFixed(2)}×  off by up to ${off[k].toExponential(1)}`);
