// Makes the hero of Dickansh's party (src/components/dickansh/herostage.js)
// with Meshy (meshy.ai), the site owner's account, as scripts/meshy-albuquerque.mjs
// makes Albuquerque's people: a concept image from a description, a textured
// model from the image, Meshy's humanoid skeleton (the one every clip in
// src/lib/three/clipLibrary.js is made for, so he walks and dances in the
// library's clips), and a new atlas (scripts/reatlas.mjs) so its texture can
// have mipmaps; then cloth bones for his sherwani's skirt and his skin
// weights smoothed (scripts/hero-rig.mjs). Compressed for the web into
// public/models/dickansh/hero.glb.
// The output is committed, so the site never calls Meshy.
//
// The model that ships is made from the birthday video itself: a still of
// him on the carpet, front-on and whole, in the yellow-gold sherwani and the
// red velvet dhoti (models --picture; the still is sent to Meshy as data,
// as the site owner asked, and is never kept in the repository; no name goes
// to Meshy). The prompt below describes him by how he looks, for the concept
// images made on the way (a paisley uncle's fit, a goofier face), which are
// kept in the tasks file under their letters, as is the model from an
// earlier, smaller screenshot (modelShot, rigShot).
//
//   node scripts/meshy-dickansh.mjs <step> [--picture file.png]
//
// Steps, in order: images (9 credits), models (35: the finer geometry pass
// is on, for his glasses), rig (5), fetch (free); and balance (free). Each
// task's id is kept in scripts/meshy-dickansh-tasks.json, so running a step
// again never pays twice; delete an entry there to make it again.
// MESHY_API_KEY comes from the environment; it is never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rigHero } from './hero-rig.mjs';
import { mendCollapsed } from './meshy-mend.mjs';
import { reatlas } from './reatlas.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'dickansh', 'hero.glb');
const REVIEW = join(ROOT, 'lab', 'meshy', 'dickansh'); // the concept image and thumbnails, for looking at (git ignores lab/)
const TASKS = join(ROOT, 'scripts', 'meshy-dickansh-tasks.json');
const API = 'https://api.meshy.ai/openapi';

const PERSON =
  'A realistic, high-detail 3D game character of an everyday person, true to life and not idealised or glamorised in any way: an ordinary face, natural skin, believable proportions, real cheap fabrics. Full body, front view, standing in an A-pose with the arms held a little away from the body, feet slightly apart, a little slouched, looking straight ahead. Plain neutral grey background, no text, no logos, no shadow.';

export const HERO = {
  height: 1.75,
  poly: 30000,
  paint: '4k',
  tex: 2048,
  prompt:
    'A lanky South Indian guy of about twenty-one with dark brown skin, a deep warm brown complexion, narrow sloping shoulders, slightly slouching. A full, soft face with chubby cheeks, a soft jaw and a hint of a double chin, a blank, dazed, unimpressed stare with his lips slightly pouting, eyebrows level, a thin patchy moustache. Thick black wavy hair in loose, messy, open curls, long on top and swept up and over to one side, a few loose strands falling onto his forehead, cut short at the sides and the back; straight-ish waves, not an afro, not tight curls. Rectangular glasses with thin dark gunmetal metal frames, wide for his face. He wears a knee-length warm yellow-gold silk sherwani, a rich golden champagne colour, with an asymmetric angrakha-style front, cut diagonally, a curved opening edge running from the collar across the chest to the hem, that overlaps and closes at one side, a high band collar embroidered in dark maroon and gold, a large ornate dark maroon and gold embroidered motif on the chest panel and along the front opening and the hem, small gold buttons, a small maroon pocket square, full sleeves with embroidered cuffs; under it loose draped bright crimson red velvet dhoti-style trousers gathered at the ankles, clearly red, not dark, and black leather sandals.',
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
    if (t.status === 'FAILED' || t.status === 'CANCELED' || t.status === 'EXPIRED') throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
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

// the rigged model, without the clip it was rigged with (the library's
// clips play on it), on a new atlas, compressed
async function bake(from, to) {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(from);
  for (const clip of doc.getRoot().listAnimations()) {
    for (const part of [...clip.listChannels(), ...clip.listSamplers()]) part.dispose();
    clip.dispose();
  }
  await reatlas(doc, HERO.tex, { apart: true });
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const mended = mendCollapsed(prim.getIndices().getArray(), prim.getAttribute('TEXCOORD_0').getArray(), prim.getAttribute('POSITION').getArray(), HERO.tex);
  // (his sherwani's cloth bones and his weights smoothed: ./hero-rig.mjs)
  const rig = rigHero(doc);
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [HERO.tex, HERO.tex] }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
  const prims = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives());
  const tris = prims.reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  return { tris, mended, rig };
}

