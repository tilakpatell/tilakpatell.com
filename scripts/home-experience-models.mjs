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
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { createPack } from './lib/model-pack.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'universe', 'home', 'experience');
const LAB = join(ROOT, 'lab', 'home-experience-src');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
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

const { sketchfab, polyhaven, cut } = createPack({ lab: LAB, by: 'scripts/home-experience-models.mjs' });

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
