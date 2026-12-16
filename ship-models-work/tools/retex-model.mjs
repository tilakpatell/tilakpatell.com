// retex-model.mjs <name> <mesh.glb> <style.jpg> "<text>"  re-texture an outside mesh on its own UVs (8K PBR); task to retex.json
import fs from 'node:fs';
import { retextureBody } from '/home/user/tilakpatell.com/scripts/lib/meshy-spec.mjs';
const F = 'retex.json'; const s = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
const [n, mesh, style, text] = process.argv.slice(2);
const body = retextureBody({ close: true, model_url: `data:application/octet-stream;base64,${fs.readFileSync(mesh).toString('base64')}`, image_style_url: `data:image/jpeg;base64,${fs.readFileSync(style).toString('base64')}`, text_style_prompt: text });
const r = await fetch('https://api.meshy.ai/openapi/v1/retexture', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`);
s[n] = { task: JSON.parse(t).result, mesh, style, text, at: new Date().toISOString() }; fs.writeFileSync(F, JSON.stringify(s, null, 1)); console.log(n, s[n].task);
