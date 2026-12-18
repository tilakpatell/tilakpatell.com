// Fetches the real-world parts the site's own cockpits are fitted with (src/components/cockpit/vehicles/), in place of
// hand-built stand-ins (the owner, 16 December: "no polygons and low models and handmade … proper meshy and sketchfab
// highest quality textures and models"), and saves them ready for the web under public/models/cockpit/parts/, three
// cuts each as the home stations' pieces have: <name>hq.glb (high and ultra: the whole budget, 2,048 colour maps),
// <name>.glb (mid: 1,024) and <name>lo.glb (low: three-fifths the triangles, 512). Every part is a real aircraft's or
// spacecraft's, not any film's: the cockpits are the site's own design.
//
// Sketchfab's are CC0 or CC Attribution only (any other licence is refused), downloaded with the site owner's token
// (SKETCHFAB_API_TOKEN, from the environment; behind this environment's proxy any value, which the proxy replaces).
// Each one's maker, licence and page go into public/games/credits.json as `cockpit/<name>`, and index.json beside the
// models gives each cut's triangles, bytes and size in metres.
//
//   node scripts/cockpit-parts.mjs [name …] [--again]
//
// What exists is kept unless --again. Behind a proxy, set NODE_USE_ENV_PROXY=1. The downloads are kept under
// lab/cockpit-parts-src/ (git-ignored); the output is committed, so the site never asks Sketchfab for anything.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO, getBounds } from '@gltf-transform/core';
import { flatten, prune } from '@gltf-transform/functions';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { createPack } from './lib/model-pack.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'cockpit', 'parts');
const LAB = join(ROOT, 'lab', 'cockpit-parts-src');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const LIGHT = 0.6; // the light cut's share of the triangles

// name → [Sketchfab uid, triangles, what it is in a cockpit, { below }]: `below`, the share of the scan's height from
// its foot that is cut away before the rest (a museum's stand under a scanned part)
export const PARTS = {
  switches: ['b01232380685412a8485c5dd3be4265a', 40000, 'the side consoles’ switch panels (the Apollo command module’s)'],
};

const { sketchfab, cut } = createPack({ lab: LAB, by: 'scripts/cockpit-parts.mjs' });

// the scan with every triangle under `below` of its height dropped, kept beside the download (the stand it stood on)
async function clipped(io, file, below) {
  const out = file.replace(/\.glb$/, `-above${below}.glb`);
  if (existsSync(out) && !AGAIN) return out;
  const doc = await io.read(file);
  await doc.transform(flatten());
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  const floor = min[1] + (max[1] - min[1]) * below;
  const p = [0, 0, 0];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      const at = (i) => (idx ? idx.getScalar(i) : i);
      const kept = [];
      for (let t = 0; t < n; t += 3) {
        let up = true;
        for (let k = 0; k < 3 && up; k++) {
          pos.getElement(at(t + k), p);
          const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
          if (y < floor) up = false;
        }
        if (up) kept.push(at(t), at(t + 1), at(t + 2));
      }
      const list = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(kept));
      prim.setIndices(list);
    }
  }
  await doc.transform(prune());
  await writeFile(out, await io.writeBinary(doc));
  return out;
}

async function part(io, name, [uid, budget, as, trim = {}], index, credits) {
  if (existsSync(join(OUT, `${name}.glb`)) && !AGAIN && index[name]) return;
  const got = await sketchfab(name, uid);
  const { source, id, ...credit } = got.credit;
  const file = trim.below ? await clipped(io, got.file, trim.below) : got.file;
  // (its cuts listed, as the home stations' pieces' are: a credit's own name finds only <name>.glb)
  const files = ['hq', '', 'lo'].map((suffix) => `public/models/cockpit/parts/${name}${suffix}.glb`);
  credits[`cockpit/${name}`] = { source, id, files, ...credit, as };
  const row = { src: `sketchfab:${uid}` };
  for (const [suffix, share, tex, data] of [['hq', 1, 2048, 1024], ['', 1, 1024, 512], ['lo', LIGHT, 512, 256]]) {
    const made = await cut(io, file, Math.round(budget * share), tex, data);
    await writeFile(join(OUT, `${name}${suffix}.glb`), made.glb);
    row[suffix || 'mid'] = { bytes: made.glb.byteLength, tris: made.tris };
    row.size = made.size;
    row.from = made.before;
  }
  index[name] = row;
  console.log(`${name.padEnd(10)} ${String(row.from).padStart(7)} → ${String(row.hq.tris).padStart(6)} tris  ${['hq', 'mid', 'lo'].map((k) => `${(row[k].bytes / 1024).toFixed(0)} KB`).join(' / ')}  ${row.size.join(' × ')} m`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await mkdir(OUT, { recursive: true });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
for (const [name, spec] of Object.entries(PARTS))
  if (!ONLY.length || ONLY.includes(name))
    await part(io, name, spec, index, credits).catch((e) => {
      console.error(`${name}: ${e.message}`);
      process.exitCode = 1;
    });
await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(PARTS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
