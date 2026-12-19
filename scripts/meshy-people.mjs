// Makes the site's people with Meshy (meshy.ai), the site owner's account,
// as scripts/meshy-dickansh.mjs makes Dickansh's hero: a concept image from
// a description, a textured model from the image, Meshy's humanoid skeleton
// (the one every clip in src/lib/three/clipLibrary.js is made for, so they
// walk and dance in the library's clips), and a new atlas
// (scripts/reatlas.mjs) so the texture can have mipmaps. Compressed for the
// web into public/models/people/. The output is committed, so the site never
// calls Meshy.
//
// Two kinds. Dressed as the birthday video has the people round Dickansh
// (the flag dancers, the dhol drummers, the women of the family in their
// silks, the men in sherwanis who dance with him), described only in words:
// no still of anyone at the party is sent, and no name. And plain people for
// anywhere in the universe, in white clothes, so their clothes take any
// colour in the scene (the cloth is told from skin and hair by its colour:
// white or pale grey) while skin and hair keep theirs. Everyone is an
// adult, ordinary and unglamorised.
//
//   node scripts/meshy-people.mjs <step> [name …]
//
// Steps, in order: images (about 9 credits each), models (30), rig (5),
// fetch (free), then lo (free, no key: each one's far copy, <name>.lo.glb, a
// quarter of its triangles on a 512 texture, for a crowd's people far off:
// src/lib/three/crowd.js; `lo --dir <folder> <name …>` for bodies kept in another folder, such as
// public/models/galaxy/crew, with `--as far` to write <name>.far.glb where .lo.glb is another cut). Each task's id is kept in scripts/meshy-people-tasks.json,
// so running a step again never pays twice; delete an entry there to make it
// again. MESHY_API_KEY comes from the environment; it is never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mendCollapsed } from './meshy-mend.mjs';
import { reatlas } from './reatlas.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'people');
const REVIEW = join(ROOT, 'lab', 'meshy', 'people'); // concept images and thumbnails, for looking at (git ignores lab/)
const TASKS = join(ROOT, 'scripts', 'meshy-people-tasks.json');
const API = 'https://api.meshy.ai/openapi';

// (the hero's: scripts/meshy-dickansh.mjs PERSON)
const PERSON =
  'A realistic, high-detail 3D game character of an everyday adult, true to life and not idealised or glamorised in any way: an ordinary face, natural skin, believable proportions, real fabrics. Full body, front view, standing in an A-pose with the arms held a little away from the body, feet slightly apart, looking straight ahead. Plain neutral grey background, no text, no logos, no shadow.';
// (the plain people's clothes: white, so the scene can dye them)
const PLAIN = 'Every piece of clothing is plain pure white with no pattern, no print, no logo and no colour at all, so it can be recoloured later; shoes plain white too.';

