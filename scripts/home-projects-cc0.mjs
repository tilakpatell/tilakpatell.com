// The Projects station’s foundry (src/components/universe/places/home/
// projects.js, its scene projectsScene.js): the CC0 models that dress it and
// stand on its benches, a project a model, fetched ahead from Poly Haven
// (https://polyhaven.com/license: CC0) and saved ready for the web under
// public/models/universe/home/projects/, three cuts each as the station’s
// Meshy pieces are (homeDress.js’s homeUrl): <name>hq.glb for high and ultra
// (1,024 colour maps for a bench’s model, 768 for the rest), <name>.glb for
// mid (512) and <name>lo.glb for low (256, three-fifths the triangles). Each is stood with the middle of its
// base at the origin and scaled to its size in metres here (homeDress.js
// draws a piece as it comes), welded, simplified to its budget, its maps
// WebP, meshopt-compressed. index.json gives each one’s source, triangles,
// bytes and size; credits.json its makers (public/cc0/README.md names them).
//
//   NODE_USE_ENV_PROXY=1 node scripts/home-projects-cc0.mjs [name …] [--again]
//
// What exists is kept unless --again. The downloads are kept under
// lab/home-projects-src/ (git-ignored); the output is committed, so the site
// never asks Poly Haven for anything.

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
const OUT = join(ROOT, 'public', 'models', 'universe', 'home', 'projects');
const LAB = join(ROOT, 'lab', 'home-projects-src');
const UA = { 'User-Agent': 'cc0-asset-fetch' };
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const LIGHT = 0.6; // a light cut’s share of the full one’s triangles
// what is looked at close, a project’s own model on its bench: the high cut’s maps at 1,024 (the rest 768)
const FINE = new Set(['books', 'laptop', 'instrument', 'drawers', 'multimeter', 'register', 'stapler', 'board']);

// name in the station → [Poly Haven id, metres, along ('w' its widest side on the floor, 'h' its height),
// triangle budget, a quarter turn or more about y so its front faces +z (radians)]
export const MODELS = {
  // ── a project a model, on its bench ──
  books: ['book_encyclopedia_set_01', 1.5, 'w', 5000, 0], // the Swaminarayan Translator: a shelf of bound volumes
  laptop: ['classic_laptop', 1.25, 'w', 5000, 0], // DevSpace: the cloud IDE
  instrument: ['vintage_spacecraft_instrument', 1.0, 'h', 5000, 0], // github/awesome-copilot: a co-pilot’s instrument
  drawers: ['vintage_wooden_drawer_01', 1.05, 'h', 4000, 0], // the FUSE file system: files in their drawers
  multimeter: ['retro_multimeter', 1.1, 'h', 4000, 0], // the Unix shell: the meter on the bench
  register: ['CashRegister_01', 1.1, 'h', 6000, 0], // the Finance Platform API
  stapler: ['vintage_stapler', 1.3, 'w', 4000, 0], // the Smart Summarizer: many pages made a few
  board: ['circuit_board', 1.5, 'w', 6000, 0], // GPU checkpoint-restart: the board itself
  // ── the foundry floor ──
  desk: ['metal_office_desk', 2.4, 'w', 3000, 0], // a project’s bench
  drillpress: ['drill_press_01', 1.9, 'h', 6000, 0],
  weldcart: ['portable_welding_cart', 1.3, 'h', 6000, 0],
  toolchest: ['metal_tool_chest', 1.5, 'h', 4000, 0],
  toolcart: ['tool_cart', 1.0, 'h', 5000, 0],
  generator: ['portable_generator', 0.9, 'h', 6000, 0],
  compressor: ['old_military_compressor', 1.3, 'h', 6000, 0],
  shelves: ['steel_frame_shelves_01', 2.2, 'h', 4000, 0],
  handtruck: ['hand_truck', 1.3, 'h', 3000, 0],
  powerbox: ['power_box_01', 1.4, 'h', 2500, 0],
  // ── the test range ──
  dartboard: ['dartboard', 1.4, 'h', 2500, 0],
  barrier: ['concrete_road_barrier', 2.4, 'w', 1500, 0],
  // ── the arcade ──
  television: ['Television_01', 1.1, 'w', 3000, 0],
  // ── the fabricator ──
  microscope: ['industrial_microscope', 1.2, 'h', 6000, 0],
  container: ['industrial_pastic_container', 1.2, 'h', 2500, 0],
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

// one cut of a model: its triangles to `budget`, its colour maps `tex` px and the rest `data`
async function cut(io, src, { metres, along, turn, budget, tex, data }) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  // (the middle of its base at the origin, turned to face +z and scaled to its metres: a holder over its nodes)
  {
    const { min, max } = getBounds(scene);
    const size = max.map((v, i) => v - min[i]);
    const k = metres / (along === 'h' ? size[1] : Math.max(size[0], size[2]));
    const mid = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    const inner = doc.createNode('stood').setTranslation(mid.map((v) => -v));
    for (const node of scene.listChildren()) {
      scene.removeChild(node);
      inner.addChild(node);
    }
    const holder = doc.createNode('sized').setScale([k, k, k]).setRotation([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]);
    holder.addChild(inner);
    scene.addChild(holder);
  }
  const before = triangles(doc);
  // (its parts that share a material made one, so it costs a draw a material)
  await doc.transform(dedup(), prune(), flatten(), joinParts(), weld());
  // the error bound loosens a step at a time until the budget is met, never past 5%
  for (const error of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05]) {
    const now = triangles(doc);
    if (now <= budget * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / now, error }));
  }
  const { min, max } = getBounds(scene);
  const webp = (side, quality, slots) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality, slots });
  await doc.transform(webp(tex, 84, /baseColor|emissive/), webp(data, 78, /^(?!baseColor|emissive)/), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const glb = await io.writeBinary(doc);
  return { glb, before: Math.round(before), tris: Math.round(triangles(doc)), size: max.map((v, i) => round(v - min[i])) };
}

