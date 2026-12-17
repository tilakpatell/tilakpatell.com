// The Meshy third of the hull kit's three-way tank (the space stations
// lane's brief, #3001 comment 7799442933, section C): one reference picture
// and one model from the same words, which Tripo and a hand model in Blender
// are then made from as well. The reference picture is Meshy's image step;
// the model is its image-to-3D on the settings every Meshy model on the site
// goes through (scripts/lib/meshy-spec.mjs), at 8K, as a hull piece is seen
// up close.
//
//   node --env-file=<the main checkout>/.env.local scripts/station-kit/tank-meshy.mjs <balance|image|model>
//
// Each paid step checks the live balance first and records its task id in
// tank-tasks.json, so a step run again never pays twice. The key comes from
// the environment and is never printed. What it fetches goes to
// lab/station-kit/tank/ (git-ignored): the raw download is never committed
// (docs/health/SCALE.md, "Meshy").

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modelBody, credits } from '../lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'lab', 'station-kit', 'tank');
const TASKS = join(dirname(fileURLToPath(import.meta.url)), 'tank-tasks.json');
const API = 'https://api.meshy.ai/openapi';

// The same words go to all three makers (Tripo's prompt, the hand model's brief)
export const WORDS =
  'An original spherical propellant tank, 12 metres across, for the outside of a space station: a welded aluminium-alloy sphere in white thermal paint, worn and stained along its weld seams, with a raised girth ring at its equator, held in a steel cradle saddle (two curved arms under the sphere on a rectangular base frame with bolted feet), with insulated pipes and valves running from its underside into the base, and a round manway with bolts on its top. It is in vacuum, so there is no rust anywhere: its wear is white paint chipped to bare grey alloy at edges and seams, sun-bleaching, and dark grime streaks below the valves; the saddle is grey-painted steel, chipped. Realistic, film-quality, finely detailed and a little worn.';
const SHOT = 'Three-quarter view from slightly above, the whole thing in frame, centred. Plain neutral grey background, no text, no logos, no shadow, no ground, no people.';
const IMAGE_MODEL = 'nano-banana-pro';
const IMAGE_CREDITS = 9;

const tasks = existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {};
const save = () => writeFile(TASKS, `${JSON.stringify(tasks, null, 2)}\n`);

async function api(method, path, body) {
  const headers = { Authorization: `Bearer ${process.env.MESHY_API_KEY}`, 'Content-Type': 'application/json' };
  const r = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
const balance = async () => (await api('GET', '/v1/balance')).balance;
async function afford(need) {
  const have = await balance();
  if (!(typeof have === 'number' && have >= need)) throw new Error(`needs ${need} credits, the account has ${have}`);
  console.log(`balance before: ${have} (this step: about ${need})`);
}
async function wait(path, id) {
  const t0 = Date.now();
  for (;;) {
    const t = await api('GET', `${path}/${id}`);
    if (t.status === 'SUCCEEDED') return { t, minutes: (Date.now() - t0) / 60000 };
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${path}: ${t.status} ${t.task_error?.message ?? ''}`);
    await new Promise((r) => setTimeout(r, 10000));
  }
}
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  console.log(`  → ${file}`);
}

const step = process.argv[2];
await mkdir(OUT, { recursive: true });
if (step === 'balance') console.log(`balance: ${await balance()}`);
else if (step === 'image') {
  if (!tasks.image) {
    await afford(IMAGE_CREDITS);
    tasks.image = (await api('POST', '/v1/text-to-image', { ai_model: IMAGE_MODEL, prompt: `${WORDS} ${SHOT}` })).result;
    tasks.imageStarted = new Date().toISOString();
    await save();
  }
  const { t, minutes } = await wait('/v1/text-to-image', tasks.image);
  tasks.imageMinutes = Math.round(minutes * 10) / 10;
  tasks.imageUrls = t.image_urls?.length ?? 0;
  await save();
  for (const [i, u] of (t.image_urls ?? []).entries()) await download(u, join(OUT, `reference-${i}.png`));
} else if (step === 'model') {
  if (!tasks.model) {
    const image = (await api('GET', `/v1/text-to-image/${tasks.image}`)).image_urls[0];
    const body = modelBody({ image_url: image, close: true, target: 50000 });
    await afford(credits({ close: true }));
    tasks.model = (await api('POST', '/v1/image-to-3d', body)).result;
    tasks.modelStarted = new Date().toISOString();
    tasks.modelBody = { ...body, image_url: '(the reference picture)' };
    await save();
  }
  const { t } = await wait('/v1/image-to-3d', tasks.model);
  tasks.modelMinutes = Math.round(((Date.parse(t.finished_at ? new Date(t.finished_at).toISOString() : Date.now()) - Date.parse(tasks.modelStarted)) / 60000) * 10) / 10;
  await save();
  await download(t.model_urls.glb, join(OUT, 'meshy-raw.glb'));
  if (t.thumbnail_url) await download(t.thumbnail_url, join(OUT, 'meshy-thumb.png'));
  console.log(`balance after: ${await balance()}`);
} else throw new Error('step: balance | image | model');