export const PEOPLE = {
  // the dancers either side of the carpet the night he came in (the flag is the scene's)
  dancer: {
    height: 1.62,
    prompt:
      'A South Indian woman of about twenty-five, a classical dancer, with warm medium-brown skin and black hair in a low bun, a sheer white net veil with a thin gold border pinned on her head and falling behind her shoulders to her back, a gold maang tikka, gold jhumka earrings and a layered gold necklace. She wears a fitted bright red silk blouse with elbow-length sleeves, heavily embroidered in gold on the shoulders and the cuffs, a wide gold embroidered waistband, and a full, floor-length, wide flared white lehenga skirt with large gold paisley (buta) motifs scattered over the white and a broad bright red band edged in gold round the hem. Barefoot.',
  },
  // the dhol drummers at the gate
  drummer: {
    height: 1.72,
    prompt:
      'A lean South Indian man of about thirty with dark brown skin, short black hair, a thick black moustache and light stubble. He wears a plain white cotton kurta to the knees with long sleeves and a band collar, loose white cotton pyjama trousers, a narrow bright green cloth strap across his chest from his right shoulder to his left hip, and brown leather sandals. Nothing in his hands.',
  },
  // the women of the family, in their silks
  aunty: {
    height: 1.6,
    prompt:
      'A South Indian woman of about forty-five with medium-brown skin, a soft round face and long black hair in a single braid down her back with a string of white jasmine flowers, a small red bindi. She wears a bright magenta-pink Kanjeevaram silk saree with a wide gold zari border, draped with the pleats at the front and the pallu over her left shoulder hanging down her back, a matching gold silk blouse with elbow-length sleeves, a gold temple-jewellery necklace, a gold waist belt and gold bangles. Flat gold sandals.',
  },
  // the men who dance with him, in sherwanis, as at the party
  groomsman: {
    height: 1.76,
    prompt:
      'A South Indian man of about twenty-five with medium-brown skin, short neat black hair and a short trimmed beard. He wears a knee-length cream and gold brocade sherwani with a high band collar, gold buttons and a subtle woven pattern, a maroon silk pocket square, slim cream churidar trousers and brown embroidered mojari shoes.',
  },
  // the birthday boy's surprise: hired party dancers who ham it up round him on the dais (a gag, kept clean)
  showman: {
    height: 1.8,
    prompt:
      'A cheerful, athletic man of about twenty-eight with medium-brown skin, short styled black hair and a big grin, a hired party dancer. He is shirtless, wearing only a black bow tie and white shirt cuffs at his wrists, high-waisted black dress trousers with a shiny black belt, and polished black dance shoes. A fun, comedic party-entertainer look.',
  },
  // plain people, for anywhere in the universe (their clothes dyed in the scene)
  man: {
    height: 1.75,
    prompt: `A man of about thirty with medium-brown skin and short black hair, an average build. He wears a plain crew-neck T-shirt, straight-leg trousers and simple trainers. ${PLAIN}`,
  },
  woman: {
    height: 1.64,
    prompt: `A woman of about thirty with light-brown skin and shoulder-length black hair, an average build. She wears a plain long-sleeved round-neck top, straight-leg trousers and simple flat shoes. ${PLAIN}`,
  },
  // the Tiffin House's regulars (src/components/dickansh/tiffin/day.js REGULARS),
  // each a face of their own where today they're the plain man or woman: not
  // made yet (2026-12-13, the account had no credits). Run when there are:
  //   node scripts/meshy-people.mjs images regularUncle regularDj regularPhoto regularAunty
  // and on through models, rig, fetch and lo; then give folk.js's FOLK a row
  // each and ./tiffin's guests their body by `who`. The youngest regular, a
  // boy of nine, waits on the owner: everyone this file makes is an adult.
  regularUncle: {
    height: 1.7,
    prompt:
      'A retired South Indian man of about sixty-five with warm brown skin, a round friendly face, short grey hair thinning at the top, a thick grey moustache and thin gold-rimmed spectacles, a slight paunch. He wears a short-sleeved checked cotton shirt in pale blue tucked into a white cotton veshti (dhoti) with a thin gold border, worn to the ankles, and brown leather sandals. A wristwatch on a brown strap.',
  },
  regularDj: {
    height: 1.77,
    prompt:
      'A lean South Indian man of about twenty-six with medium-brown skin, a short faded haircut with a sharp side part and a neat short beard. He wears a black oversized T-shirt, a black zip-up bomber jacket left open, slim dark-grey cargo trousers, white high-top trainers, a silver chain, and over-ear headphones resting round his neck. Nothing in his hands.',
  },
  regularPhoto: {
    height: 1.74,
    prompt:
      'A South Indian man of about forty with medium-brown skin, short wavy black hair greying at the temples and a short salt-and-pepper beard. He wears a khaki multi-pocket photographer’s vest over a plain olive-green short-sleeved shirt, beige chinos and brown walking shoes, a wide camera strap over one shoulder with no camera on it. Nothing in his hands.',
  },
  regularAunty: {
    height: 1.58,
    prompt:
      'A South Indian woman of about fifty-five with medium-brown skin, a kind round face, black hair streaked with grey in a low bun with a few white jasmine flowers, a small red bindi and reading glasses on a thin gold chain round her neck. She wears an everyday cotton saree in mustard yellow with a narrow maroon border, the pallu over her left shoulder, a maroon cotton blouse with elbow-length sleeves, thin gold bangles and flat brown sandals.',
  },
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
let saving = Promise.resolve();
const save = (s) => (saving = saving.then(() => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`)));

const TEX = 1024;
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
  await reatlas(doc, TEX, { apart: true });
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const mended = mendCollapsed(prim.getIndices().getArray(), prim.getAttribute('TEXCOORD_0').getArray(), prim.getAttribute('POSITION').getArray(), TEX);
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX] }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
  const prims = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives());
  const tris = prims.reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  return { tris, mended };
}

// a far copy: the same skeleton and skin, a quarter of the triangles, a smaller texture
const LO = { ratio: 0.25, error: 0.004, tex: 512 };
async function lo(from, to, error = LO.error) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(from);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: LO.ratio, error }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [LO.tex, LO.tex] }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(to, doc);
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  return prim.getIndices().getCount() / 3;
}

const steps = {
  async images(n, p, s) {
    if (!s.image) {
      const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: `${p.prompt} ${PERSON}`, pose_mode: 'a-pose' });
      s.image = result;
    }
    const t = await wait('/v1/text-to-image', s.image, `${n} image`);
    await download(t.image_urls[0], join(REVIEW, `${n}.png`));
    console.log(`image    ${n.padEnd(10)} ${t.consumed_credits} credits → lab/meshy/people/${n}.png`);
  },
  async models(n, p, s) {
    if (!s.image) throw new Error(`${n}: no image yet`);
    if (!s.model) {
      const { result } = await api('POST', '/v1/image-to-3d', {
        input_task_id: s.image,
        ai_model: 'latest',
        should_texture: true,
        enable_pbr: false,
        should_remesh: true,
        topology: 'triangle',
        target_polycount: p.poly ?? 12000,
        texture_resolution: '2k',
        pose_mode: 'a-pose',
        target_formats: ['glb'],
        enable_thumbnail: true,
      });
      s.model = result;
    }
    const t = await wait('/v1/image-to-3d', s.model, `${n} model`);
    for (const [side, url] of Object.entries(t.thumbnail_urls ?? { front: t.thumbnail_url })) if (url) await download(url, join(REVIEW, `${n}-${side}.png`));
    console.log(`model    ${n.padEnd(10)} ${t.consumed_credits} credits`);
  },
  async rig(n, p, s) {
    if (!s.model) throw new Error(`${n}: no model yet`);
    if (!s.rig) {
      const { result } = await api('POST', '/v1/rigging', { input_task_id: s.model, height_meters: p.height });
      s.rig = result;
    }
    const t = await wait('/v1/rigging', s.rig, `${n} rig`);
    console.log(`rig      ${n.padEnd(10)} ${t.consumed_credits} credits`);
  },
  async fetch(n, p, s) {
    if (!s.rig) throw new Error(`${n}: not rigged yet`);
    const raw = join(ROOT, 'node_modules', '.cache', 'meshy', `${s.rig}-${n}.glb`);
    if (!existsSync(raw)) await download((await api('GET', `/v1/rigging/${s.rig}`)).result.rigged_character_glb_url, raw);
    const { tris, mended } = await bake(raw, join(OUT, `${n}.glb`));
    console.log(`fetch    ${n.padEnd(10)} public/models/people/${n}.glb, ${tris} triangles${mended ? `, ${mended} mended` : ''}`);
  },
  async lo(n) {
    const tris = await lo(join(OUT, `${n}.glb`), join(OUT, `${n}.lo.glb`));
    console.log(`lo       ${n.padEnd(10)} public/models/people/${n}.lo.glb, ${tris} triangles`);
  },
};
const FREE = new Set(['lo']); // (steps that never call Meshy)

async function main() {
  const args = process.argv.slice(2);
  // (lo --dir <folder> name …: far copies of bodies made elsewhere, in their own folder, by their file's name;
  // --error <e>: a ceiling of its own, for a body whose far copy stops well short of a quarter at LO's)
  const flag = (name) => {
    const i = args.indexOf(name);
    return i < 0 ? null : args.splice(i, 2)[1];
  };
  const folder = flag('--dir');
  const error = Number(flag('--error') ?? LO.error);
  // (--as <cut>: the file's cut name, <name>.<cut>.glb, for a folder whose .lo.glb is already another cut)
  const as = flag('--as') ?? 'lo';
  if (folder) {
    const dir = join(ROOT, folder);
    const [step, ...names] = args;
    if (step !== 'lo' || !names.length) throw new Error('--dir is for the lo step, with the bodies by name');
    for (const n of names) console.log(`lo       ${n.padEnd(12)} ${folder}/${n}.${as}.glb, ${await lo(join(dir, `${n}.glb`), join(dir, `${n}.${as}.glb`), error)} triangles`);
    return;
  }
  const [step, ...only] = args;
  if (!steps[step]) throw new Error(`step: ${Object.keys(steps).join(' | ')}`);
  if (!key && !FREE.has(step)) throw new Error('Set MESHY_API_KEY.');
  const names = only.length ? only : Object.keys(PEOPLE);
  for (const n of names) if (!PEOPLE[n]) throw new Error(`unknown person ${n}`);
  const all = await load();
  // (everyone at once: Meshy works on them side by side; a task's id is saved as soon as it's asked for)
  const results = await Promise.allSettled(
    names.map(async (n) => {
      all[n] ??= {};
      const s = new Proxy(all[n], {
        set(o, k, v) {
          o[k] = v;
          save(all);
          return true;
        },
      });
      await steps[step](n, PEOPLE[n], s);
    }),
  );
  await save(all);
  for (const [i, r] of results.entries()) if (r.status === 'rejected') console.error(`${names[i]}: ${r.reason.message}`);
  if (!FREE.has(step)) {
    const { balance } = await api('GET', '/v1/balance');
    console.log(`balance  ${balance} credits left`);
  }
  if (results.some((r) => r.status === 'rejected')) process.exit(1);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
