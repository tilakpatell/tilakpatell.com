// Fetches the CC0 models that stand on the secret world's terraces in place of
// shapes built in code (src/components/dickansh/cafe.js, stall.js), and saves
// them ready for the web under public/models/dickansh/terrace/: Poly Haven's
// 1K glTF, stood with the middle of its base at the origin, welded,
// simplified to a budget, its maps WebP, meshopt-compressed; index.json gives
// each one's triangles, bytes and size. All Poly Haven's and CC0
// (https://polyhaven.com/license); public/cc0/README.md credits them anyway.
//
//   node scripts/dickansh-terrace-models.mjs [name …] [--again]
//
// What exists is kept unless --again. Behind a proxy, set NODE_USE_ENV_PROXY=1
// so Node's fetch uses it. The downloads are kept under lab/terrace-src/
// (git-ignored); the output is committed, so the site never asks Poly Haven
// for anything. (The net centre's chair is the Tiffin House's monobloc,
// public/models/dickansh/tiffin/chair.glb, from scripts/tiffin-assets.mjs.)

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'dickansh', 'terrace');
const LAB = join(ROOT, 'lab', 'terrace-src');
const UA = { 'User-Agent': 'cc0-asset-fetch' };
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// name in the world → [Poly Haven id, triangle budget, colour map px, other maps px]
export const MODELS = {
  // the net centre's two stools at the side cabins, their paint the cabin's own
  stool: ['painted_wooden_stool', 2500, 512, 256],
  // the towel stall's stool by the sewing machine, and the clerk's at the counter
  roundstool: ['wooden_stool_01', 3000, 512, 256],
};

async function get(url, as = 'json') {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers: UA, redirect: 'follow' });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return as === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  return null;
}

async function cached(path, url) {
  if (existsSync(path)) return;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, await get(url, 'buffer'));
}

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

async function model(io, name, [id, budget, tex, data], index) {
  const out = join(OUT, `${name}.glb`);
  if (existsSync(out) && !AGAIN && index[name]) return;
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  const gltf = files.gltf['1k'].gltf;
  const dir = join(LAB, id);
  for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
  const doc = await io.read(join(dir, basename(gltf.url)));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  // (the middle of its base at the origin)
  {
    const { min, max } = getBounds(scene);
    const shift = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    for (const node of scene.listChildren()) node.setTranslation(node.getTranslation().map((v, i) => v - shift[i]));
  }
  const before = triangles(doc);
  await doc.transform(dedup(), prune(), weld());
  // the error bound loosens a step at a time until the budget is met, never past 2%
  for (const error of [0.001, 0.002, 0.005, 0.01, 0.02]) {
    const now = triangles(doc);
    if (now <= budget * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / now, error }));
  }
  const { min, max } = getBounds(scene);
  const webp = (side, quality, slots) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality, slots });
  await doc.transform(webp(tex, 82, /baseColor|emissive/), webp(data, 75, /^(?!baseColor|emissive)/), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const glb = await io.writeBinary(doc);
  await mkdir(OUT, { recursive: true });
  await writeFile(out, glb);
  const tris = Math.round(triangles(doc));
  const size = max.map((v, i) => round(v - min[i]));
  index[name] = { src: id, bytes: glb.byteLength, tris, size };
  console.log(`${name.padEnd(11)} ${id.padEnd(22)} ${String(Math.round(before)).padStart(6)} → ${String(tris).padStart(5)} tris  ${(glb.byteLength / 1024).toFixed(0).padStart(5)} KB  ${size.join(' × ')} m`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
for (const [name, spec] of Object.entries(MODELS)) if (!ONLY.length || ONLY.includes(name)) await model(io, name, spec, index);
await mkdir(OUT, { recursive: true });
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
