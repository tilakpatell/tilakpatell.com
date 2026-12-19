// One of the universe's own eight folk (public/models/universe/home/folk/,
// scripts/meshy-home-f1.mjs) made again to the site's photoreal bar, to be
// judged beside today's before the other seven are touched (the characters
// and models lane's brief, #3001 7801835794, step 5; the stations' order
// 7800628089 item 3): our own design, skin, cloth with a weave, worn edges,
// and colour, normal, roughness and occlusion at 4K. Through the floor every
// Meshy job keeps (scripts/lib/meshy-spec.mjs), as scripts/meshy-peoples.mjs
// does: text-to-3D (35 credits), a remesh under the rigger's limit (5), the
// rig on the 24-bone skeleton the clip library was made on (5).
//
//   MESHY_API_KEY=<key> node scripts/meshy-folk-remake.mjs <step> [name]
//
// Steps: model, remesh, rig, fetch (free: the model and the rigged body, as
// Meshy made them, into lab/meshy/folk-remake/; files over 10 MB go to the
// bucket, never to git), balance. Task ids are kept in
// scripts/meshy-folk-remake-tasks.json, so a step run again never pays twice.
// The key is never printed.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { credits, modelBody } from './lib/meshy-spec.mjs';
import { ALIENS } from './meshy-home-f1.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'lab', 'meshy', 'folk-remake');
const TASKS = join(ROOT, 'scripts', 'meshy-folk-remake-tasks.json');
const API = 'https://api.meshy.ai/openapi';
export const RIG_TRIS = 300000; // (Meshy rigs 380,000 at most; meshy-peoples.mjs)

// what is asked of the new one, after its old design (ALIENS): its shape, then how it is to look, each
// within text-to-3D's 600 characters
export const REMAKES = Object.freeze({
  quill: {
    shape:
      'A photoreal lean alien archivist with real anatomy, not a cartoon: a beetle-like shell over its head, shoulders and forearms, a narrow triangular face with two large compound eyes, two short feathery antennae, small mandibles, slim four-fingered hands. A long scholar’s coat with clasps over a waistcoat, slim trousers, a satchel strap across the chest, soft shoes. Full body, standing upright in an A-pose, hands open and empty.',
    texture:
      'Photoreal materials, no lighting or shadow painted in. Iridescent green and bronze chitin with fine scratches, dust in the seams and the edges worn pale; the face and hands a soft leathery grey-green skin with pores and fine wrinkles. A cream wool scholar’s coat with a visible twill weave, frayed at the cuffs and darker with wear at the elbows and pockets; tarnished brass clasps; a dark green waistcoat in a fine woven cloth; slim charcoal trousers; a scuffed brown leather satchel strap and soft leather shoes creased at the toes.',
  },
});

// the body for text-to-3D: the folk's own design, made photoreal (pure)
export function remakeBody(name) {
  const a = ALIENS[name];
  const r = REMAKES[name];
  if (!a || !r) throw new Error(`no remake for ${name}`);
  if (r.shape.length > 600 || r.texture.length > 600) throw new Error(`${name}: a prompt over 600 characters`);
  return modelBody({ prompt: r.shape, texture_prompt: r.texture, pose_mode: 'a-pose' });
}
export const remeshBody = (task) => ({ input_task_id: task, target_polycount: RIG_TRIS, topology: 'triangle', target_formats: ['glb'] });
export const rigBody = (name, task) => ({ input_task_id: task, animation_type: 'biped', skeleton_template: 'meshyrig', height_meters: ALIENS[name].height });
// what the whole remake costs (pure)
export const COST = credits() + 5 + 5;

const key = process.env.MESHY_API_KEY;
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(version, method, path, data) {
  const r = await fetch(`${API}/${version}${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
async function wait(version, path, label) {
  for (let i = 0; ; i++) {
    const t = await call(version, 'GET', path);
    const task = t.result && typeof t.result === 'object' ? t.result : t;
    if (task.status === 'SUCCEEDED') return task;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(task.status)) throw new Error(`${label}: ${task.status} ${task.task_error?.message ?? ''}`);
    if (i % 12 === 0) console.log(`  ${label}: ${task.status} ${task.progress ?? 0}%`);
    await sleep(5000);
  }
}
const balance = async () => (await call('v1', 'GET', '/balance')).balance;
const idOf = (t) => t.result ?? t.id;
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}
async function pay(cost, label, ask) {
  const before = await balance();
  if (before < cost) throw new Error(`${label}: ${cost} credits, ${before} left`);
  console.log(`${label}: balance ${before} before, ${cost} credits`);
  return idOf(await ask());
}

const steps = {
  async model(n, s) {
    s[n].model ??= await pay(credits(), `${n} model`, () => call('v2', 'POST', '/text-to-3d', remakeBody(n)));
    await save(s);
    await wait('v2', `/text-to-3d/${s[n].model}`, `${n} model`);
    console.log(`${n} model done; balance ${await balance()}`);
  },
  async remesh(n, s) {
    if (!s[n].model) throw new Error('model first');
    s[n].remesh ??= await pay(5, `${n} remesh`, () => call('v1', 'POST', '/remesh', remeshBody(s[n].model)));
    await save(s);
    await wait('v1', `/remesh/${s[n].remesh}`, `${n} remesh`);
    console.log(`${n} remesh done; balance ${await balance()}`);
  },
  async rig(n, s) {
    if (!s[n].remesh) throw new Error('remesh first');
    s[n].rig ??= await pay(5, `${n} rig`, () => call('v1', 'POST', '/rigging', rigBody(n, s[n].remesh)));
    await save(s);
    await wait('v1', `/rigging/${s[n].rig}`, `${n} rig`);
    console.log(`${n} rig done; balance ${await balance()}`);
  },
  async fetch(n, s) {
    const model = await wait('v2', `/text-to-3d/${s[n].model}`, `${n} model`);
    await download(model.model_urls.glb, join(OUT, `${n}-model.glb`));
    for (const [k, url] of Object.entries(model.texture_urls?.[0] ?? {})) await download(url, join(OUT, `${n}-${k}.png`));
    if (s[n].remesh) await download((await wait('v1', `/remesh/${s[n].remesh}`, 'remesh')).model_urls.glb, join(OUT, `${n}-remesh.glb`));
    if (s[n].rig) await download((await wait('v1', `/rigging/${s[n].rig}`, 'rig')).result.rigged_character_glb_url, join(OUT, `${n}-rigged.glb`));
    console.log(`fetch    ${n} into lab/meshy/folk-remake/`);
  },
};

async function main() {
  const [step, n = 'quill'] = process.argv.slice(2);
  if (step === 'balance') return console.log(`balance  ${await balance()} credits`);
  if (!steps[step]) throw new Error('step: model | remesh | rig | fetch | balance');
  if (!key) throw new Error('Set MESHY_API_KEY.');
  const s = await load();
  s[n] ??= {};
  await steps[step](n, s);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
