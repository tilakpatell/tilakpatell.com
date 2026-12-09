// The two pictures a star's death is drawn with (universe/cataclysm/novae.js),
// made with Meshy's text-to-image (meshy.ai, the site owner's account): the
// site had neither. Each is drawn from words, saved for review under
// lab/meshy/nova/, then made ready for the map with sharp:
//
//   public/textures/universe/nova-remnant.webp (1024) and -sm (512): a star's
//     remnant, the cloud of torn filaments left where it blew, on black (the
//     map adds it, so black is nothing): its middle bright, its edge gone to
//     black, so a square of it reads as a round cloud;
//   public/textures/universe/nova-plasma.webp (1024) and -sm (512): the shock
//     front's hot gas, grey (the map tints it by how hot the front is), made
//     to tile both ways (each half crossfaded into the other), as it wraps the
//     shell's sphere.
//
//   MESHY_API_KEY=… NODE_USE_ENV_PROXY=1 node scripts/meshy-nova-textures.mjs [make|fetch|bake] [name …]
//
// make starts a task for each picture that has none (its id kept in
// scripts/meshy-nova-textures-tasks.json), fetch waits for them and saves the
// pictures for review, bake makes the WebPs from what was saved. With no step,
// all three. The output is committed: the site never asks Meshy for anything.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REVIEW = join(ROOT, 'lab', 'meshy', 'nova');
const OUT = join(ROOT, 'public', 'textures', 'universe');
const TASKS = join(ROOT, 'scripts', 'meshy-nova-textures-tasks.json');
const API = 'https://api.meshy.ai/openapi';

// the words each picture is drawn from; `edge`: faded to black past this share of the half-width; `tile`: made seamless
export const PICTURES = {
  'nova-remnant': {
    prompt:
      'A supernova remnant nebula seen face-on in deep space, like a Hubble telescope photograph: a roughly round expanding shell of glowing torn gas filaments, bright tangled threads of hot blue-white and gold near a hollow middle, cooling to orange and deep red wisps at the ragged rim. Pure black background all round, no stars, no text, no frame, centred, the whole cloud inside the picture with black margins.',
    edge: 0.82,
  },
  'nova-plasma': {
    prompt:
      'A seamless texture of turbulent glowing plasma seen from very close: churning cells and cracks of white-hot gas, filaments and convection swirls, like the surface of the sun or the front of an explosion, in shades of grey from black to white only, high contrast, even detail across the whole square, no single centre, no text, no frame.',
    tile: true,
  },
};

const key = process.env.MESHY_API_KEY;
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, body) {
  const r = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function wait(id, label) {
  for (let i = 0; ; i++) {
    const t = await api('GET', `/v1/text-to-image/${id}`);
    if (t.status === 'SUCCEEDED') return t;
    if (t.status === 'FAILED' || t.status === 'CANCELED' || t.status === 'EXPIRED') throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(5000);
  }
}

const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);

// a square of it, its edge faded to black (a smoothstep from `edge` of the half-width out)
async function faded(src, size, edge) {
  const { data, info } = await sharp(src).resize(size, size, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const h = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h;
      const u = Math.min(1, Math.max(0, (r - edge) / (1 - edge)));
      const k = 1 - u * u * (3 - 2 * u);
      const i = (y * size + x) * info.channels;
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * k);
    }
  return sharp(data, { raw: { width: size, height: size, channels: info.channels } });
}

// made to tile: the picture and itself moved half a side each way, crossfaded so each edge is the other's middle
async function tiled(src, size) {
  const { data, info } = await sharp(src).resize(size, size, { fit: 'cover' }).greyscale().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const out = Buffer.alloc(size * size * ch);
  const h = size / 2;
  const w = (v) => Math.min(1, Math.abs(v + 0.5 - h) / h); // (0 in the middle, 1 at an edge)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = Math.max(w(x), w(y)) ** 2; // (the moved copy's share: all of it at an edge)
      const i = (y * size + x) * ch;
      const j = (((y + h) % size) * size + ((x + h) % size)) * ch;
      for (let c = 0; c < ch; c++) out[i + c] = Math.round(data[i + c] * (1 - a) + data[j + c] * a);
    }
  return sharp(out, { raw: { width: size, height: size, channels: ch } });
}

async function bake(name) {
  const p = PICTURES[name];
  const src = join(REVIEW, `${name}.png`);
  if (!existsSync(src)) throw new Error(`${name}: nothing saved to bake (run fetch)`);
  await mkdir(OUT, { recursive: true });
  for (const [size, tail] of [
    [1024, ''],
    [512, '-sm'],
  ]) {
    const img = p.tile ? await tiled(src, size) : await faded(src, size, p.edge ?? 0.85);
    const file = join(OUT, `${name}${tail}.webp`);
    await img.webp({ quality: 82, effort: 6 }).toFile(file);
    console.log(`  ${file}`);
  }
}

const [step = 'all', ...names] = process.argv.slice(2);
const list = names.length ? names : Object.keys(PICTURES);
for (const n of list) if (!PICTURES[n]) throw new Error(`no picture ${n}`);
const s = await load();
if (step === 'make' || step === 'all') {
  if (!key) throw new Error('MESHY_API_KEY is not set');
  for (const n of list) {
    if (s[n]?.image) continue;
    const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: PICTURES[n].prompt });
    s[n] = { image: result };
    await save(s);
    console.log(`${n}: task ${result}`);
  }
}
if (step === 'fetch' || step === 'all') {
  for (const n of list) {
    if (!s[n]?.image) throw new Error(`${n}: no task (run make)`);
    const t = await wait(s[n].image, n);
    const r = await fetch(t.image_urls[0]);
    if (!r.ok) throw new Error(`${n}: download ${r.status}`);
    await mkdir(REVIEW, { recursive: true });
    await writeFile(join(REVIEW, `${n}.png`), Buffer.from(await r.arrayBuffer()));
    console.log(`${n}: saved for review`);
  }
}
if (step === 'bake' || step === 'all') for (const n of list) await bake(n);
