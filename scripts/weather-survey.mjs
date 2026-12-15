// The weather model's survey: how often each condition is reported on
// Astra's worlds, how far one sees, and what a sample costs.
//   node scripts/weather-survey.mjs u1:mw:0:2 u1:mw:0:0 ...
// 400 places a world (a Fibonacci sphere), a sample every 7 hours of clock.
// The spec: docs/research/2026-12-15-weather-model.md.
import { Vector3 } from 'three';
import { lookup } from '../src/astra/expedition.js';
import { climateAt } from '../src/astra/climate.js';
import { forecastAt, regimeOf } from '../src/lib/space/forecast.js';

const ids = process.argv.slice(2);
if (!ids.length) ids.push('u1:mw:0:2', 'u1:mw:0:0', 'u1:mw:0:1', 'u1:mw:12:4', 'u1:mw:3:3');
for (const id of ids) {
  const o = lookup(id);
  if (!o) continue;
  const counts = {};
  const vis = [];
  let ms = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const a = i * 2.399963, y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y);
    const d = [r * Math.cos(a), y, r * Math.sin(a)];
    const t = 9633 * 86400 + i * 3600 * 7;
    const c = climateAt({ obj: o, eye: new Vector3(...d), dayNumber: t / 86400 });
    const t0 = performance.now();
    const f = forecastAt(o, d, t, c);
    ms += performance.now() - t0;
    for (const w of f.conditions.length ? f.conditions : ['clear']) counts[w] = (counts[w] || 0) + 1;
    vis.push(f.visibility);
  }
  vis.sort((p, q) => p - q);
  const share = Object.entries(counts).sort((p, q) => q[1] - p[1]).map(([w, n]) => `${w} ${((100 * n) / N).toFixed(1)}%`);
  console.log(`${id} kind ${o.k} ${regimeOf(o)}: ${(ms / N).toFixed(3)} ms a sample; visibility p10 ${Math.round(vis[N / 10])} m, median ${Math.round(vis[N / 2])} m`);
  console.log(`  ${share.join(', ')}`);
}
