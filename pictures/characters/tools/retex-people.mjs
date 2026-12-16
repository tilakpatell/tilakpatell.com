// Retexture the site's Meshy-rig people on their own UVs (PBR 8K), keeping their mesh, rig and look.
//   node retex-people.mjs submit name...   |   node retex-people.mjs fetch
import fs from 'node:fs';
import { dequantize } from '/home/user/tilakpatell.com/node_modules/@gltf-transform/functions/dist/index.js';
import { io } from '/home/user/tilakpatell.com/scripts/gen3d/web.mjs';
import { retextureBody } from '/home/user/tilakpatell.com/scripts/lib/meshy-spec.mjs';
const PUB = '/home/user/tilakpatell.com/public';
const CEN = '/tmp/claude-0/s/213840790994/scratchpad/census/out';
const WHO = {
  rick: ['games/meshy/rick.glb', 'Rick, the cartoon scientist: keep the exact flat colours of the reference (pale grey-blue spiky hair, white lab coat, pale blue shirt, brown trousers, brown shoes); give them real materials: cotton twill lab coat with soft folds and fine weave, faint stains near the pockets; matte skin with subtle pores; leather shoes with scuffs; no lighting or shadow painted into the colour'],
  morty: ['games/meshy/morty.glb', 'Morty, the cartoon teenager: keep the exact flat colours of the reference (brown hair, yellow t-shirt, blue jeans, white sneakers); give them real materials: cotton jersey t-shirt, denim weave and seams on the jeans, canvas and rubber sneakers, matte skin with subtle pores; no lighting or shadow painted into the colour'],
  walt: ['models/albuquerque/walt.glb', 'A bald middle-aged chemistry teacher with glasses and a goatee: keep the colours of the reference; real materials: cotton shirt weave, khaki trousers twill, leather shoes, realistic skin with pores and fine wrinkles, metal glasses frames; no lighting painted in'],
  jesse: ['models/albuquerque/jesse.glb', 'A young man in a baggy hoodie and jeans: keep the colours of the reference; real materials: fleece hoodie knit, denim weave and seams, canvas sneakers, realistic skin with pores, short hair strands; no lighting painted in'],
};
const TASKS = 'tasks.json';
const s = fs.existsSync(TASKS) ? JSON.parse(fs.readFileSync(TASKS, 'utf8')) : {};
const save = () => fs.writeFileSync(TASKS, JSON.stringify(s, null, 1));
const api = async (m, p, body) => { const r = await fetch(`https://api.meshy.ai/openapi/v1${p}`, { method: m, headers: { Authorization: 'Bearer proxy-injected', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${t.slice(0, 300)}`); return JSON.parse(t); };
const [step, ...names] = process.argv.slice(2);
if (step === 'submit') {
  const nio = await io();
  for (const n of names) {
    if (s[n]?.task) { console.log(n, 'already', s[n].task); continue; }
    const doc = await nio.read(`${PUB}/${WHO[n][0]}`);
    await doc.transform(dequantize());
    for (const sk of doc.getRoot().listSkins()) sk.dispose();
    for (const a of doc.getRoot().listAnimations()) a.dispose();
    for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const sem of ['JOINTS_0', 'WEIGHTS_0']) { const a = p.getAttribute(sem); if (a) { p.setAttribute(sem, null); a.dispose(); } }
    const plain = `plain/${n}.glb`; fs.writeFileSync(plain, await nio.writeBinary(doc));
    const body = retextureBody({ close: true, model_url: `data:application/octet-stream;base64,${fs.readFileSync(plain).toString('base64')}`, text_style_prompt: WHO[n][1].slice(0, 600) });
    const { result } = await api('POST', '/retexture', body);
    s[n] = { task: result, file: WHO[n][0], prompt: WHO[n][1], settings: { ai_model: body.ai_model, texture_resolution: body.texture_resolution, enable_original_uv: body.enable_original_uv, enable_pbr: body.enable_pbr }, at: new Date().toISOString() };
    save(); console.log(`${n}: task ${result} (${(fs.statSync(plain).size / 1e6).toFixed(1)} MB sent)`);
  }
} else {
  for (const [n, e] of Object.entries(s)) {
    const out = `raw/${n}.glb`;
    if (fs.existsSync(out)) { console.log(`${n}: have it`); continue; }
    const t = await api('GET', `/retexture/${e.task}`);
    e.status = t.status; e.credits = t.consumed_credits ?? null; save();
    if (t.status !== 'SUCCEEDED') { console.log(`${n}: ${t.status} ${t.progress ?? 0}% ${t.task_error?.message ?? ''}`); continue; }
    fs.writeFileSync(out, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    console.log(`${n}: fetched ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
  }
}
