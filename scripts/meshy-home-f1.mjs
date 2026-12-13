// The universe’s own aliens, for the home stations’ visitors (lane F1 of the
// home stations’ insides: docs/superpowers/HANDOFF-home-insides.md): eight
// peoples no world on the site has, made with Meshy (meshy.ai, the site
// owner’s account) as scripts/meshy-people.mjs makes the site’s people: a
// concept image from words, a textured model from the image, Meshy’s
// humanoid skeleton (the one every clip in src/lib/three/clipLibrary.js is
// made for), then an idle of its own and the walk the rig comes with. The
// owner, 2026-12-13: “it should be big and have aliens and stuff from the
// various worlds and diensions. use meshy to make them or find online”.
// places/homeCast.js’s table names each by its file; the output is
// committed, so the site never calls Meshy. The prompts never name a film,
// a show or a maker: each is an original design.
//
//   MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" node scripts/meshy-home-f1.mjs <step> [name …]
//
// Steps, in order: images (about 9 credits each), models (30), rig (5),
// idle (3), then fetch (free): each one’s three cuts into
// public/models/universe/home/folk/ (<name>hq.glb, Meshy’s maps at 2,048,
// for high and ultra; <name>.glb at 1,024 for mid; <name>lo.glb, 512 and
// two-fifths the triangles, for low), its <name>-idle.glb and
// <name>-walk.glb (the armature and the clip alone), and its credit in
// public/games/credits.json. `balance` reads what is left. Each task’s id
// is kept in scripts/meshy-home-f1-tasks.json as soon as it is asked for,
// so running a step again never pays twice; delete an entry there to make
// it again. The key comes from the environment and is never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models', 'universe', 'home', 'folk');
const REVIEW = join(ROOT, 'lab', 'meshy', 'home-f1'); // concept images, thumbnails and the raw files (git ignores lab/)
const TASKS = join(ROOT, 'scripts', 'meshy-home-f1-tasks.json');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const API = 'https://api.meshy.ai/openapi';

const STYLE =
  'A highly detailed, realistic 3D game character, an original alien design with believable anatomy, skin and fabrics, physically based materials, crisp detail that holds up close. One figure only, a biped with two arms and two legs, the full body in frame from head to feet, front view, standing upright in an A-pose with the arms held a little away from the body and the hands open, feet slightly apart, looking straight ahead, nothing in its hands. Plain neutral grey background, evenly lit, no text, no logos, no shadow, no floor.';

