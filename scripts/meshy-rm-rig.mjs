// Meshy's rig on the Rick and Morty kinds in public/models/c137/rm/ that have
// no skeleton, so a station's crowd can stand and walk them (the space
// stations' order, #3001 7800628089 item 4; the list, 7800181849 item 2).
// The owner's files are mended, nothing is made new: each committed file is
// baked (its skin-free mesh, plain, its maps JPEG) and sent to Meshy's rigger
// as a data: URI, so no public URL and no task of another account is needed.
//
//   MESHY_API_KEY=<key> node scripts/meshy-rm-rig.mjs <step> [name …]
//
// Steps: bake (free, into node_modules/.cache/meshy-rm-rig/), rig (5 credits a
// body; the balance is printed before and after), fetch (free: the rigged
// body to public/games/meshy/<name>.glb, its maps 1,024 WebP, and Meshy's
// walk and run clips, skeleton only, as <name>-walk.glb and <name>-run.glb),
// balance. Names default to RIG's, in its order. Task ids are kept in
// scripts/meshy-rm-rig-tasks.json, so a step run again never pays twice. A
// body the rigger refuses is printed and kept in the tasks file as `refused`,
// for the PC's own rigger. MESHY_API_KEY is never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, dequantize, getBounds, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('ndarray-pixels'))('sharp');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = join(ROOT, 'public', 'models', 'c137', 'rm');
const OUT = join(ROOT, 'public', 'games', 'meshy');
const CACHE = join(ROOT, 'node_modules', '.cache', 'meshy-rm-rig');
const TASKS = join(ROOT, 'scripts', 'meshy-rm-rig-tasks.json');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const API = 'https://api.meshy.ai/openapi';
export const COST = 5; // credits a rig
const TEX = 1024;

// name → its height in metres, as the show draws it beside Rick (1.83 m);
// the three nearest a person's shape first (the stations' order), then the rest
export const RIG = Object.freeze({
  'heister-a': 1.8,
  'gearperson-b': 1.85,
  shmlo: 1.85,
  'heister-b': 1.7,
  'gearperson-a': 1.85,
  'resortguest-b': 1.9,
  'resortguest-a': 1.75,
  zigerion: 1.6,
  'zigerion-b': 1.6,
  'zigerion-c': 1.6,
  'magdalian-a': 1.7,
  'magdalian-b': 1.7,
  'magdalian-c': 1.7,
  trunkperson: 1.8,
  gloopnurse: 1.7,
  'plutonian-a': 1.4,
  'plutonian-b': 1.4,
  'froopy-b': 1.6,
  'froopy-a': 1.0,
});

// the names a run works on: those given, in RIG's order, or all of RIG; an unknown name throws
export function namesOf(given = []) {
  const bad = given.filter((n) => !(n in RIG));
  if (bad.length) throw new Error(`not in RIG: ${bad.join(', ')}`);
  return Object.keys(RIG).filter((n) => !given.length || given.includes(n));
}

// a rigged body's credit, from its unrigged file's (meshy/rm/<name>): the same model, rigged by Meshy
export const creditOf = (credits, n) => (credits[`meshy/rm/${n}`] ? { ...credits[`meshy/rm/${n}`], name: `${n}, generated for this site with Meshy AI, rigged by Meshy` } : null);

// whether a balance pays for rigging these (their tasks given): the ones not yet sent, and what they cost
export function bill(names, tasks, balance) {
  const todo = names.filter((n) => !tasks[n]?.rig && !tasks[n]?.refused);
  return { todo, cost: todo.length * COST, ok: todo.length * COST <= balance };
}

