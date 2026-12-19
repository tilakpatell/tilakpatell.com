// What each capital ship's model costs to draw, measured from its files ahead of time, for the budget
// of a fleet in view (src/lib/capital/deploy.js's FLEET_BUDGET; the capital engagement's design, §5c):
// for every kind of src/data/hulls.js long enough to stand in a fleet, the file each level draws near
// (src/components/galaxy/models.js's modelsAt(level)) and its far cut (farCut), each
// file's triangles and draws read from its own glTF (every primitive's indices, or its positions, times
// the times its mesh is used and any GPU instancing). Writes src/data/fleetTris.json; a kind with no
// model (or built in code: hulls.js's `code`) is written as null and its fleets cannot stand; a level's
// file not in this checkout (a cut kept on the bucket) is written { url, absent: true }, unmeasured.
//
//   node scripts/fleet-tris.mjs [--check]   --check: fails when the file written would differ

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'src/data/fleetTris.json');
const LEAST = 100; // metres: shorter hulls never stand in a fleet

async function glbCost(path) {
  const buf = await readFile(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path} is not a GLB`);
  const len = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  const uses = new Map(); // mesh → the times it is drawn
  for (const n of gltf.nodes ?? []) {
    if (n.mesh == null) continue;
    const inst = n.extensions?.EXT_mesh_gpu_instancing?.attributes?.TRANSLATION;
    const times = inst != null ? gltf.accessors[inst].count : 1;
    uses.set(n.mesh, (uses.get(n.mesh) ?? 0) + times);
  }
  let triangles = 0;
  let draws = 0;
  for (const [m, times] of uses) {
    for (const p of gltf.meshes[m].primitives ?? []) {
      if ((p.mode ?? 4) !== 4) continue;
      const count = p.indices != null ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count;
      triangles += (count / 3) * times;
      draws += 1; // (an instanced mesh is one draw however many it puts down)
    }
  }
  return { triangles: Math.round(triangles), draws };
}

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
let failed = false;
try {
  const { HULLS } = await server.ssrLoadModule('/src/data/hulls.js');
  const { modelsAt, farCut } = await server.ssrLoadModule('/src/components/galaxy/models.js');
  const LEVELS = ['ultra', 'high', 'mid', 'low'];
  const tables = Object.fromEntries(LEVELS.map((l) => [l, modelsAt(l)]));
  const out = {};
  for (const kind of Object.keys(HULLS).sort()) {
    if (!(HULLS[kind].metres >= LEAST)) continue;
    const file = (url) => join(ROOT, 'public', url);
    const cost = async (url) => (!url ? null : existsSync(file(url)) ? { url, ...(await glbCost(file(url))) } : { url, absent: true });
    if (HULLS[kind].code || !tables.low[kind]?.url) {
      out[kind] = null;
      continue;
    }
    out[kind] = {};
    for (const l of LEVELS) out[kind][l] = await cost(tables[l][kind]?.url);
    out[kind].far = await cost(farCut(kind)?.url);
  }
  const text = `${JSON.stringify(out, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const was = existsSync(OUT) ? await readFile(OUT, 'utf8') : '';
    if (was !== text) {
      failed = true;
      console.error('fleetTris.json differs from what the files measure: run node scripts/fleet-tris.mjs');
    } else console.log('ok');
  } else {
    await writeFile(OUT, text);
    const show = (c) => (!c ? '—' : c.absent ? 'absent' : `${c.triangles}/${c.draws}`);
    for (const [k, v] of Object.entries(out)) console.log(k.padEnd(14), v ? ['ultra', 'high', 'mid', 'low', 'far'].map((l) => `${l} ${show(v[l])}`).join('  ') : 'no model');
  }
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
