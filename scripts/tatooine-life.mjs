// Tatooine's life, for scale at a distance: banthas, dewbacks, womp rats and a
// soaring carrion bird, in the films' realism (Episodes 1 to 6 and the
// Mandalorian shows). Each is made with Meshy (meshy.ai, the site owner's
// account) from words that name no film (Meshy turns the names down), through
// scripts/lib/meshy-spec.mjs (meshy-7.5, 4K PBR), and cut to the site's levels
// by scripts/gen3d/web.mjs into public/models/gen3d/tatooine-<name>[.hq|.lo|.ultra].glb,
// credited in public/games/credits.json. The output is committed: the site never calls Meshy.
//
//   node scripts/tatooine-life.mjs <step> [name …]
//   steps: balance (free), ask (35 credits a model), fetch (free: download, cut, credit)
//   NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1 where a proxy holds the key; else MESHY_API_KEY, never printed
//
//   LIFE → { name: { what, prompt, texture } }; bodyOf(name), creditOf(name, taskId)

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { credits, modelBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'tatooine-life-tasks.json');
const RAW = join(ROOT, 'node_modules', '.cache', 'tatooine-life');
const MESHY = 'https://api.meshy.ai/openapi';

const LOOK = 'Photorealistic living animal, physically based materials, natural anatomy and proportions, fine fur or scale detail, dust in the folds, a single animal, the whole body in frame, no base, no ground, no rider, no saddle, no text.';
const made = (what, prompt, texture) => ({ what, prompt: `${prompt} ${LOOK}`, texture });

export const LIFE = {
  bantha: made(
    'a bantha, a great shaggy beast of burden',
    'A huge shaggy desert beast of burden standing on all fours, the size of an elephant: a massive barrel body under long, matted, dark brown fur hanging almost to the ground, thick pillar legs with broad flat hooves, a heavy low head with a short wide muzzle, small dark eyes, and two big ridged horns that spiral back and forward around the sides of its face like a ram\'s.',
    'Long matted dark brown fur, sun-bleached lighter on the back and dusty pale at the ends, darker and wet-looking round the mouth; ridged horns of yellowed grey-brown keratin, worn smooth at the tips; dark leathery skin on the muzzle.',
  ),
  dewback: made(
    'a dewback, a big desert lizard',
    'A large heavy desert lizard standing on all fours, about four metres long: a broad thick body, short sturdy legs splayed to the sides with three-clawed feet, a long thick tapering tail, a blunt wide head with small eyes under heavy brows and a wide lipless mouth, rough knobbly hide with a low ridge of bumps along the spine and loose folds at the neck.',
    'Grey-green pebbled scaly hide, paler sandy belly, darker mottling along the back, dry cracked skin at the folds, dust caked in the creases, dull ochre claws.',
  ),
  'womp-rat': made(
    'a womp rat, a big desert rodent',
    'A large lean desert rodent about two metres long standing on all fours: a long narrow snout with prominent yellowed front teeth, big rounded ears, small black eyes, a lean ribby body, coarse sparse fur, a long naked scaly tail, long clawed toes.',
    'Coarse sparse grey-brown fur, patchy and dusty, bare pinkish-grey skin showing on the tail, ears and feet, yellowed teeth, dark claws.',
  ),
  'carrion-bird': made(
    'a carrion bird soaring',
    'A large desert carrion bird soaring with its wings spread wide and flat, seen whole: broad long wings with fingered primary feathers at the tips, a short wedge tail, a bare wrinkled neck and head, a heavy hooked beak, legs tucked under.',
    'Dark brown and sooty feathers with paler worn edges, bare pinkish-grey wrinkled skin on the head and neck, a horn-coloured hooked beak.',
  ),
};

export const bodyOf = (name) => modelBody({ prompt: LIFE[name].prompt, texture_prompt: LIFE[name].texture });

