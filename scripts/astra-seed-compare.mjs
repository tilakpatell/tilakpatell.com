// Does a generated row on the site give the world Astra gives for the same
// seed? Both CPU height fields are read at the same 4,000 directions: the
// site's (lib/land/flight/sphereField.js, the one field the flight, its
// collision and the orbit bake share) and Astra's own terrainHeight
// (src/terrain.js in tilakpatell/astra-universe), handed the seed, kind,
// radius and temperature lib/space/astra.js's astraOf makes for the row.
//
//   node scripts/astra-seed-compare.mjs [--astra ../astra-universe]
//
// --astra is a checkout of Astra whose node_modules holds three (its own
// install, or a link to this repository's). One line a row type: the two
// radii, the two ranges of height, the share under water, and the
// correlation of the heights with the same axes and at the best of all 48
// signed orders of axes (so a frame that differs only by a turn of axes
// would show as 1). A correlation near 0 is two unrelated worlds.
import { resolve } from 'node:path';
import { planetSpecOf } from '../src/lib/land/flight/planetSpec.js';
import { sphereField } from '../src/lib/land/flight/sphereField.js';
import { astraOf } from '../src/lib/space/astra.js';

const at = process.argv.indexOf('--astra');
const ASTRA = resolve(at > 0 ? process.argv[at + 1] : '../astra-universe');
const { terrainHeight } = await import(`${ASTRA}/src/terrain.js`);
const ROWS = [
  { id: 'e:1,0:3:2', type: 'forest', seed: '15974994588605929306', radius: 52, moons: 1, rings: false },
  { id: 'e:1,0:3:3', type: 'ocean', seed: '9966647', radius: 58, moons: 0, rings: false },
  { id: 'e:1,0:2:4', type: 'lava', seed: '9427992116838759963', radius: 35, moons: 0, rings: false },
  { id: 'e:1,0:2:1', type: 'desert', seed: '942799211683875', radius: 39, moons: 0, rings: false },
  { id: 'e:1,0:2:2', type: 'rock', seed: '9427998713908529229', radius: 45, moons: 1, rings: false },
  { id: 'e:1,0:2:5', type: 'ice', seed: '94279987139085', radius: 44, moons: 0, rings: false },
];
let st = 12345;
const rnd = () => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296);
const dirs = [];
for (let i = 0; i < 4000; i++) {
  const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), r = Math.sqrt(1 - z * z);
  dirs.push([r * Math.cos(a), z, r * Math.sin(a)]);
}
const corr = (a, b) => {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return sab / Math.sqrt(saa * sbb || 1);
};
// every signed axis permutation, in case the two frames differ only by a turn of axes
const perms = [];
for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) for (let s = 0; s < 8; s++) perms.push([p, [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1]]);
for (const row of ROWS) {
  const a = astraOf(row);
  const spec = planetSpecOf(row.id, { expanse: [row] });
  if (!spec) { console.log(row.type, 'no spec'); continue; }
  const f = sphereField(spec);
  const R = spec.round?.radius ?? spec.round ?? 0;
  const site = dirs.map((d) => f.heightAt(d));
  let best = { c: -2 };
  for (const [p, sg] of perms) {
    const ast = dirs.map((d) => terrainHeight({ x: sg[0] * d[p[0]], y: sg[1] * d[p[1]], z: sg[2] * d[p[2]] }, a.k, a.seed, a.radiusKm, false, a.eq || a.temp || 0));
    const c = corr(site, ast);
    if (c > best.c) best = { c, p, sg, ast };
  }
  const id = dirs.map((d) => terrainHeight({ x: d[0], y: d[1], z: d[2] }, a.k, a.seed, a.radiusKm, false, a.eq || a.temp || 0));
  const rng = (v) => [Math.min(...v), Math.max(...v)];
  const sea = (v, lvl) => v.filter((x) => x <= lvl).length / v.length;
  console.log(JSON.stringify({ type: row.type, k: a.k, astraSeed: a.seed, radiusKm: Math.round(a.radiusKm), flightRadiusM: Math.round(R), water: spec.water?.kind ?? null,
    siteHeightM: rng(site).map((x) => Math.round(x)), astraHeightKm: rng(id).map((x) => +(x * a.radiusKm).toFixed(2)),
    corrSameFrame: +corr(site, id).toFixed(3), corrBestOf48Frames: +best.c.toFixed(3),
    siteBelowWater: +(spec.water != null ? sea(site, typeof spec.water === 'number' ? spec.water : spec.water.level ?? 0) : 0).toFixed(3), astraAtOrBelowZero: +sea(id, 0).toFixed(3) }));
}