const key = process.env.MESHY_API_KEY;
async function api(method, path, body) {
  const r = await fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(id) {
  for (;;) {
    const t = await api('GET', `/v1/rigging/${id}`);
    if (t.status === 'SUCCEEDED' || t.status === 'FAILED' || t.status === 'CANCELED' || t.status === 'EXPIRED') return t;
    await sleep(8000);
  }
}
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
const balance = async () => (await api('GET', '/v1/balance')).balance;
let io;
async function getIO() {
  if (!io) {
    await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  }
  return io;
}

const steps = {
  async bake(names) {
    const r = await getIO();
    await mkdir(CACHE, { recursive: true });
    for (const n of names) {
      const doc = await r.read(join(FROM, `${n}.glb`));
      await doc.transform(dequantize(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEX, TEX], quality: 92 }));
      for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp/i.test(e.extensionName)) e.dispose();
      await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(join(CACHE, `${n}.glb`), doc);
      const b = getBounds(doc.getRoot().listScenes()[0]);
      console.log(`bake     ${n.padEnd(14)} ${(b.max[1] - b.min[1]).toFixed(2)} high as made, to be ${RIG[n]} m`);
    }
  },
  async rig(names, s) {
    const before = await balance();
    const { todo, cost, ok } = bill(names, s, before);
    console.log(`balance  ${before} credits before; ${todo.length} to rig, ${cost} credits`);
    if (!ok) throw new Error('not enough credits');
    for (const n of todo) {
      const file = join(CACHE, `${n}.glb`);
      if (!existsSync(file)) throw new Error(`${n}: bake first`);
      const model_url = `data:application/octet-stream;base64,${(await readFile(file)).toString('base64')}`;
      try {
        s[n] = { rig: (await api('POST', '/v1/rigging', { model_url, height_meters: RIG[n] })).result };
      } catch (e) {
        s[n] = { refused: e.message.slice(0, 200) };
        console.error(`! ${n}: refused at the door: ${s[n].refused}`);
      }
      await save(s);
    }
    for (const n of names.filter((x) => s[x]?.rig && !s[x].done)) {
      const t = await wait(s[n].rig);
      if (t.status === 'SUCCEEDED') s[n].done = true;
      else s[n] = { refused: `${t.status} ${t.task_error?.message ?? ''}`.trim(), task: s[n].rig };
      await save(s);
      console.log(`rig      ${n.padEnd(14)} ${t.status} ${t.consumed_credits ?? '?'} credits${s[n].refused ? `: ${s[n].refused}` : ''}`);
    }
    console.log(`balance  ${await balance()} credits after`);
  },
  async fetch(names, s) {
    const r = await getIO();
    await mkdir(CACHE, { recursive: true });
    const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
    for (const n of names.filter((x) => s[x]?.done)) {
      const res = (await api('GET', `/v1/rigging/${s[n].rig}`)).result;
      const files = [
        [res.rigged_character_glb_url, `${n}.glb`, false],
        [res.basic_animations?.walking_armature_glb_url, `${n}-walk.glb`, true],
        [res.basic_animations?.running_armature_glb_url, `${n}-run.glb`, true],
      ];
      for (const [url, file, clip] of files) {
        if (!url) throw new Error(`${n}: no ${file} in the rig's result`);
        const raw = join(CACHE, `rigged-${file}`);
        if (!existsSync(raw)) await writeFile(raw, Buffer.from(await (await fetch(url)).arrayBuffer()));
        const doc = await r.read(raw);
        const root = doc.getRoot();
        if (clip) {
          for (const node of root.listNodes()) node.setMesh(null).setSkin(null);
          for (const x of [...root.listMeshes(), ...root.listMaterials(), ...root.listTextures()]) x.dispose();
        } else for (const a of root.listAnimations()) a.dispose();
        await doc.transform(dedup(), prune(), resample(), ...(clip ? [] : [textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX] })]), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
        await r.write(join(OUT, file), doc);
      }
      const credit = creditOf(credits, n);
      if (credit) credits[`meshy/${n}`] = credit;
      console.log(`fetch    ${n.padEnd(14)} ${files.map((f) => f[1]).join(', ')}`);
    }
    await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
  },
};

async function main() {
  const [step, ...given] = process.argv.slice(2);
  if (step === 'balance') return console.log(`balance  ${await balance()} credits`);
  if (!steps[step]) throw new Error('step: bake | rig | fetch | balance');
  if (step !== 'bake' && !key) throw new Error('Set MESHY_API_KEY.');
  const s = await load();
  await steps[step](namesOf(given), s);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
