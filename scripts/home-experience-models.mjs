// Fetches the models that stand in the Experience station’s hall of roles
// (src/components/universe/places/home/experienceScene.js: a diorama a role,
// the instrument room) and saves them ready for the web under
// public/models/universe/home/experience/, three cuts each as the home
// stations’ Meshy pieces have (scripts/meshy-home.mjs): <name>hq.glb (high
// and ultra: the whole budget of triangles, 1,024 maps), <name>.glb (mid:
// the same triangles, 512 maps) and <name>lo.glb (low: three-fifths the
// triangles, 256 maps). Each is stood with the middle of its base at the
// origin, welded, simplified to its budget, its maps WebP, meshopt-compressed.
//
// Poly Haven’s are CC0 (https://polyhaven.com/license). Sketchfab’s are CC0
// or CC Attribution only (any other licence is refused), downloaded with the
// site owner’s token (SKETCHFAB_API_TOKEN, from the environment, never
// printed or kept). Each one’s maker, licence and page go into
// public/games/credits.json as `home-experience/<name>`, and index.json
// beside the models gives each cut’s triangles, bytes and size in metres.
//
//   node scripts/home-experience-models.mjs [name …] [--again]
//
// What exists is kept unless --again. Behind a proxy, set NODE_USE_ENV_PROXY=1
// so Node’s fetch uses it. The downloads are kept under lab/home-experience-src/
// (git-ignored); the output is committed, so the site never asks either
// service for anything.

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
const OUT = join(ROOT, 'public', 'models', 'universe', 'home', 'experience');
const LAB = join(ROOT, 'lab', 'home-experience-src');
const UA = { 'User-Agent': 'cc0-asset-fetch' };
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const SKETCHFAB = 'https://api.sketchfab.com/v3/models';
const LICENCES = { cc0: 'CC0 1.0 (public domain)', by: 'CC BY 4.0' };
const AGAIN = process.argv.includes('--again');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const LIGHT = 0.6; // the light cut’s share of the triangles

// name → [Poly Haven id or { sketchfab: uid }, triangles, what it is in the hall]
export const MODELS = {
  // SRC: the receiver the radar’s documents came off, and the documents
  radio: ['vintage_radio_transceiver', 9000, 'the receiver in the radar alcove'],
  binder: ['binder_notebook', 2500, 'a binder of radar documents'],
  // Empowerreg: the analyst’s desk, a device under review and its box
  desk: ['metal_office_desk', 5000, 'the analyst’s desk'],
  medbox: ['medical_box', 3000, 'a medical device’s case'],
  ecg: [{ sketchfab: '47e72cd57f45414aa82e41342b299b5b' }, 9000, 'the patient monitor under review'],
  // Pendar: the bench’s instruments
  spectrometer: [{ sketchfab: '1cb673f9f1044907a6261e4bb8a63464' }, 9000, 'the spectrometer on the optical bench'],
  scope: [{ sketchfab: 'ad4ed966c87e43c0b2358577d2ba9f73' }, 4000, 'the oscilloscope on the optical bench'],
  microscope: ['industrial_microscope', 8000, 'the inspection microscope'],
  // Bose: what the firmware runs on
  headphones: [{ sketchfab: 'db92168ca39541939d0110e64a37f92e' }, 10000, 'the headphones on the listening stand'],
  boombox: ['boombox', 8000, 'the speaker under test'],
  // RTX: the engine on its stand
  engine: [{ sketchfab: '8a417cb6d9244451921e973fa469b43f' }, 14000, 'the turbine engine on its stand'],
  // the instrument room
  instrument: ['vintage_spacecraft_instrument', 7000, 'a flight instrument in the instrument room'],
  toolchest: ['metal_tool_chest', 6000, 'the tool chest in the instrument room'],
};

async function get(url, as = 'json', headers = UA) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers, redirect: 'follow' });
      if (!res.ok) throw new Error(`${res.status} ${url.split('?')[0]}`);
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

