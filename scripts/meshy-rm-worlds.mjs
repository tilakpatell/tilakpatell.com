// The Rick and Morty worlds' cartoon-shaded models made photographs of themselves (the owner, 2026-12-16: "AAA
// photorealistic and not cartoony (it's like the hangar and star destroyer hull)"; docs/health/GRAPHICS.md). Each keeps
// its own mesh and UVs, the owner's, and Meshy's /retexture paints it again in real, worn materials from a written
// look (./lib/meshy-spec.mjs's retextureBody: PBR, 4K, 10 credits). The result is a new file beside the old, which is
// left as it is: public/models/rm-astra/<name>.glb (out of C-137's pack: the flight's alone), meshopt-compressed with
// WebP maps.
//
//   node scripts/meshy-rm-worlds.mjs retexture <name …>   (RETEXTURE's rows; the download kept under lab/meshy-rm/)
//   node scripts/meshy-rm-worlds.mjs balance
//
// The key is read from the environment (`meshy`, or MESHY_API_KEY); nothing calls Meshy at runtime.

import { existsSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { credits, retextureBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LAB = join(ROOT, 'lab/meshy-rm');
const API = 'https://api.meshy.ai/openapi/v1';

// name → [the owner's model, its look as a photograph]
export const RETEXTURE = {
  gazorpgate: [
    'public/models/c137/rm/gazorpgate.glb',
    'A photograph of a real weathered city gate in a hot orange desert: carved sandstone and adobe plaster, sun-bleached cream and ochre, its old painted panels in faded terracotta pink and sage green, chipped and flaking at the edges, orange dust packed into every recess and groove, dark stains running down from each ledge, wind-scoured corners, a heavy door of aged timber with dull bronze studs. Real PBR materials with varied roughness, no cartoon shading, no flat colours, no outlines.',
  ],
  'gazorp-ship': [
    'public/models/c137/rm/gazorp-ship.glb',
    'A photograph of a real battered alien desert spacecraft: painted steel hull plates in faded rust red and ochre, paint worn through to bare dull metal along edges and walkways, scorch marks behind the engines, orange dust caked in seams and panel lines, oil and grime streaks, riveted plates, scratched glass. Real PBR materials with varied roughness and metalness, no cartoon shading, no flat colours, no outlines.',
  ],
};

let io;
async function reader() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}
const key = () => process.env.meshy ?? process.env.MESHY_API_KEY ?? 'proxy';
async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`Meshy ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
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
    const body = retextureBody({ model_url: `data:application/octet-stream;base64,${Buffer.from(plain).toString('base64')}`, text_style_prompt: look.slice(0, 800) });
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
  const to = join(ROOT, 'public/models/rm-astra', `${name}.glb`);
  mkdirSync(dirname(to), { recursive: true });
  await r.write(to, doc);
  console.log(`${name}: ${to}`);
}

const [step, ...names] = process.argv.slice(2);
if (step === 'balance') console.log(await api('GET', '/balance'));
else if (step === 'retexture') for (const n of names) await retexture(n);
else if (step) throw new Error(`no step ${step}: retexture <name …>, balance`);