export function creditOf(name, id) {
  return { source: 'https://www.meshy.ai', id, name: `${LIFE[name].what}, generated for this site with Meshy AI (text to 3D, meshy-7.5, 4k PBR maps); cut for the site by scripts/gen3d`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner' };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const auth = (key) => (key ? { Authorization: key } : {});
async function call(url, { method = 'GET', key, data } = {}) {
  const r = await fetch(url, { method, headers: { ...auth(key), ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url.replace(/\?.*/, '')}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
const meshyKey = () => (process.env.MESHY_API_KEY ? `Bearer ${process.env.MESHY_API_KEY}` : null);
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}
async function waitFor(id, label) {
  for (let i = 0; ; i++) {
    const t = await call(`${MESHY}/v2/text-to-3d/${id}`, { key: meshyKey() });
    if (t.status === 'SUCCEEDED') return t;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(10000);
  }
}

// A model as the flight stands it (flight/module.js's placeLandmark: its foot on y = 0, its middle over the place):
// a generated model and a scan both come centred on their own middle, or wherever their author left them
async function stood(raw) {
  const { getBounds } = await import('@gltf-transform/functions');
  const { io } = await import('./gen3d/web.mjs');
  const nio = await io();
  const doc = await nio.read(raw);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  const foot = doc.createNode('stood').setTranslation([-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2]);
  for (const child of scene.listChildren()) foot.addChild(child);
  scene.addChild(foot);
  const file = raw.replace(/\.glb$/, '.stood.glb');
  await nio.write(file, doc);
  return { file, size: max.map((v, i) => +(v - min[i]).toFixed(3)) };
}

const STEPS = {
  async balance() {
    console.log(`balance ${(await call(`${MESHY}/v1/balance`, { key: meshyKey() })).balance}`);
  },
  async ask(names, s) {
    const todo = names.filter((n) => LIFE[n].prompt && !s[n]?.task);
    const { balance } = await call(`${MESHY}/v1/balance`, { key: meshyKey() });
    const cost = todo.length * credits();
    console.log(`ask: ${todo.length} to make (${cost} credits), balance ${balance}`);
    if (cost > balance) throw new Error('not enough credits');
    for (const n of todo) {
      const { result } = await call(`${MESHY}/v2/text-to-3d`, { method: 'POST', key: meshyKey(), data: bodyOf(n) });
      s[n] = { task: result, asked: new Date().toISOString().slice(0, 10), credits: credits() };
      await save(s);
      console.log(`${n} asked: ${result}`);
    }
  },
  async fetch(names, s) {
    const { publish } = await import('./gen3d/web.mjs');
    for (const n of names) {
      const d = LIFE[n];
      const raw = join(RAW, `${n}.glb`);
      if (!existsSync(raw)) {
        {
          if (!s[n]?.task) throw new Error(`${n}: ask for it first`);
          const t = await waitFor(s[n].task, n);
          if (t.thumbnail_url) await download(t.thumbnail_url, join(RAW, `${n}.png`));
          await download(t.model_urls.glb, raw);
        }
      }
      // (a made model keeps its four cuts at their full budgets, its maps at the 4K they were made at; a thin lattice
      // or a scan's thousands of charts reach the light cut's budget only across their seams)
      const { file, size } = await stood(raw);
      console.log(`${n}: ${size.join(' × ')} as it came (x, y, z)`);
      const out = await publish(file, `tatooine-${n}`, { what: d.what, ultra: true, acrossSeams: true, credit: creditOf(n, s[n]?.task), top: { faces: 300000, tex: 4096 } });
      for (const [tier, c] of Object.entries(out.cuts)) console.log(`${n} ${tier}: ${Math.round(c.after)} triangles, ${(c.bytes / 1048576).toFixed(2)} MB`);
    }
  },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [step, ...rest] = process.argv.slice(2);
  if (!STEPS[step]) throw new Error(`step: one of ${Object.keys(STEPS).join(', ')}`);
  const names = rest.length ? rest : Object.keys(LIFE);
  for (const n of names) if (!LIFE[n]) throw new Error(`no such life ${n}`);
  await STEPS[step](names, await load());
}
