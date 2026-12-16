// The admiral body: remesh under Meshy's rigging limit, then rig at 1.73 m. Writes rig.json with the task ids and the rigged GLB's size.
import fs from 'node:fs';
const h = { Authorization: 'Bearer proxy-injected', 'Content-Type': 'application/json' };
const api = async (m, p, b) => { const r = await fetch(`https://api.meshy.ai/openapi/v1${p}`, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${t.slice(0, 300)}`); return JSON.parse(t); };
const wait = async (p, id) => { for (;;) { const t = await api('GET', `${p}/${id}`); if (t.status === 'SUCCEEDED') return t; if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(`${p} ${id}: ${t.status} ${JSON.stringify(t.task_error ?? {})}`); await new Promise((r) => setTimeout(r, 15000)); } };
const s = fs.existsSync('rig.json') ? JSON.parse(fs.readFileSync('rig.json', 'utf8')) : {};
const save = () => fs.writeFileSync('rig.json', JSON.stringify(s, null, 1));
if (!s.remesh) { s.remesh = (await api('POST', '/remesh', { input_task_id: '01a27cae-1c89-7358-b2d4-c9d8668b1937', target_formats: ['glb'], topology: 'triangle', target_polycount: 300000 })).result; save(); }
await wait('/remesh', s.remesh); console.log('remeshed', s.remesh);
if (!s.rig) { s.rig = (await api('POST', '/rigging', { input_task_id: s.remesh, height_meters: 1.73 })).result; save(); }
const t = await wait('/rigging', s.rig);
const url = t.result?.rigged_character_glb_url;
const b = Buffer.from(await (await fetch(url)).arrayBuffer());
fs.writeFileSync('glb/imperial-admiral-rigged.glb', b); s.bytes = b.length; save();
console.log('rigged', s.rig, (b.length / 1e6).toFixed(1), 'MB');
