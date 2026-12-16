// His own ship meshes, shape and UVs kept, given complete 8K PBR maps (Meshy /retexture, 15 credits each).
import fs from 'node:fs';
import path from 'node:path';
import { dequantize, textureCompress } from '@gltf-transform/functions';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { io } from '/home/user/tilakpatell.com/scripts/gen3d/web.mjs';
import { retextureBody } from '../barrels/scripts/lib/meshy-spec.mjs';
const PUB = '/home/user/tilakpatell.com/public/models';
const GREY = 'matte light cool grey painted warship hull plating with fine engraved panel lines, small hatches and greebles, light weathering, chipped paint and grime along the edges';
const SHIPS = {
  executor: ['galaxy/executor.glb', `A colossal dagger-shaped dreadnought: ${GREY}; a dense city of dark grey towers along its spine; rows of tiny lit windows`],
  shuttle: ['galaxy/shuttle.glb', `A tri-wing shuttle: clean white-grey painted hull panels with fine panel lines, dark tinted cockpit glass, grey wing hinges, light wear`],
  lightcruiser: ['galaxy/lightcruiser.glb', `A light cruiser: ${GREY}; darker grey engine section`],
  gozanti: ['galaxy/gozanti.glb', `An armoured freighter cruiser: ${GREY}; darker underside with docking clamps`],
  lucrehulk: ['galaxy/lucrehulk.glb', `A huge ring-shaped battleship: blue-grey painted hull plating with fine panel lines, darker blue-grey bands, a tan-grey central sphere, weathering`],
  coreship: ['galaxy/coreship.glb', `A spherical core ship: tan-grey and blue-grey painted hull plating with fine panel lines and antenna clusters, weathering`],
  acclamator: ['galaxy/acclamator.glb', `A wedge-shaped assault ship: pale grey painted hull plating with fine panel lines and dark red painted stripes, weathering`],
  freighter: ['galaxy/freighter.glb', `A worn light freighter: off-white and pale grey hull plating with exposed mechanical greebles, dark rust-red accent panels, heavy grime and scorch marks`],
  transport: ['galaxy/transport.glb', `A rounded medium transport: weathered off-white shell plating, exposed dark cargo pods and pipework underneath, grime`],
  ig2000: ['galaxy/ig2000.glb', `A compact assault fighter: dark gunmetal and dull grey painted plating with fine panel lines, exposed engine machinery, wear`],
  nebulon: ['galaxy/hq/nebulon.glb', `A long spindly escort frigate: weathered light grey painted hull plating with fine panel lines, exposed machinery along its spar, grime streaks`],
  'death-star': ['universe/death-star.hq.glb', `A moon-sized battle station: medium grey armour plating in a dense grid of city-block panels and trenches, an equatorial trench, a large concave dish, tiny lit windows`],
};
const TASKS = 'retex-tasks.json';
const s = fs.existsSync(TASKS) ? JSON.parse(fs.readFileSync(TASKS, 'utf8')) : {};
const save = () => fs.writeFileSync(TASKS, JSON.stringify(s, null, 1));
const api = async (m, p, body) => { const r = await fetch(`https://api.meshy.ai/openapi/v1${p}`, { method: m, headers: { Authorization: 'Bearer proxy-injected', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${t.slice(0, 300)}`); return JSON.parse(t); };
const step = process.argv[2];
const nio = await io();
if (step === 'submit2') {
  for (const n of process.argv.slice(3)) {
    const [file] = SHIPS[n];
    try {
      const doc = await nio.read(path.join(PUB, file));
      await doc.transform(dequantize());
      for (const t of doc.getRoot().listTextures()) t.dispose();
      for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization || /basisu/i.test(e.extensionName)) e.dispose();
      const plain = `plain/${n}-bare.glb`;
      fs.writeFileSync(plain, await nio.writeBinary(doc));
      const body = retextureBody({ close: true, model_url: `data:application/octet-stream;base64,${fs.readFileSync(plain).toString('base64')}`, image_style_url: `data:image/jpeg;base64,${fs.readFileSync(process.env.STYLE ?? `refs/${n}.jpg`).toString('base64')}` });
      const { result } = await api('POST', '/retexture', body);
      s[`${n}@${process.env.TAG ?? 2}`] = { task: result, file, style: `refs/${n}.jpg`, settings: { ai_model: body.ai_model, texture_resolution: body.texture_resolution, enable_original_uv: body.enable_original_uv } };
      save(); console.log(`${n}: task ${result}`);
    } catch (e) { console.log(`${n}: FAILED to submit: ${e.message.slice(0, 240)}`); }
  }
} else if (step === 'submit') {
  for (const [n, [file, style]] of Object.entries(SHIPS)) {
    if (s[n]?.task) continue;
    try {
      const doc = await nio.read(path.join(PUB, file));
      await doc.transform(dequantize(), textureCompress({ targetFormat: 'png' }));
      for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization) e.dispose();
      const plain = `plain/${n}.glb`;
      fs.writeFileSync(plain, await nio.writeBinary(doc));
      const body = retextureBody({ close: true, model_url: `data:application/octet-stream;base64,${fs.readFileSync(plain).toString('base64')}`, text_style_prompt: `${style}. Physically based materials, no lighting or shadow painted into the colour.`.slice(0, 600) });
      const { result } = await api('POST', '/retexture', body);
      s[n] = { task: result, file, style, settings: { ai_model: body.ai_model, texture_resolution: body.texture_resolution, enable_original_uv: body.enable_original_uv } };
      save(); console.log(`${n}: task ${result} (${(fs.statSync(plain).size / 1e6).toFixed(1)} MB sent)`);
    } catch (e) { console.log(`${n}: FAILED to submit: ${e.message.slice(0, 240)}`); }
  }
} else {
  for (const [n, e] of Object.entries(s)) {
    const out = `raw/${n.replace(/@(\w+)$/, '-v$1')}.glb`;
    if (fs.existsSync(out)) { console.log(`${n}: have it`); continue; }
    const t = await api('GET', `/retexture/${e.task}`);
    if (t.status !== 'SUCCEEDED') { console.log(`${n}: ${t.status} ${t.progress ?? 0}% ${t.task_error?.message ?? ''}`); continue; }
    fs.writeFileSync(out, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    if (t.thumbnail_url) fs.writeFileSync(`raw/${n.replace(/@(\w+)$/, '-v$1')}.png`, Buffer.from(await (await fetch(t.thumbnail_url)).arrayBuffer()));
    console.log(`${n}: fetched ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
  }
}
