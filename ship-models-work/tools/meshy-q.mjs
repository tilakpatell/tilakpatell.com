// The generation queue: requests Qwen wrote and the orchestrator checked, sent to Meshy at the site's settings.
//   MESHY_API_KEY=… NODE_USE_ENV_PROXY=1 node meshy-q.mjs submit <requests.json> [name …]   {name: {prompt, texture}}
//   … node meshy-q.mjs status          every task's state
//   … node meshy-q.mjs fetch           download each finished GLB to ./glb/<name>.glb
import fs from 'node:fs';
import path from 'node:path';
import { credits, modelBody } from '/home/user/tilakpatell.com/scripts/lib/meshy-spec.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const TASKS = path.join(HERE, 'meshy-tasks.json');
const V2 = 'https://api.meshy.ai/openapi/v2', V1 = 'https://api.meshy.ai/openapi/v1';
const key = process.env.MESHY_API_KEY;
const api = async (method, url, body) => {
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url.replace(/^https:\/\/[^/]+/, '')}: ${res.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
};
const load = () => (fs.existsSync(TASKS) ? JSON.parse(fs.readFileSync(TASKS, 'utf8')) : {});
const save = (s) => fs.writeFileSync(TASKS, `${JSON.stringify(s, null, 1)}\n`);
const [step, ...rest] = process.argv.slice(2);
const s = load();
if (step === 'balance') console.log((await api('GET', `${V1}/balance`)).balance);
else if (step === 'submit') {
  const req = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
  const names = (rest.length > 1 ? rest.slice(1) : Object.keys(req)).filter((n) => !s[n]?.task);
  const each = credits({ close: true });
  const { balance } = await api('GET', `${V1}/balance`);
  console.log(`balance ${balance}; ${names.length} at ${each} = ${names.length * each}`);
  if (balance < names.length * each) throw new Error('the balance is short');
  for (const n of names) {
    // reference pictures (1 to 4 local files, front first) make it image to 3D, the words then steer the surface
    const pics = (req[n].images ?? []).map((f) => `data:image/${/\.png$/i.test(f) ? 'png' : 'jpeg'};base64,${fs.readFileSync(path.resolve(path.dirname(rest[0]), f)).toString('base64')}`);
    const body = pics.length ? modelBody({ image_urls: pics, close: true, texture_prompt: `${req[n].prompt} ${req[n].texture}`.slice(0, 800), image_enhancement: true }) : modelBody({ prompt: req[n].prompt, texture_prompt: req[n].texture, close: true });
    const { result } = await api('POST', pics.length ? `${V1}/multi-image-to-3d` : `${V2}/text-to-3d`, body);
    s[n] = { task: result, kind: pics.length ? 'images' : 'words', images: req[n].images ?? [], at: new Date().toISOString(), model: body.ai_model, settings: { geometry_resolution: body.geometry_resolution, texture_model: body.texture_model, texture_resolution: body.texture_resolution, enable_pbr: body.enable_pbr }, prompt: req[n].prompt, texture: req[n].texture };
    save(s);
    console.log(`${n}: task ${result}`);
  }
} else if (step === 'status' || step === 'fetch') {
  fs.mkdirSync(path.join(HERE, 'glb'), { recursive: true });
  for (const [n, e] of Object.entries(s)) {
    const out = path.join(HERE, 'glb', `${n}.glb`);
    if (fs.existsSync(out)) { console.log(`${n}: have it (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`); continue; }
    const t = await api('GET', e.kind === 'images' ? `${V1}/multi-image-to-3d/${e.task}` : `${V2}/text-to-3d/${e.task}`);
    e.status = t.status; e.credits = t.consumed_credits ?? e.credits ?? null; save(s);
    if (t.status !== 'SUCCEEDED' || step === 'status') { console.log(`${n}: ${t.status} ${t.progress ?? 0}% ${t.task_error?.message ?? ''}`); continue; }
    fs.writeFileSync(out, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    if (t.thumbnail_url) fs.writeFileSync(path.join(HERE, 'glb', `${n}.png`), Buffer.from(await (await fetch(t.thumbnail_url)).arrayBuffer()));
    console.log(`${n}: fetched ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
  }
} else throw new Error('steps: balance, submit <requests.json> [name …], status, fetch');