async function model(io, name, [id, metres, along, budget, turn], index) {
  if (existsSync(join(OUT, `${name}.glb`)) && !AGAIN && index[name]) return;
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  // (its 1K glTF, or the smallest it has)
  const gltf = (files.gltf['1k'] ?? files.gltf['2k'] ?? Object.values(files.gltf)[0]).gltf;
  const dir = join(LAB, id);
  for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
  const src = join(dir, basename(gltf.url));
  const cuts = {
    hq: await cut(io, src, { metres, along, turn, budget, tex: FINE.has(name) ? 1024 : 768, data: FINE.has(name) ? 512 : 256 }),
    '': await cut(io, src, { metres, along, turn, budget, tex: 512, data: 256 }),
    lo: await cut(io, src, { metres, along, turn, budget: Math.round(budget * LIGHT), tex: 256, data: 128 }),
  };
  await mkdir(OUT, { recursive: true });
  for (const [tag, c] of Object.entries(cuts)) await writeFile(join(OUT, `${name}${tag}.glb`), c.glb);
  const mid = cuts[''];
  index[name] = { src: id, size: mid.size, tris: { hq: cuts.hq.tris, mid: mid.tris, lo: cuts.lo.tris }, bytes: { hq: cuts.hq.glb.byteLength, mid: mid.glb.byteLength, lo: cuts.lo.glb.byteLength } };
  console.log(`${name.padEnd(12)} ${id.padEnd(30)} ${String(mid.before).padStart(7)} → ${String(mid.tris).padStart(5)} tris  ${(cuts.hq.glb.byteLength / 1024).toFixed(0).padStart(5)} / ${(mid.glb.byteLength / 1024).toFixed(0).padStart(4)} / ${(cuts.lo.glb.byteLength / 1024).toFixed(0).padStart(4)} KB  ${mid.size.join(' × ')} m`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
for (const [name, spec] of Object.entries(MODELS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  await model(io, name, spec, index).catch((e) => console.error(`${name}: ${e.message}`));
}
// each one’s makers from its page, beside the models
{
  const file = join(OUT, 'credits.json');
  const local = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
  for (const [name, [id]] of Object.entries(MODELS)) {
    if (!index[name] || (local[name]?.id === id && !AGAIN)) continue;
    const info = await get(`https://api.polyhaven.com/info/${id}`);
    local[name] = { source: `https://polyhaven.com/a/${id}`, id, name: `Poly Haven’s ${id}, at 1K, scaled, welded, simplified and meshopt-compressed by scripts/home-projects-cc0.mjs`, authors: Object.keys(info.authors ?? {}), license: 'CC0 1.0 (public domain), https://polyhaven.com/license' };
  }
  await writeFile(file, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => local[k]).map((k) => [k, local[k]])), null, 2)}\n`);
}
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