// name → { what (its credit’s words), height (metres), prompt }
export const ALIENS = {
  lumen: {
    what: 'a tall bioluminescent stargazer',
    height: 2.05,
    prompt:
      'A very tall, slender, graceful alien stargazer with smooth deep teal skin that fades to pale aqua at the hands and face, faint glowing cyan freckles in lines along its cheeks, neck and forearms, a long narrow head with a swept-back translucent fin crest, large calm silver eyes with no pupils, no nose, a small mouth. It wears a long layered indigo and silver robe with a high collar, open at the front over a fitted pale tunic, a wide sash, and soft grey boots.',
  },
  brakk: {
    what: 'a stocky four-eyed dock hand',
    height: 1.55,
    prompt:
      'A short, very broad, heavy-set alien dock worker with thick pebbled rust-orange hide like sandstone, a wide flat head with no neck, four small round black eyes in a row, a wide friendly mouth with blunt tusks at the corners, big three-fingered hands. It wears worn grey-blue work overalls with one strap undone, a scuffed yellow hi-vis harness with clips, a heavy tool belt, knee pads and big dark work boots.',
  },
  quill: {
    what: 'an insect-shelled archivist',
    height: 1.78,
    prompt:
      'A lean alien archivist with a smooth iridescent green and bronze beetle-like shell over its head, shoulders and forearms, a narrow triangular face with two large amber compound eyes and two short feathery antennae, small mandibles, slim four-fingered hands. It wears a long cream scholar’s coat with brass clasps over a dark green waistcoat, slim dark trousers, a satchel strap across its chest and soft leather shoes.',
  },
  mossa: {
    what: 'a bark-skinned gardener',
    height: 1.7,
    prompt:
      'A gentle plant-like alien gardener with skin of smooth grey-brown bark with fine grain, patches of soft green moss on its shoulders and forearms, a crown of broad green leaves and a few small white flowers in place of hair, warm amber eyes, a kind simple face. It wears a sleeveless woven tunic in earthy green with a rope belt hung with small seed pouches, loose brown trousers gathered at the calf and simple wrapped sandals.',
  },
  vex: {
    what: 'a wide-mouthed amphibian trader',
    height: 1.62,
    prompt:
      'A plump amphibian alien trader with smooth glossy cobalt-blue skin and a pale yellow throat and belly, a very wide head with a huge wide smiling mouth, two big bulging golden eyes set high on the head, no hair, webbed four-fingered hands. It wears a rich plum-coloured merchant’s long coat with gold embroidery at the cuffs and lapels, a mustard waistcoat stretched over its belly, striped loose trousers and pointed soft boots, several rings on its fingers.',
  },
  orrin: {
    what: 'a being of violet crystal',
    height: 1.9,
    prompt:
      'A tall, broad-shouldered alien being made entirely of faceted translucent violet and magenta crystal, like living amethyst, with sharp planes at the shoulders and forearms, a smooth angular head with no mouth and two bright white glowing eyes, a soft warm light glowing deep inside its chest. It wears only a simple wide dark-grey metal collar, a metal belt with a long dark-grey cloth tabard hanging front and back, and metal bracers.',
  },
  tikk: {
    what: 'a small big-eared engineer',
    height: 1.15,
    prompt:
      'A small, short alien engineer with soft sandy-tan short fur, a round head with very large tall pointed ears, a short snout with a small dark nose, big bright green eyes, brass goggles pushed up on its forehead, small clever four-fingered hands. It wears an oil-stained orange mechanic’s jumpsuit with rolled sleeves and many pockets, a leather tool bandolier across the chest, fingerless gloves and chunky little boots.',
  },
  sable: {
    what: 'a dome-headed envoy',
    height: 1.85,
    prompt:
      'A tall, dignified alien envoy with a smooth translucent pale-pink and white dome-shaped head like a jellyfish bell, softly glowing from within, with short ribbon-like tendrils hanging from its rim down to the shoulders in place of hair, two small dark calm eyes, pale grey-lilac skin. It wears an elegant formal high-collared charcoal tunic suit with silver piping and a silver diplomatic sash across the chest, a short shoulder cape, slim trousers and polished black boots, white gloves.',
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
    if (i % 12 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(5000);
  }
}

async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}