const steps = {
  async images(s) {
    if (!s.image) {
      const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: `${HERO.prompt} ${PERSON}`, pose_mode: 'a-pose' });
      s.image = result;
      await save(s);
    }
    const t = await wait('/v1/text-to-image', s.image, 'image');
    await download(t.image_urls[0], join(REVIEW, 'concept.png'));
    console.log(`image    ${t.consumed_credits} credits → lab/meshy/dickansh/concept.png`);
  },
  async models(s, args) {
    // (from a picture of him, a local file sent as data, or the concept image)
    const picture = args.includes('--picture') ? args[args.indexOf('--picture') + 1] : null;
    if (!picture && !s.image) throw new Error('no image yet');
    if (!s.model) {
      const from = picture ? { image_url: `data:image/png;base64,${(await readFile(picture)).toString('base64')}` } : { input_task_id: s.image };
      const { result } = await api('POST', '/v1/image-to-3d', {
        ...from,
        ai_model: 'latest',
        should_texture: true,
        enable_pbr: false,
        should_remesh: true,
        topology: 'triangle',
        target_polycount: HERO.poly,
        texture_resolution: HERO.paint,
        geometry_resolution: '2k',
        pose_mode: 'a-pose',
        target_formats: ['glb'],
        enable_thumbnail: true,
      });
      s.model = result;
      await save(s);
    }
    const t = await wait('/v1/image-to-3d', s.model, 'model');
    for (const [side, url] of Object.entries(t.thumbnail_urls ?? { front: t.thumbnail_url })) if (url) await download(url, join(REVIEW, `model-${side}.png`));
    console.log(`model    ${t.consumed_credits} credits`);
  },
  async rig(s) {
    if (!s.model) throw new Error('no model yet');
    if (!s.rig) {
      const { result } = await api('POST', '/v1/rigging', { input_task_id: s.model, height_meters: HERO.height });
      s.rig = result;
      await save(s);
    }
    const t = await wait('/v1/rigging', s.rig, 'rig');
    console.log(`rig      ${t.consumed_credits} credits`);
  },
  async fetch(s) {
    if (!s.rig) throw new Error('not rigged yet');
    const raw = join(ROOT, 'node_modules', '.cache', 'meshy', `${s.rig}-dickansh.glb`);
    if (!existsSync(raw)) await download((await api('GET', `/v1/rigging/${s.rig}`)).result.rigged_character_glb_url, raw);
    const { tris, mended, rig } = await bake(raw, OUT);
    console.log(`fetch    public/models/dickansh/hero.glb, ${tris} triangles${mended ? `, ${mended} mended` : ''}`);
    console.log(`bones    ${rig.bones} for the skirt; the hem at ${rig.hem.toFixed(2)} m (the legs ${rig.leg.toFixed(2)} m wide of the middle), the hips at ${rig.hip.toFixed(2)} m, ${rig.coat} points of the coat on them`);
  },
  async balance() {},
};

async function main() {
  if (!key) throw new Error('Set MESHY_API_KEY.');
  const [step, ...args] = process.argv.slice(2);
  if (!steps[step]) throw new Error(`step: ${Object.keys(steps).join(' | ')}`);
  const s = await load();
  await steps[step](s, args);
  const { balance } = await api('GET', '/v1/balance');
  console.log(`balance  ${balance} credits left`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
