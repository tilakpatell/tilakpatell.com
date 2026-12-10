// The party at Granby Ct's animals made with Meshy (meshy.ai, the site
// owner's account) in place of the shapes built in code that stood for them
// (src/components/dickansh/heroelephants.js, herodesi.js): a decorated temple
// elephant and a gangireddu bull, each a concept image from words, looked at,
// then a textured model from the image. The raw model is cut for the web by
// scripts/gen3d/web.mjs (three cuts, WebP, meshopt, credited) into
// public/models/gen3d/party-<name>.glb, so the site never calls Meshy.
//
//   node --env-file=.env.local scripts/meshy-party.mjs <step> [name …]
//
// Steps, in order: images (a concept image each, into lab/meshy/party/ to
// look at), models (image to 3D, textured), fetch (the raw GLB into
// lab/meshy/party/; then `node scripts/gen3d/web.mjs lab/meshy/party/<name>.glb
// party-<name> --what "…"`), and balance (free). Each task's id is kept in
// scripts/meshy-party-tasks.json, so a step run again never pays twice
// (delete an entry to make it again). Prompts describe objects only: no
// person's name or picture goes to Meshy. MESHY_API_KEY comes from the
// environment and is never printed.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REVIEW = join(ROOT, 'lab', 'meshy', 'party'); // (git ignores lab/)
const TASKS = join(ROOT, 'scripts', 'meshy-party-tasks.json');
const API = 'https://api.meshy.ai/openapi';

const LOOK = 'A realistic, high-detail 3D game asset, true to life, the whole animal standing square on all four legs in a side three-quarter view, head forward, nothing on its back but what is described, no rider, no people, no text, no logos. Plain neutral grey background, no shadow.';

export const ANIMALS = {
  elephant: {
    poly: 30000,
    what: 'a decorated South Indian temple elephant',
    prompt:
      'A decorated Asian temple elephant for a South Indian festival procession: grey wrinkled skin, a domed brow, small ears, short ivory tusks with gold bands; on its forehead and down its trunk a gold caparison of embossed gold bosses with a crescent at its top; over its back a deep red velvet cloth embroidered in gold, its hem fringed with gold tassels and set with small round mirrors; brass bells on its ankles; garlands of orange and yellow marigolds round its neck.',
  },
  bull: {
    poly: 20000,
    what: 'a decorated gangireddu festival bull',
    prompt:
      'A decorated white South Indian festival bull (gangireddu): a white zebu bull with a hump, long curved horns painted in bands of red and green with brass caps on their tips; over its back a quilt of bright patchwork squares in red, green, yellow, blue and pink with diamond shapes, small round mirrors and colourful pompoms along its hem; a garland of marigolds and small brass bells round its neck.',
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

async function wait(path, id, label) {
  for (let i = 0; ; i++) {
    const t = await api('GET', `${path}/${id}`);
    if (t.status === 'SUCCEEDED') return t;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(5000);
  }
}

async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}

const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);

const steps = {
  async images(s, name, a) {
    s.image ??= (await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: `${a.prompt} ${LOOK}` })).result;
    await save(s.all);
    const t = await wait('/v1/text-to-image', s.image, `${name} image`);
    await download(t.image_urls[0], join(REVIEW, `${name}-concept.png`));
    console.log(`${name} image    ${t.consumed_credits ?? '?'} credits → lab/meshy/party/${name}-concept.png`);
  },
  async models(s, name, a) {
    if (!s.image) throw new Error(`${name}: no image yet`);
    s.model ??= (
      await api('POST', '/v1/image-to-3d', {
        input_task_id: s.image,
        ai_model: 'latest',
        should_texture: true,
        enable_pbr: false,
        should_remesh: true,
        topology: 'triangle',
        target_polycount: a.poly,
        texture_resolution: '2k',
        target_formats: ['glb'],
        enable_thumbnail: true,
      })
    ).result;
    await save(s.all);
    const t = await wait('/v1/image-to-3d', s.model, `${name} model`);
    for (const [side, url] of Object.entries(t.thumbnail_urls ?? { front: t.thumbnail_url })) if (url) await download(url, join(REVIEW, `${name}-model-${side}.png`));
    console.log(`${name} model    ${t.consumed_credits ?? '?'} credits`);
  },
  async fetch(s, name) {
    if (!s.model) throw new Error(`${name}: no model yet`);
    const t = await api('GET', `/v1/image-to-3d/${s.model}`);
    await download(t.model_urls.glb, join(REVIEW, `${name}.glb`));
    console.log(`${name} fetch    lab/meshy/party/${name}.glb (next: scripts/gen3d/web.mjs)`);
  },
  async balance() {},
};

async function main() {
  if (!key) throw new Error('Set MESHY_API_KEY.');
  const [step, ...names] = process.argv.slice(2);
  if (!steps[step]) throw new Error(`step: ${Object.keys(steps).join(' | ')}`);
  const all = await load();
  if (step !== 'balance')
    for (const name of names.length ? names : Object.keys(ANIMALS)) {
      if (!ANIMALS[name]) throw new Error(`no animal ${name}`);
      all[name] ??= {};
      const s = all[name];
      Object.defineProperty(s, 'all', { value: all, enumerable: false });
      await steps[step](s, name, ANIMALS[name]);
    }
  const { balance } = await api('GET', '/v1/balance');
  console.log(`balance  ${balance} credits left`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
