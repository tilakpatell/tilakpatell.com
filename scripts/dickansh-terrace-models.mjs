// Fetches the CC0 models that stand on the secret world's terraces in place of
// shapes built in code (src/components/dickansh/cafe.js, stall.js), and saves
// them ready for the web under public/models/dickansh/terrace/: Poly Haven's
// 1K glTF, stood with the middle of its base at the origin, welded,
// simplified to a budget, its maps WebP, meshopt-compressed; index.json gives
// each one's triangles, bytes and size. Poly Haven's are CC0
// (https://polyhaven.com/license; public/cc0/README.md credits them anyway);
// Sketchfab's are CC0 or CC Attribution only, downloaded with the site
// owner's token (SKETCHFAB_API_TOKEN, from the environment, never printed or
// kept), and each one's maker, licence and page go into
// src/data/modelCredits.json as `dickansh-<name>`.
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
import { dedup, flatten, join as joinParts, meshopt, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'dickansh', 'terrace');
const LAB = join(ROOT, 'lab', 'terrace-src');
const UA = { 'User-Agent': 'cc0-asset-fetch' };
const CREDITS = join(ROOT, 'src', 'data', 'modelCredits.json');
const SKETCHFAB = 'https://api.sketchfab.com/v3/models';
const LICENCES = { cc0: 'CC0-1.0', by: 'CC-BY-4.0' };
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// name in the world → [Poly Haven id, or { sketchfab: uid, as, yaw }, triangle
// budget, colour map px, other maps px]
export const MODELS = {
  // the net centre's water cooler and its blue can (cafe.js NET.cooler)
  cooler: [{ sketchfab: '457cd4e59d634c4cafc67d32b8212032', as: 'the water cooler in the net centre' }, 6000, 512, 256],
  // the towel stall's treadle machine on its iron stand (stall.js STALL.machine)
  sewing: [{ sketchfab: '78c947841f4c4c27bf169b4e78ad189f', as: 'the treadle sewing machine at the towel stall' }, 8000, 512, 256],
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

// a Sketchfab model's .glb, kept under lab/ once fetched, and its credit
// (refused unless its licence is CC0 or CC Attribution)
async function sketchfab(name, { sketchfab: uid, as }) {
  const m = await get(`${SKETCHFAB}/${uid}`);
  const license = LICENCES[m.license?.slug];
  if (!license) throw new Error(`${name}: its licence (${m.license?.label}) isn't CC0 or CC Attribution`);
  const file = join(LAB, `sketchfab-${uid}.glb`);
  if (!existsSync(file)) {
    const token = process.env.SKETCHFAB_API_TOKEN;
    if (!token) throw new Error('SKETCHFAB_API_TOKEN is not set');
    const res = await fetch(`${SKETCHFAB}/${uid}/download`, { headers: { ...UA, Authorization: `Token ${token}` } });
    if (!res.ok) throw new Error(`${name}: download ${res.status}`);
    const { glb } = await res.json();
    if (!glb?.url) throw new Error(`${name}: no .glb to download`);
    await cached(file, glb.url);
  }
  const credit = { title: m.name, author: m.user.displayName || m.user.username, authorUrl: m.user.profileUrl, license, licenseUrl: m.license.url, source: m.viewerUrl, where: 'dickansh', as, file: `/models/dickansh/terrace/${name}.glb` };
  return { file, credit };
}

async function model(io, name, [id, budget, tex, data], index, credits) {
  const out = join(OUT, `${name}.glb`);
  if (existsSync(out) && !AGAIN && index[name]) return;
  let doc;
  if (typeof id === 'object') {
    const { file, credit } = await sketchfab(name, id);
    credits[`dickansh-${name}`] = credit;
    doc = await io.read(file);
    // (older uploads are specular-glossiness, which three no longer reads)
    await doc.transform(metalRough());
  } else {
    const files = await get(`https://api.polyhaven.com/files/${id}`);
    const gltf = files.gltf['1k'].gltf;
    const dir = join(LAB, id);
    for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
    doc = await io.read(join(dir, basename(gltf.url)));
  }
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  // (the middle of its base at the origin: a root node's translation moved
  // by the bounds' offset in its parent's frame, which is the scene's)
  {
    const { min, max } = getBounds(scene);
    const shift = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    const holder = doc.createNode('stood');
    for (const node of scene.listChildren()) {
      scene.removeChild(node);
      holder.addChild(node);
    }
    holder.setTranslation(shift.map((v) => -v));
    scene.addChild(holder);
  }
  const before = triangles(doc);
  // (its parts that share a material made one, so it costs a draw a material)
  await doc.transform(dedup(), prune(), flatten(), joinParts(), weld());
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
  index[name] = { src: typeof id === 'object' ? `sketchfab:${id.sketchfab}` : id, bytes: glb.byteLength, tris, size };
  console.log(`${name.padEnd(11)} ${String(index[name].src).padEnd(22)} ${String(Math.round(before)).padStart(6)} → ${String(tris).padStart(5)} tris  ${(glb.byteLength / 1024).toFixed(0).padStart(5)} KB  ${size.join(' × ')} m`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
for (const [name, spec] of Object.entries(MODELS)) if (!ONLY.length || ONLY.includes(name)) await model(io, name, spec, index, credits);
// Poly Haven's credits beside the models, as the Tiffin House's are
// (public/models/dickansh/terrace/credits.json), each one's makers from its page
{
  const file = join(OUT, 'credits.json');
  const local = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
  for (const [name, [id]] of Object.entries(MODELS)) {
    if (typeof id === 'object' || !index[name]) continue;
    const info = await get(`https://api.polyhaven.com/info/${id}`);
    local[name] = { source: `https://polyhaven.com/a/${id}`, id, name: `Poly Haven’s ${id}, at 1K, welded, simplified and meshopt-compressed by scripts/dickansh-terrace-models.mjs`, authors: Object.keys(info.authors ?? {}), license: 'CC0 1.0 (public domain), https://polyhaven.com/license' };
  }
  await writeFile(file, `${JSON.stringify(local, null, 2)}\n`);
}
// (the credits in the order they were, a new one at the end)
await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
await mkdir(OUT, { recursive: true });
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
