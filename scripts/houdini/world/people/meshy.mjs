// Tatooine's cast made with Meshy (meshy.ai): a reference picture lifted onto
// a plain background in the body's rest pose (image to image), or a picture
// drawn from words; then a textured model from that picture at Meshy's most
// (300k triangles, 8K PBR maps). The same lifted picture goes to Tripo for the
// comparison (docs/worldmaking/people-and-creatures.md, "Meshy and Tripo").
// The site never calls Meshy.
//
//   node --env-file=<main checkout>/.env.local scripts/houdini/world/people/meshy.mjs <step> [name …]
//
// Steps: balance; lift (from the reference in lab/refs/people/, ~9 credits);
// image (from words, ~6); model (image to 3D, ~30); fetch (free: the raw GLB
// into lab/people/raw/). Each task's id is kept in ./tasks.json, so a step
// run again never pays twice (delete a name's entry to make it again).
// MESHY_API_KEY from the environment, never printed.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAST, liftPrompt, conceptPrompt } from './cast.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..');
export const REFS = join(ROOT, 'lab', 'refs', 'people');
export const WORK = join(ROOT, 'lab', 'people');
const TASKS = join(HERE, 'tasks.json');
const API = 'https://api.meshy.ai/openapi';

const key = () => process.env.MESHY_API_KEY?.trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, body) {
  const r = await fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
async function wait(path, id, label) {
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    const t = await api('GET', `${path}/${id}`);
    if (t.status === 'SUCCEEDED') return { ...t, minutes: (Date.now() - t0) / 60000 };
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 12 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(5000);
  }
}
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  return file;
}
export const loadTasks = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
export const saveTasks = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
const dataUri = (buf, mime) => `data:${mime};base64,${buf.toString('base64')}`;
const mimeOf = (f) => (/\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : 'image/jpeg');
export const pictureOf = (name) => join(WORK, 'pictures', `${name}.png`);

const steps = {
  async balance() {
    const { balance } = await api('GET', '/v1/balance');
    console.log(`meshy balance ${balance}`);
  },
  async lift(names, s) {
    for (const n of names.filter((x) => CAST[x].ref)) {
      s[n] ??= {};
      if (!s[n].lift) {
        const file = join(REFS, CAST[n].ref);
        const { result } = await api('POST', '/v1/image-to-image', { ai_model: 'nano-banana-pro', prompt: liftPrompt(CAST[n]), reference_image_urls: [dataUri(await readFile(file), mimeOf(file))] });
        s[n].lift = result;
        await saveTasks(s);
      }
      const t = await wait('/v1/image-to-image', s[n].lift, `${n} lift`);
      await download(t.image_urls[0], pictureOf(n));
      console.log(`lift   ${n}  ${pictureOf(n)}`);
    }
  },
  async image(names, s) {
    for (const n of names.filter((x) => CAST[x].prompt)) {
      s[n] ??= {};
      if (!s[n].image) {
        const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: conceptPrompt(CAST[n]) });
        s[n].image = result;
        await saveTasks(s);
      }
      const t = await wait('/v1/text-to-image', s[n].image, `${n} image`);
      await download(t.image_urls[0], pictureOf(n));
      console.log(`image  ${n}  ${pictureOf(n)}`);
    }
  },
  async model(names, s) {
    const { balance } = await api('GET', '/v1/balance');
    console.log(`meshy balance before ${balance}`);
    for (const n of names) {
      if (!existsSync(pictureOf(n))) throw new Error(`${n}: no picture yet (lift or image first)`);
      s[n] ??= {};
      if (!s[n].meshy) {
        const { result } = await api('POST', '/v1/image-to-3d', {
          image_url: dataUri(await readFile(pictureOf(n)), 'image/png'),
          ai_model: 'latest',
          should_texture: true,
          enable_pbr: true,
          should_remesh: true,
          topology: 'triangle',
          target_polycount: 300000,
          texture_resolution: '8k',
          symmetry_mode: 'auto',
          target_formats: ['glb'],
          enable_thumbnail: true,
        });
        s[n].meshy = result;
        s[n].meshyStarted = new Date().toISOString();
        await saveTasks(s);
      }
      const t = await wait('/v1/image-to-3d', s[n].meshy, `${n} model`);
      s[n].meshyCredits = t.consumed_credits ?? null;
      s[n].meshyMinutes = +(((t.finished_at ?? Date.now()) - (t.started_at ?? t.created_at ?? Date.now())) / 60000).toFixed(1);
      await saveTasks(s);
      await download(t.model_urls.glb, join(WORK, 'raw', `${n}.meshy.glb`));
      console.log(`model  ${n}  ${s[n].meshyCredits ?? '?'} credits, ${s[n].meshyMinutes} min`);
    }
    const after = await api('GET', '/v1/balance');
    console.log(`meshy balance after ${after.balance}`);
  },
};

async function main([step, ...names]) {
  if (!steps[step]) throw new Error(`steps: ${Object.keys(steps).join(', ')}`);
  if (!key()) throw new Error('MESHY_API_KEY is not set (node --env-file=<main checkout>/.env.local)');
  for (const n of names) if (!CAST[n]) throw new Error(`no model ${n}`);
  await steps[step](names, await loadTasks());
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
