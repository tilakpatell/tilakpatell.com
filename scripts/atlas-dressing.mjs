// The dressing of the named worlds that are new to the site (src/lib/land/flight/named/<id>.js, a row with its own
// `site`): the few things that stand on each, either made with Meshy (meshy.ai, the site owner's account) from words,
// an original design of the world's own, or a real scan from Sketchfab, credited to who made it. Each is cut to the
// site's detail levels by scripts/gen3d/web.mjs into public/models/gen3d/atlas-<name>[.hq|.lo|.ultra].glb and
// credited in public/games/credits.json. The output is committed: the site never calls Meshy or Sketchfab.
//
// Every Meshy request body is made by scripts/lib/meshy-spec.mjs (meshy-7.5, the mesh as generated at 4K geometry,
// PBR maps at 4K), and its task id is kept in scripts/atlas-dressing-tasks.json, so a step run again never pays twice.
// A Sketchfab entry names its uid, author, licence and page; only a model its author offers for download is taken.
//
//   node scripts/atlas-dressing.mjs <step> [name …]
//   steps: balance (free), ask (Meshy: 35 credits a model; Sketchfab: nothing), fetch (free: download, cut, credit)
//   NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1 where a proxy holds the keys (no key here, no Authorization sent);
//   else MESHY_API_KEY and SKETCHFAB_TOKEN from the environment, never printed
//
//   DRESSING → { name: { world, what, prompt, texture } | { world, what, uid, by, licence, page } }
//   bodyOf(name) → the Meshy body for a made entry; creditOf(name, taskId) → its line in credits.json

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { credits, modelBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'atlas-dressing-tasks.json');
const RAW = join(ROOT, 'node_modules', '.cache', 'atlas-dressing');
const MESHY = 'https://api.meshy.ai/openapi';
const SKETCHFAB = 'https://api.sketchfab.com/v3';

const LOOK = 'Photorealistic, physically based materials, weathered and believable, sharp detail, no text, no logos.';
const made = (world, what, prompt, texture) => ({ world, what, prompt: `${prompt} ${LOOK}`, texture });
const scan = (world, what, uid, by, licence, page, more = {}) => ({ world, what, uid, by, licence, page, ...more });

export const DRESSING = {
  // Kelvane, the ice world
  'kelvane-station': made('kelvane', 'a polar survey station on stilts', 'A small polar survey station standing alone: three low rounded insulated cabins of off-white composite panels joined by short covered walkways, the whole raised on braced steel stilt legs with a metal stair down to the ground, a round observatory dome with a closed slit on the largest cabin, a lattice radio mast with guy wires, a row of fuel drums and a sledge beside one leg, orange safety stripes round the hatches, wind-packed snow and frost on its windward side.', 'Off-white painted composite panels gone grey with frost, bare galvanised steel legs with rust at the bolts, orange hazard stripes, dark glass portholes, packed snow on the upwind faces.'),
  'kelvane-icecut': made('kelvane', 'an ice-cutters’ quarry works', 'An ice quarry works on a glacier: a stepped terrace of sawn blue glacier ice with clean vertical cut faces and saw lines, neat stacks of big rectangular cut ice blocks bound with straps, a tall weathered A-frame cable crane of steel lattice and timber with a hanging block and tackle lifting one ice block, a long wooden sledge loaded with blocks, a small tin-roofed winch hut with a stove pipe, coiled rope, ice saws and orange marker poles, snow drifted in the corners.', 'Translucent blue-white glacier ice with white frosted edges and saw marks, grey weathered timber, rusted dark steel lattice, faded orange marker paint, a dull tin roof with snow on it.'),
  'kelvane-ice-forms': scan('kelvane', 'ice formations, scanned at Ice Castles, New York', '293eff95dafc409f8d203374e0ff45be', 'Katie Alois (kalois)', 'CC BY 4.0', 'https://sketchfab.com/3d-models/ice-castles-ny-ice-formations-293eff95dafc409f8d203374e0ff45be'),
};

export const bodyOf = (name) => modelBody({ prompt: DRESSING[name].prompt, texture_prompt: DRESSING[name].texture });

export function creditOf(name, id) {
  const d = DRESSING[name];
  if (d.uid) return { source: d.page, id: d.uid, name: `${d.what} (Sketchfab)`, authors: [d.by], license: d.licence, derived: 'Cut to the site’s detail levels by scripts/gen3d/web.mjs (simplified, textures to WebP): a changed copy' };
  return { source: 'https://www.meshy.ai', id, name: `${d.what}, generated for this site with Meshy AI (text to 3D, meshy-7.5, 4k geometry, 4k PBR maps); cut for the site by scripts/gen3d`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner', derived: 'Cut to the site’s four detail levels by scripts/gen3d/web.mjs' };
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
const sketchfabKey = () => (process.env.SKETCHFAB_TOKEN ? `Token ${process.env.SKETCHFAB_TOKEN}` : null);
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
    const todo = names.filter((n) => DRESSING[n].prompt && !s[n]?.task);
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
      const d = DRESSING[n];
      const raw = join(RAW, `${n}.glb`);
      if (!existsSync(raw)) {
        if (d.uid) {
          const got = await call(`${SKETCHFAB}/models/${d.uid}/download`, { key: sketchfabKey() });
          if (!got.glb?.url) throw new Error(`${n}: its author offers no GLB download`);
          await download(got.glb.url, raw);
        } else {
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
      const out = await publish(file, `atlas-${n}`, { what: d.what, ultra: !d.uid, acrossSeams: true, credit: creditOf(n, s[n]?.task), top: d.top ?? (d.uid ? undefined : { faces: 300000, tex: 4096 }) });
      for (const [tier, c] of Object.entries(out.cuts)) console.log(`${n} ${tier}: ${Math.round(c.after)} triangles, ${(c.bytes / 1048576).toFixed(2)} MB`);
    }
  },
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [step, ...rest] = process.argv.slice(2);
  if (!STEPS[step]) throw new Error(`step: one of ${Object.keys(STEPS).join(', ')}`);
  const names = rest.length ? rest : Object.keys(DRESSING);
  for (const n of names) if (!DRESSING[n]) throw new Error(`no dressing ${n}`);
  await STEPS[step](names, await load());
}
