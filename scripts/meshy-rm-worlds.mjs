// The Rick and Morty worlds' cartoon-shaded models made photographs of themselves (the owner, 2026-12-16: "AAA
// photorealistic and not cartoony (it's like the hangar and star destroyer hull)"; docs/health/GRAPHICS.md). Each keeps
// its own mesh and UVs, the owner's, and Meshy's /retexture paints it again in real, worn materials from a written
// look (./lib/meshy-spec.mjs's retextureBody: PBR, 4K, 10 credits). The result is a new file beside the old, which is
// left as it is: public/models/rm-astra/<name>.glb (out of C-137's pack: the flight's alone), meshopt-compressed with
// WebP maps.
//
//   node scripts/meshy-rm-worlds.mjs retexture <name …>   (RETEXTURE's rows; the download kept under lab/meshy-rm/)
//   node scripts/meshy-rm-worlds.mjs make <name …>        (MAKE's rows: a new model from scratch, the owner's "see from
//                                                         scratch vs adding to current": rm-astra/<name>.glb, judged
//                                                         beside the retexture)
//   node scripts/meshy-rm-worlds.mjs balance
//
// The key is read from the environment (`meshy`, or MESHY_API_KEY); nothing calls Meshy at runtime.

import { existsSync, mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { credits, modelBody, retextureBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LAB = join(ROOT, 'lab/meshy-rm');
const API = 'https://api.meshy.ai/openapi/v1';

// name → [the owner's model, its look as a photograph]
export const RETEXTURE = {
  gazorpgate: [
    'public/models/c137/rm/gazorpgate.glb',
    'A photograph of a real weathered city gate in a hot orange desert: carved sandstone and adobe plaster, sun-bleached cream and ochre, its old painted panels in faded terracotta pink and sage green, chipped and flaking at the edges, orange dust packed into every recess and groove, dark stains running down from each ledge, wind-scoured corners, a heavy door of aged timber with dull bronze studs. Real PBR materials with varied roughness, no cartoon shading, no flat colours, no outlines.',
  ],
  // (the owner's gate in the from-scratch gate's materials, the one Gazorpazorp stands: the best of the owner's "from
  // scratch vs adding", 2026-12-16, judged side by side; its look is a picture of gazorpgate-new,
  // scripts/meshy-rm/gazorpgate-look.jpg, cut from that comparison. Written as rm-astra/gazorpgate.glb)
  'gazorpgate-styled': ['public/models/c137/rm/gazorpgate.glb', 'scripts/meshy-rm/gazorpgate-look.jpg'],
  'gazorp-ship': [
    'public/models/c137/rm/gazorp-ship.glb',
    'A photograph of a real battered alien desert spacecraft: painted steel hull plates in faded rust red and ochre, paint worn through to bare dull metal along edges and walkways, scorch marks behind the engines, orange dust caked in seams and panel lines, oil and grime streaks, riveted plates, scratched glass. Real PBR materials with varied roughness and metalness, no cartoon shading, no flat colours, no outlines.',
  ],
};

// name → its look, from the atlas entry and the walkable site, as a photograph (text to 3D, 4K PBR, 35 credits)
export const MAKE = {
  // (atlas entry 20: the floating stone head over the desert, the planet's own landmark)
  gazorphead: 'A photorealistic colossal carved stone head floating in the air, a monolith sculpture seen from the front: a squat broad face with long wavy hair swept back from a centre parting and falling in thick heavy locks down both sides to the jaw, heavy brow, deep dark eye sockets with pale ringed pupils, a broad nose, an open mouth showing rows of pointed teeth top and bottom, a short chin beard, the underside cut perfectly flat. Weathered grey-tan granite and limestone, chisel and tool marks, spalled edges, orange desert dust in the creases, sparse lichen, a few hairline seams and soot-darkened vent ports hinting at machinery inside. Real scanned stone, no cartoon shading.',
  'gazorpgate-new': 'A photorealistic monumental city gate of an alien desert matriarchy, 16 metres wide and 14 tall: a tall arched doorway of heavy weathered timber bound in dull bronze, set in a thick rounded tower-like frame of carved sandstone and adobe plaster, a round ornamented disc crowning the arch with two short spikes either side, small round windows, buttresses at the foot. Sun-bleached cream and ochre stone with faded terracotta-pink and sage-green paint, chipped and flaking, orange dust packed in every recess, dark water and wind stains, worn edges. Real scanned-looking PBR materials, varied roughness, no cartoon shading.',
};

let io;
async function reader() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}
const key = () => process.env.meshy ?? process.env.MESHY_API_KEY ?? 'proxy';
async function api(method, path, body, base = API) {
  const res = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`Meshy ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function make(name) {
  const prompt = MAKE[name];
  if (!prompt) throw new Error(`no row ${name}`);
  mkdirSync(LAB, { recursive: true });
  const raw = join(LAB, `${name}.raw.glb`);
  if (!existsSync(raw)) {
    const body = modelBody({ prompt: prompt.slice(0, 600) });
    console.log(`${name}: text to 3D, ${credits({})} credits`);
    const { result: id } = await api('POST', '/text-to-3d', body, 'https://api.meshy.ai/openapi/v2');
    let t;
    do {
      await new Promise((ok) => setTimeout(ok, 20000));
      t = await api('GET', `/text-to-3d/${id}`, null, 'https://api.meshy.ai/openapi/v2');
      console.log(`${name}: ${t.status} ${t.progress ?? ''}`);
    } while (t.status === 'PENDING' || t.status === 'IN_PROGRESS');
    if (t.status !== 'SUCCEEDED') throw new Error(`${name}: ${t.status} ${t.task_error?.message ?? ''}`);
    await writeFile(raw, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    await writeFile(join(LAB, `${name}.task.json`), JSON.stringify({ id, created: t.created_at, prompt }, null, 2));
  }
  await into(raw, name, { tris: 200000 });
}

// into the site: meshopt and WebP maps at their native size, under public/models/rm-astra/
// (a made model comes at Meshy's full geometry, two million triangles for a gate: cut to `tris`, a hero landmark's)
async function into(raw, name, { tris = 0 } = {}) {
  const r = await reader();
  const doc = await r.read(raw);
  if (tris) {
    await MeshoptSimplifier.ready;
    const now = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
    if (now > tris) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: tris / now, error: 0.002 }));
  }
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const to = join(ROOT, 'public/models/rm-astra', `${name}.glb`);
  mkdirSync(dirname(to), { recursive: true });
  await r.write(to, doc);
  console.log(`${name}: ${to}`);
}

async function retexture(name) {
  const [from, look] = RETEXTURE[name] ?? [];
  if (!from) throw new Error(`no row ${name}`);
  mkdirSync(LAB, { recursive: true });
  const raw = join(LAB, `${name}.raw.glb`);
  if (!existsSync(raw)) {
    // (Meshy reads a plain GLB: the owner's file, its meshopt undone, sent as it is)
    const r = await reader();
    const plain = await r.writeBinary(await r.read(join(ROOT, from)).then((d) => {
      for (const e of d.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
      return d;
    }));
    const style = look.endsWith('.jpg') ? { image_style_url: `data:image/jpeg;base64,${(await readFile(join(ROOT, look))).toString('base64')}` } : { text_style_prompt: look.slice(0, 800) };
    const body = retextureBody({ model_url: `data:application/octet-stream;base64,${Buffer.from(plain).toString('base64')}`, ...style });
    console.log(`${name}: retexture, ${credits({ retexture: true })} credits`);
    const { result: id } = await api('POST', '/retexture', body);
    let t;
    do {
      await new Promise((ok) => setTimeout(ok, 15000));
      t = await api('GET', `/retexture/${id}`);
      console.log(`${name}: ${t.status} ${t.progress ?? ''}`);
    } while (t.status === 'PENDING' || t.status === 'IN_PROGRESS');
    if (t.status !== 'SUCCEEDED') throw new Error(`${name}: ${t.status} ${t.task_error?.message ?? ''}`);
    await writeFile(raw, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    await writeFile(join(LAB, `${name}.task.json`), JSON.stringify({ id, created: t.created_at, look }, null, 2));
  }
  // into the site: meshopt and WebP maps at their native size, beside the owner's file
  const r = await reader();
  const doc = await r.read(raw);
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const to = join(ROOT, 'public/models/rm-astra', `${name === 'gazorpgate-styled' ? 'gazorpgate' : name}.glb`);
  mkdirSync(dirname(to), { recursive: true });
  await r.write(to, doc);
  console.log(`${name}: ${to}`);
}

const [step, ...names] = process.argv.slice(2);
if (step === 'balance') console.log(await api('GET', '/balance'));
else if (step === 'retexture') for (const n of names) await retexture(n);
else if (step === 'make') for (const n of names) await make(n);
else if (step) throw new Error(`no step ${step}: retexture <name …>, make <name …>, balance`);
