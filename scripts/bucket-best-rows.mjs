// What each quality level draws of the 2017 game's models in the Universe,
// read from the site's own tables (galaxy/models.js's modelsAt and MAX, the
// surface catalog's modelUrlFor, the galaxy crew's cuts), for
// scripts/bucket-best.mjs to measure against the bucket. The tables import
// as the site does (extensionless paths, import.meta.env), so they are
// loaded through Vite's own module loader.
//
//   node scripts/bucket-best-rows.mjs [--out docs/superpowers/evidence/bucket-best/rows.json]
//
// A row: { group, kind, from?, ultra, high, mid, low, max? } (`max`: the cut
// Ultra takes in place once it lands, galaxy/models.js's loadMax)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { parseArgs } from './lib/args.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = ['ultra', 'high', 'mid', 'low'];

const flags = parseArgs(process.argv.slice(2));
const out = flags.out ?? join(ROOT, 'docs/superpowers/evidence/bucket-best/rows.json');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const g = await server.ssrLoadModule('/src/components/galaxy/models.js');
  const cat = await server.ssrLoadModule('/src/components/galaxy/surface/catalog/index.js');
  const veh = (await server.ssrLoadModule('/src/components/galaxy/surface/catalog/bf2017-vehicles.js')).MODELS;
  const ppl = (await server.ssrLoadModule('/src/components/galaxy/surface/catalog/bf2017.js')).MODELS;
  const rows = [];
  const at = Object.fromEntries(LEVELS.map((l) => [l, g.modelsAt(l)]));
  for (const kind of Object.keys(g.MODELS)) rows.push({ group: 'galaxy', kind, ...Object.fromEntries(LEVELS.map((l) => [l, at[l][kind]?.url ?? null])), ...(at.ultra[kind]?.max ? { max: at.ultra[kind].max } : {}) });
  for (const [kind, m] of Object.entries({ ...veh, ...ppl })) if (m.made === 'bf2017') rows.push({ group: 'surface', kind, from: m.from, ...Object.fromEntries(LEVELS.map((l) => [l, cat.modelUrlFor(kind, l)])) });
  // (the galaxy's people: crew/<kind>.ultra.glb on ultra, the plain cut on high, the .lod1 below)
  const published = JSON.parse(readFileSync(join(ROOT, 'src/data/galaxyAssets.json'), 'utf8'));
  for (const k of Object.keys(published).filter((p) => /crew\/[a-z0-9]+\.ultra\.glb$/.test(p))) {
    const base = `/${k.replace(/\.ultra\.glb$/, '')}`;
    rows.push({ group: 'crew', kind: base.split('/').pop(), from: published[k].from, ultra: `/${k}`, high: `${base}.glb`, mid: `${base}.lod1.glb`, low: `${base}.lod1.glb` });
  }
  writeFileSync(out, `${JSON.stringify(rows, null, 1)}\n`);
  console.log(`${rows.length} rows → ${out}`);
} finally {
  await server.close();
}