const json = async (file) => (existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {});
let saving = Promise.resolve();
const save = (s) => (saving = saving.then(() => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`)));

let io = null;
async function reader() {
  if (io) return io;
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  return io;
}
const trisOf = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

// a cut of the rigged body: without the clip it was rigged with, its maps at `tex`, `ratio` of its triangles
async function body(from, to, { tex, ratio = 1 }) {
  const doc = await (await reader()).read(from);
  for (const clip of doc.getRoot().listAnimations()) {
    for (const part of [...clip.listChannels(), ...clip.listSamplers()]) part.dispose();
    clip.dispose();
  }
  await doc.transform(dedup(), ...(ratio < 1 ? [weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 })] : []), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex] }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
  return trisOf(doc);
}

// a clip’s file: the armature and its one clip, no mesh
async function clip(from, to) {
  const doc = await (await reader()).read(from);
  const root = doc.getRoot();
  for (const node of root.listNodes()) {
    node.setMesh(null);
    node.setSkin(null);
  }
  for (const m of root.listMeshes()) m.dispose();
  for (const m of root.listMaterials()) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  await doc.transform(dedup(), prune(), resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
}

const CUTS = [
  ['hq', { tex: 2048 }],
  ['', { tex: 1024 }],
  ['lo', { tex: 512, ratio: 0.4 }],
];

const steps = {
  async images(n, a, s) {
    if (!s.image) s.image = (await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: `${a.prompt} ${STYLE}`, pose_mode: 'a-pose' })).result;
    const t = await wait('/v1/text-to-image', s.image, `${n} image`);
    await download(t.image_urls[0], join(REVIEW, `${n}.png`));
    console.log(`image    ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits → lab/meshy/home-f1/${n}.png`);
  },
  async models(n, a, s) {
    if (!s.image) throw new Error(`${n}: no image yet`);
    if (!s.model)
      s.model = (
        await api('POST', '/v1/image-to-3d', {
          input_task_id: s.image,
          ai_model: 'latest',
          should_texture: true,
          enable_pbr: false,
          should_remesh: true,
          topology: 'triangle',
          target_polycount: 14000,
          texture_resolution: '2k',
          pose_mode: 'a-pose',
          target_formats: ['glb'],
          enable_thumbnail: true,
        })
      ).result;
    const t = await wait('/v1/image-to-3d', s.model, `${n} model`);
    if (t.thumbnail_url) await download(t.thumbnail_url, join(REVIEW, `${n}-model.png`));
    console.log(`model    ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits`);
  },
  async rig(n, a, s) {
    if (!s.model) throw new Error(`${n}: no model yet`);
    if (!s.rig) s.rig = (await api('POST', '/v1/rigging', { input_task_id: s.model, height_meters: a.height })).result;
    const t = await wait('/v1/rigging', s.rig, `${n} rig`);
    console.log(`rig      ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits`);
  },
  async idle(n, a, s) {
    if (!s.rig) throw new Error(`${n}: not rigged yet`);
    if (!s.idle) s.idle = (await api('POST', '/v1/animations', { rig_task_id: s.rig, action_id: 0, post_process: { operation_type: 'extract_armature' } })).result;
    const t = await wait('/v1/animations', s.idle, `${n} idle`);
    console.log(`idle     ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits`);
  },
  async fetch(n, a, s) {
    if (!s.rig || !s.idle) throw new Error(`${n}: rig and idle first`);
    const r = (await api('GET', `/v1/rigging/${s.rig}`)).result;
    const idle = (await api('GET', `/v1/animations/${s.idle}`)).result;
    const raw = (name) => join(REVIEW, 'raw', `${n}-${name}.glb`);
    for (const [name, url] of [
      ['body', r.rigged_character_glb_url],
      ['walk', r.basic_animations.walking_armature_glb_url],
      ['idle', idle.animation_glb_url],
    ])
      if (!existsSync(raw(name))) await download(url, raw(name));
    const said = [];
    for (const [cut, o] of CUTS) said.push(`${cut || 'mid'} ${await body(raw('body'), join(OUT, `${n}${cut}.glb`), o)}`);
    await clip(raw('walk'), join(OUT, `${n}-walk.glb`));
    await clip(raw('idle'), join(OUT, `${n}-idle.glb`));
    console.log(`fetch    ${n.padEnd(8)} public/models/universe/home/folk/${n}*.glb, triangles: ${said.join(', ')}`);
    return { [`meshy/universe/home/folk/${n}`]: { source: 'https://www.meshy.ai', id: s.model, name: `${n}, ${a.what}, one of the universe’s own aliens: an original design generated for this site with Meshy AI (scripts/meshy-home-f1.mjs)`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner' } };
  },
};

async function main() {
  const [step, ...only] = process.argv.slice(2);
  if (!key) throw new Error('Set MESHY_API_KEY.');
  if (step === 'balance') return console.log(`balance  ${(await api('GET', '/v1/balance')).balance} credits`);
  if (!steps[step]) throw new Error(`step: ${Object.keys(steps).join(' | ')} | balance`);
  const names = only.length ? only : Object.keys(ALIENS);
  for (const n of names) if (!ALIENS[n]) throw new Error(`unknown alien ${n}`);
  const all = await json(TASKS);
  // (all at once: Meshy works on them side by side; a task’s id is saved as soon as it is asked for)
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
      return steps[step](n, ALIENS[n], s);
    }),
  );
  await save(all);
  const credited = Object.assign({}, ...results.map((r) => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean));
  if (Object.keys(credited).length) await writeFile(CREDITS, `${JSON.stringify({ ...(await json(CREDITS)), ...credited }, null, 2)}\n`);
  for (const [i, r] of results.entries()) if (r.status === 'rejected') console.error(`${names[i]}: ${r.reason.message}`);
  console.log(`balance  ${(await api('GET', '/v1/balance')).balance} credits left`);
  if (results.some((r) => r.status === 'rejected')) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
