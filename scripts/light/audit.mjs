// What each ship's own file says its surfaces are, read against physics: the
// texels of every material sampled by area (a point a 1/N of the hull's area,
// its UV read in each map), then src/lib/light/plausible.js's ranges.
//
//   node scripts/light/audit.mjs [file.glb …] → a table, and audit.json in $OUT (or .scratch/light)
//   auditOf(mesh, { samples }) → [{ name, area, share, mean, faults }]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plausible } from '../../src/lib/light/plausible.js';
import { loadGlb, sampleMap } from './glbScene.mjs';

export function auditOf(mesh, { samples = 40000 } = {}) {
  const { pos, uv, mat, materials } = mesh;
  const area = new Float64Array(mesh.tris);
  let total = 0;
  for (let t = 0; t < mesh.tris; t++) {
    const a = t * 9;
    const e1 = [pos[a + 3] - pos[a], pos[a + 4] - pos[a + 1], pos[a + 5] - pos[a + 2]];
    const e2 = [pos[a + 6] - pos[a], pos[a + 7] - pos[a + 1], pos[a + 8] - pos[a + 2]];
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    area[t] = Math.hypot(...c) / 2;
    total += area[t];
  }
  const per = materials.map((m) => ({ name: m.name, area: 0, metal: [], base: [], rough: [] }));
  const tmp = new Float32Array(4);
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // (systematic sampling down the running sum of areas: each sample a 1/N share of the hull)
  let acc = 0;
  let next = rnd() * (total / samples);
  for (let t = 0; t < mesh.tris; t++) {
    per[mat[t]].area += area[t];
    acc += area[t];
    while (next < acc) {
      next += total / samples;
      let u = rnd();
      let v = rnd();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const b = t * 6;
      const tu = uv[b] + u * (uv[b + 2] - uv[b]) + v * (uv[b + 4] - uv[b]);
      const tv = uv[b + 1] + u * (uv[b + 3] - uv[b + 1]) + v * (uv[b + 5] - uv[b + 1]);
      const m = materials[mat[t]];
      const k = t * 9;
      const col = mesh.col ? [0, 1, 2].map((c) => (1 - u - v) * mesh.col[k + c] + u * mesh.col[k + 3 + c] + v * mesh.col[k + 6 + c]) : [1, 1, 1];
      let base = m.base.map((x, c) => x * col[c]);
      if (m.baseMap) {
        sampleMap(m.baseMap, tu, tv, tmp);
        base = [base[0] * tmp[0], base[1] * tmp[1], base[2] * tmp[2]];
      }
      let metal = m.metal;
      let rough = m.rough;
      if (m.mrMap) {
        sampleMap(m.mrMap, tu, tv, tmp);
        rough *= tmp[1];
        metal *= tmp[2];
      }
      const p = per[mat[t]];
      p.metal.push(metal);
      p.rough.push(rough);
      p.base.push(base);
    }
  }
  return per
    .filter((p) => p.metal.length)
    .map((p) => ({ name: p.name, area: p.area / total, ...plausible(p) }))
    .sort((a, b) => b.area - a.area);
}

const SHIPS = ['public/models/galaxy/hero/xwing.glb', 'public/models/imperial/tie-fighter.glb', 'public/models/universe/arrivals/falcon.glb', 'public/models/imperial/star-destroyer.glb'];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2).length ? process.argv.slice(2) : SHIPS;
  const out = {};
  for (const f of files) {
    const rows = auditOf(await loadGlb(f, { maxTex: 1024 }));
    out[f] = rows;
    console.log(`\n${f}`);
    for (const r of rows.filter((x) => x.area > 0.01)) {
      const b = r.mean.base.map((x) => x.toFixed(2)).join(',');
      console.log(`  ${r.name.padEnd(22)} ${(r.area * 100).toFixed(0).padStart(3)}%  metal ${r.mean.metal.toFixed(2)} (grey ${(r.share.grey * 100).toFixed(0)}%)  rough ${r.mean.rough.toFixed(2)}  base ${b}  ${r.faults.map((x) => x.kind).join(' ')}`);
    }
  }
  const dir = process.env.OUT ?? '.scratch/light';
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'audit.json'), JSON.stringify(out, null, 1));
}
