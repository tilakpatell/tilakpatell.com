// Fetches the CC0 models that furnish the Contact station’s comms array
// where a thing a visitor stops at was built in code or stood empty
// (src/components/universe/places/home/contactScene.js): Poly Haven’s 1K
// glTF, stood with the middle of its base at the origin, welded, simplified
// to a budget, its maps WebP, meshopt-compressed, three cuts a model under
// public/models/universe/home/contact/ (<name>hq.glb high and ultra, <name>.glb
// mid, <name>lo.glb low). The pattern and the code are
// scripts/home-home-models.mjs’s, the Home station’s. index.json gives each
// one’s triangles, bytes and size; its page and makers go into
// public/games/credits.json. Poly Haven’s are CC0 (https://polyhaven.com/license).
//
//   NODE_USE_ENV_PROXY=1 node scripts/home-contact-models.mjs [name …] [--again]
//
// The downloads are kept under lab/home-contact-src/ (git-ignored); the output
// is committed, so the site never asks Poly Haven for anything.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinParts, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'universe', 'home', 'contact');
const LAB = join(ROOT, 'lab', 'home-contact-src');
const UA = { 'User-Agent': 'cc0-asset-fetch' };
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// name in the station → [Poly Haven id, the high cut’s triangles, what it is there]
export const MODELS = {
  radio: ['vintage_radio_transceiver', 8500, 'the radio on the listening post’s desk'],
  postcards: ['postcard_set_01', 1500, 'the postcards on the post room’s tube heads'],
  parcel: ['cardboard_box_01', 800, 'the parcels the mail drones carry and the stack by the post room’s bench'],
  binoculars: ['vintage_binocular', 3000, 'the binoculars on the observation deck’s rail'],
  desklamp: ['desk_lamp_arm_01', 3000, 'the lamp on the listening post’s desk'],
  desk: ['metal_office_desk', 3000, 'the listening post’s desk, the radio and the lamp on it'],
};
// cut → [its file’s ending, its share of the triangles, colour map px, other maps px]
const CUTS = { hq: ['hq', 1, 1024, 1024], mid: ['', 0.75, 1024, 512], lo: ['lo', 0.5, 512, 256] };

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

async function model(io, name, [id, budget], index) {
  if (Object.values(CUTS).every(([end]) => existsSync(join(OUT, `${name}${end}.glb`))) && !AGAIN && index[name]) return;
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  const gltf = files.gltf['1k'].gltf;
  const dir = join(LAB, id);
  for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
  const entry = { src: id, cuts: {} };
  for (const [cut, [end, share, tex, data]] of Object.entries(CUTS)) {
    const doc = await io.read(join(dir, basename(gltf.url)));
    const root = doc.getRoot();
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    // (the middle of its base at the origin)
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
    const want = budget * share;
    // the error bound loosens a step at a time until the budget is met, never past 5%
    for (const error of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05]) {
      const now = triangles(doc);
      if (now <= want * 1.05) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: want / now, error }));
    }
    const { min, max } = getBounds(scene);
    const webp = (side, quality, slots) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality, slots });
    await doc.transform(webp(tex, 82, /baseColor|emissive/), webp(data, 75, /^(?!baseColor|emissive)/), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    const glb = await io.writeBinary(doc);
    await mkdir(OUT, { recursive: true });
    await writeFile(join(OUT, `${name}${end}.glb`), glb);
    const tris = Math.round(triangles(doc));
    entry.size = max.map((v, i) => round(v - min[i]));
    entry.cuts[cut] = { bytes: glb.byteLength, tris };
    console.log(`${`${name}${end}`.padEnd(12)} ${id.padEnd(26)} ${String(Math.round(before)).padStart(7)} → ${String(tris).padStart(6)} tris  ${(glb.byteLength / 1024).toFixed(0).padStart(5)} KB  ${entry.size.join(' × ')} m`);
  }
  index[name] = entry;
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
for (const [name, spec] of Object.entries(MODELS)) if (!ONLY.length || ONLY.includes(name)) await model(io, name, spec, index);
// Poly Haven’s credits with the site’s others (public/games/credits.json; npm run credits lists them in
// CREDITS.md), each one’s makers from its page
{
  const file = join(ROOT, 'public', 'games', 'credits.json');
  const all = JSON.parse(await readFile(file, 'utf8'));
  for (const [name, [id, , as]] of Object.entries(MODELS)) {
    const key = `polyhaven/universe/home/contact/${name}`;
    if (!index[name] || (all[key]?.id === id && !AGAIN)) continue;
    const info = await get(`https://api.polyhaven.com/info/${id}`);
    all[key] = {
      source: `https://polyhaven.com/a/${id}`,
      id,
      files: Object.values(CUTS).map(([end]) => `public/models/universe/home/contact/${name}${end}.glb`),
      name: `Poly Haven’s ${id}: ${as}, in the Contact station’s comms array (its high cut, its full one and its light one), at 1K, welded, simplified and meshopt-compressed by scripts/home-contact-models.mjs`,
      authors: Object.keys(info.authors ?? {}),
      license: 'CC0 1.0 (public domain), https://polyhaven.com/license',
    };
  }
  await writeFile(file, `${JSON.stringify(all, null, 2)}\n`);
}
await mkdir(OUT, { recursive: true });
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
