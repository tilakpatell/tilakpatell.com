// retex-task.mjs submit <name> <input_task_id> <style.jpg> "<text>"  |  fetch   (re-texture a generated mesh, its UVs kept; tasks in retex.json)
import fs from 'node:fs';
import { retextureBody } from '/home/user/tilakpatell.com/scripts/lib/meshy-spec.mjs';
const F = 'retex.json'; const s = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
const api = async (m, p, body) => { const r = await fetch(`https://api.meshy.ai/openapi/v1${p}`, { method: m, headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${t.slice(0, 300)}`); return JSON.parse(t); };
const [step, n, id, style, text] = process.argv.slice(2);
if (step === 'submit') {
  const body = retextureBody({ close: true, input_task_id: id, image_style_url: `data:image/jpeg;base64,${fs.readFileSync(style).toString('base64')}`, ...(text ? { text_style_prompt: text } : {}) });
  const { result } = await api('POST', '/retexture', body); s[n] = { task: result, from: id, style, text, at: new Date().toISOString() }; fs.writeFileSync(F, JSON.stringify(s, null, 1)); console.log(n, result);
} else for (const [k, e] of Object.entries(s)) {
  const out = `glb/${k}.glb`; if (fs.existsSync(out)) { console.log(k, 'have it'); continue; }
  const t = await api('GET', `/retexture/${e.task}`); e.credits = t.consumed_credits; fs.writeFileSync(F, JSON.stringify(s, null, 1));
  if (t.status !== 'SUCCEEDED' || step === 'status') { console.log(k, t.status, t.progress, t.task_error?.message ?? ''); continue; }
  fs.writeFileSync(out, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer())); console.log(k, 'fetched');
}