// a Sketchfab model’s .glb, kept under lab/ once fetched, and its credit
async function sketchfab(name, uid) {
  const m = await get(`${SKETCHFAB}/${uid}`);
  const license = LICENCES[m.license?.slug];
  if (!license) throw new Error(`${name}: its licence (${m.license?.label}) isn’t CC0 or CC Attribution`);
  const file = join(LAB, `sketchfab-${uid}.glb`);
  if (!existsSync(file)) {
    const token = process.env.SKETCHFAB_API_TOKEN;
    if (!token) throw new Error('SKETCHFAB_API_TOKEN is not set');
    const { glb } = await get(`${SKETCHFAB}/${uid}/download`, 'json', { ...UA, Authorization: `Token ${token}` });
    if (!glb?.url) throw new Error(`${name}: no .glb to download`);
    await cached(file, glb.url);
  }
  return { file, credit: { source: m.viewerUrl, id: uid, name: `${m.name}, welded, simplified and meshopt-compressed by scripts/home-experience-models.mjs`, authors: [m.user.displayName || m.user.username], license: `${license}, ${m.license.url}` } };
}

async function polyhaven(id) {
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  const gltf = files.gltf['1k'].gltf;
  const dir = join(LAB, id);
  for (const [path, { url }] of [[basename(gltf.url), gltf], ...Object.entries(gltf.include ?? {})]) await cached(join(dir, path), url);
  const info = await get(`https://api.polyhaven.com/info/${id}`);
  return { file: join(dir, basename(gltf.url)), credit: { source: `https://polyhaven.com/a/${id}`, id, name: `Poly Haven’s ${id}, at 1K, welded, simplified and meshopt-compressed by scripts/home-experience-models.mjs`, authors: Object.keys(info.authors ?? {}), license: 'CC0 1.0 (public domain), https://polyhaven.com/license' } };
}

// one cut: the source read afresh, stood, joined, simplified to `budget`, its maps `tex` and `data` px
async function cut(io, file, budget, tex, data) {
  const doc = await io.read(file);
  // (older uploads are specular-glossiness, which three no longer reads)
  await doc.transform(metalRough());
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();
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
  await doc.transform(dedup(), prune(), flatten(), joinParts(), weld());
  // the error bound loosens a step at a time until the budget is met (a scan’s soup of triangles takes the most)
  for (const error of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05]) {
    const now = triangles(doc);
    if (now <= budget * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / now, error }));
  }
  const { min, max } = getBounds(scene);
  const webp = (side, quality, slots) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [side, side], quality, slots });
  await doc.transform(prune(), webp(tex, 82, /baseColor|emissive/), webp(data, 75, /^(?!baseColor|emissive)/), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const glb = await io.writeBinary(doc);
  return { glb, before: Math.round(before), tris: Math.round(triangles(doc)), size: max.map((v, i) => round(v - min[i])) };
}

async function model(io, name, [id, budget, as], index, credits) {
  if (existsSync(join(OUT, `${name}.glb`)) && !AGAIN && index[name]) return;
  const { file, credit } = typeof id === 'object' ? await sketchfab(name, id.sketchfab) : await polyhaven(id);
  credits[`home-experience/${name}`] = { ...credit, as };
  const row = { src: typeof id === 'object' ? `sketchfab:${id.sketchfab}` : id };
  for (const [suffix, share, tex, data] of [['hq', 1, 1024, 512], ['', 1, 512, 256], ['lo', LIGHT, 256, 256]]) {
    const made = await cut(io, file, Math.round(budget * share), tex, data);
    await writeFile(join(OUT, `${name}${suffix}.glb`), made.glb);
    row[suffix || 'mid'] = { bytes: made.glb.byteLength, tris: made.tris };
    row.size = made.size;
    row.from = made.before;
  }
  index[name] = row;
  console.log(`${name.padEnd(13)} ${String(row.src).slice(0, 30).padEnd(30)} ${String(row.from).padStart(7)} → ${String(row.hq.tris).padStart(5)} tris  ${['hq', 'mid', 'lo'].map((k) => `${(row[k].bytes / 1024).toFixed(0)} KB`).join(' / ')}  ${row.size.join(' × ')} m`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await mkdir(OUT, { recursive: true });
const path = join(OUT, 'index.json');
const index = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : {};
const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
for (const [name, spec] of Object.entries(MODELS))
  if (!ONLY.length || ONLY.includes(name))
    await model(io, name, spec, index, credits).catch((e) => {
      console.error(`${name}: ${e.message}`);
      process.exitCode = 1;
    });
await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
await writeFile(path, `${JSON.stringify(Object.fromEntries(Object.keys(MODELS).filter((k) => index[k]).map((k) => [k, index[k]])), null, 2)}\n`);
