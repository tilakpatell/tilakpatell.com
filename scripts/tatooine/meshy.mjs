// Tatooine's models that Sketchfab hasn't got, made with Meshy (meshy.ai):
// a reference still of the thing (a film or show still from Wookieepedia,
// fetched by scripts/galaxy-refs.mjs into lab/refs/, never committed),
// cropped and lifted onto a plain background in midday light (image to
// image), then a textured model from that at Meshy's most (300k triangles,
// 8K PBR maps: colour, normal, metal-roughness); or, where no still shows
// it whole, a concept image drawn from words first. Fetched models are packed
// by ./pack.mjs into the site's four cuts in public/models/tatooine/ and
// credited in public/games/credits.json. The site never calls Meshy.
//
//   node scripts/tatooine/meshy.mjs <step> [name …]
//
// Steps, in order: lift (9 credits, nano-banana-pro, from the still), images
// (6, from words), models (30, image to 3D), fetch (free: download, pack,
// credit), sheet (free: lab/meshy/tatooine/<name>-sheet.jpg, the still, the
// lift and the model side by side), balance. Each task's id is kept in
// scripts/tatooine/meshy-tasks.json, so a step run again never pays twice
// (delete a name's entry to make it again). MESHY_API_KEY from the
// environment, never printed; where a proxy holds the key and adds it, no
// key is needed. Prompts never name the films (Meshy turns names down).

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack, record } from './pack.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const REFS = join(ROOT, 'lab', 'refs');
const REVIEW = join(ROOT, 'lab', 'meshy', 'tatooine');
const CACHE = join(ROOT, 'node_modules', '.cache', 'tatooine-meshy');
const TASKS = join(ROOT, 'scripts', 'tatooine', 'meshy-tasks.json');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const API = 'https://api.meshy.ai/openapi';

const LOOK = 'Photorealistic, film-set quality, weathered and sand-scoured, real physically based materials, harsh clear midday desert sunlight.';
const SHOT = 'The whole thing in frame, three-quarter view from slightly above, isolated on a plain light grey background, no ground, no sand base, no people, no creatures, no sky, no lettering, no writing, no logos, no markings.';
const LIFT = 'Keep its exact design, shape, proportions, materials, wear and colours as in the picture; invent nothing new. Render it as a clean photorealistic 3D asset.';

// name → where it comes from (`ref`: a file in lab/refs/, `crop`: [x, y, w, h]
// of it as fractions, `lift`: what to lift out of it; or `prompt`), and how it
// stands (./pack.mjs: `metres` along `along`, `sink` below the ground line)
export const MODELS = {
  homestead: {
    ref: 'homesun.jpg',
    crop: [0.15, 0.24, 0.73, 0.72],
    lift: 'the round domed adobe entrance hut (a smooth plastered dome over a thick drum, a deep arched doorway with a dark recessed door, a low parapet and a sunken stair beside it, machinery, crates and pipes against its walls), in plain midday daylight, its plaster a pale sand-grey',
    metres: 9,
    along: 'w',
  },
  courtyard: {
    prompt: 'A round sunken courtyard dug into flat desert ground, seen from above at an angle: a deep circular pit about 20 metres across with smooth curved walls of pale sand-coloured adobe plaster, dark arched doorways leading into rooms cut into the pit wall, a few pipes, vents and small machinery, a raised plastered lip around the rim at ground level, sand drifted on the floor of the pit.',
    metres: 22,
    along: 'w',
    sink: 7,
  },
  eisleydome: {
    ref: 'eisley.jpg',
    crop: [0.04, 0.3, 0.46, 0.62],
    lift: 'the cluster of domed adobe buildings in the front left (a large low dome on a thick round drum, a tall tapering cylindrical tower with a small dome, smaller domes and flat-roofed blocks with thick sloping walls and dark doorways around it)',
    metres: 26,
    along: 'w',
  },
  eisleytower: {
    ref: 'eisley.jpg',
    crop: [0.73, 0.06, 0.2, 0.86],
    lift: 'the tall round tower of sand-coloured adobe (a thick cylinder with stacked rings, a wide flat cap on top like a mushroom, small dark windows, a squat round base)',
    metres: 20,
    along: 'h',
  },
  eisleyarch: {
    ref: 'eisleystreet.jpg',
    crop: [0.6, 0.05, 0.4, 0.95],
    lift: 'the adobe building with the deep round-arched doorway (thick battered sand-coloured walls, a tall plain block beside it, a small dome on its roof, worn edges)',
    metres: 14,
    along: 'w',
  },
  dockingbay: {
    ref: 'eisley.jpg',
    crop: [0.53, 0.52, 0.4, 0.46],
    lift: 'the round open-topped docking bay (a wide circular pit ringed by a thick low wall of sand-coloured adobe and concrete, a dark entrance in its side, pipes and vents on its rim)',
    metres: 42,
    along: 'w',
    sink: 2,
  },
  krayt: {
    ref: 'kraytbones.jpg',
    crop: [0.08, 0.2, 0.92, 0.75],
    lift: 'the long skeleton of a huge reptile lying half buried in the sand (a massive bleached skull with long teeth at one end, a long curving spine with ribs and vertebrae sticking up out of a low mound of sand)',
    metres: 46,
    along: 'w',
    sink: 1.2,
  },
  tusktent: {
    ref: 'tuskentribe.jpg',
    crop: [0, 0, 0.36, 0.72],
    lift: 'the big tent of dark weathered hide and canvas stretched over leaning poles, with ropes and stakes',
    metres: 9,
    along: 'w',
  },
  tuskshelter: {
    prompt: 'A small nomad shelter in the desert: rough patched hides and faded sun-bleached cloth stretched over a frame of crooked bone and wooden poles lashed with rope, a hide flap for a door, sacks, a bone rack and a water skin hanging at its side, sand drifted against its base.',
    metres: 6,
    along: 'w',
  },
  wreckhull: {
    prompt: 'The wreck of a crashed old starship: a long torn section of curved hull of grey and sand-scoured white painted metal plates, burnt and rusted, ribs and broken frames showing through the tears, cables and pipes spilling out, one engine nacelle crumpled, its underside crushed flat where it hit the ground.',
    metres: 30,
    along: 'w',
    sink: 1.5,
  },
  podengine: {
    prompt: 'A wrecked racing engine lying in the desert: a long cylindrical jet engine of dented scorched metal with a big round intake and splayed air-brake flaps, its paint flaking and rusted, torn cables trailing, lying on its side.',
    metres: 8,
    along: 'w',
    sink: 0.4,
  },
  stall: {
    prompt: 'A desert market stall: a frame of weathered metal poles under a faded patched cloth awning, a counter of old metal crates and wooden planks laden with scrap machine parts, small droid heads, cables, jars and baskets, sun-bleached and dusty.',
    metres: 5,
    along: 'w',
  },
  junk: {
    prompt: 'A heap of desert scrap: broken droid parts, dented metal canisters, old engine pieces, pipes, a cracked plain metal crate and plain rusted barrels piled against each other, sand-scoured and sun-bleached, no lettering anywhere.',
    metres: 4,
    along: 'w',
  },
  tanks: {
    prompt: 'A cluster of four upright cylindrical water storage tanks of weathered pale grey painted metal on a low concrete pad, joined by pipes, valves and gauges, a small pump unit beside them, rust streaks and flaking paint, dusty.',
    metres: 5,
    along: 'w',
  },
  gx8: {
    ref: 'gx8.jpg',
    crop: [0.05, 0, 0.9, 1],
    lift: 'the tall moisture vaporator (a pale grey metal column of stacked rings and cylinders with a thin mast on top, a square box low on its side, four thin outrigger pipes round it, standing on a round base), without the rock wall behind it',
    metres: 4.6,
    along: 'h',
  },
};

const key = process.env.MESHY_API_KEY;
const headers = { ...(key ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json' };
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
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
    if (i % 12 === 0) console.log(`  ${label}: ${t.status} ${t.progress ?? 0}%`);
    await sleep(5000);
  }
}
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  return file;
}
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);

// the prompt the lift is asked with (pure: tested)
export function liftPrompt(m) {
  return `Lift ${m.lift} out of this picture. ${LIFT} ${SHOT}`;
}
export function conceptPrompt(m) {
  return `${m.prompt} ${LOOK} ${SHOT}`;
}
// the pixels of a crop, from fractions of the picture's size
export function cropBox([x, y, w, h], width, height) {
  const left = Math.round(x * width);
  const top = Math.round(y * height);
  return { left, top, width: Math.min(width - left, Math.round(w * width)), height: Math.min(height - top, Math.round(h * height)) };
}

async function still(name) {
  const { default: sharp } = await import('sharp');
  const m = MODELS[name];
  const file = join(REFS, m.ref);
  if (!existsSync(file)) throw new Error(`${name}: ${file} missing (scripts/galaxy-refs.mjs ref)`);
  const meta = await sharp(file).metadata();
  let img = sharp(file);
  if (m.crop) img = img.extract(cropBox(m.crop, meta.width, meta.height));
  return img.jpeg({ quality: 92 }).toBuffer();
}
const dataUri = (buf, mime = 'image/jpeg') => `data:${mime};base64,${buf.toString('base64')}`;

const steps = {
  async balance() {
    const { balance } = await api('GET', '/v1/balance');
    console.log(`balance ${balance}`);
  },
  async lift(names, s) {
    const todo = names.filter((n) => MODELS[n].ref);
    for (const n of todo) {
      s[n] ??= {};
      if (!s[n].lift) {
        const { result } = await api('POST', '/v1/image-to-image', { ai_model: 'nano-banana-pro', prompt: liftPrompt(MODELS[n]), reference_image_urls: [dataUri(await still(n))] });
        s[n].lift = result;
        await save(s);
      }
    }
    for (const n of todo) {
      const t = await wait('/v1/image-to-image', s[n].lift, `${n} lift`);
      await download(t.image_urls[0], join(REVIEW, `${n}-lift.png`));
      console.log(`lift   ${n}`);
    }
  },
  async images(names, s) {
    const todo = names.filter((n) => MODELS[n].prompt);
    for (const n of todo) {
      s[n] ??= {};
      if (!s[n].image) {
        const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-2', prompt: conceptPrompt(MODELS[n]) });
        s[n].image = result;
        await save(s);
      }
    }
    for (const n of todo) {
      const t = await wait('/v1/text-to-image', s[n].image, `${n} image`);
      await download(t.image_urls[0], join(REVIEW, `${n}-lift.png`));
      console.log(`image  ${n}`);
    }
  },
  async models(names, s) {
    const { balance } = await api('GET', '/v1/balance');
    const todo = names.filter((n) => !s[n]?.model);
    console.log(`models: ${todo.length} to make (about ${todo.length * 30} credits), balance ${balance}`);
    if (todo.length * 30 > balance) throw new Error('not enough credits');
    for (const n of todo) {
      const lifted = join(REVIEW, `${n}-lift.png`);
      if (!existsSync(lifted)) throw new Error(`${n}: no lifted picture yet (lift or images first)`);
      const { result } = await api('POST', '/v1/image-to-3d', {
        image_url: dataUri(await readFile(lifted), 'image/png'),
        ai_model: 'latest',
        should_texture: true,
        enable_pbr: true,
        should_remesh: true,
        topology: 'triangle',
        target_polycount: 300000,
        texture_resolution: process.env.MESHY_TEXTURE ?? '8k',
        target_formats: ['glb'],
        enable_thumbnail: true,
      });
      s[n] ??= {};
      s[n].model = result;
      await save(s);
    }
    for (const n of names) {
      try {
        const t = await wait('/v1/image-to-3d', s[n].model, `${n} model`);
        if (t.thumbnail_url) await download(t.thumbnail_url, join(REVIEW, `${n}-model.png`));
        console.log(`model  ${n}  ${t.consumed_credits ?? '?'} credits`);
      } catch (e) {
        console.log(`model  ${n}  ${e.message}`);
      }
    }
  },
  async fetch(names, s) {
    const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
    for (const n of names) {
      const t = await api('GET', `/v1/image-to-3d/${s[n]?.model}`);
      if (t.status !== 'SUCCEEDED') {
        console.log(`fetch  ${n}: ${t.status}`);
        continue;
      }
      const raw = await download(t.model_urls.glb, join(CACHE, `${n}.glb`));
      const m = MODELS[n];
      console.log(`fetch  ${n}`);
      const entry = await pack(raw, n, m);
      await record(n, { ...entry, from: 'meshy', made: m.ref ? `lifted from a still (${m.ref.replace(/\.jpg$/, '')})` : 'drawn from words' });
      credits[`meshy/tatooine/${n}`] = creditLine(n, s[n].model);
      await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
    }
  },
  async sheet(names) {
    const { default: sharp } = await import('sharp');
    for (const n of names) {
      const tiles = [];
      if (MODELS[n].ref) tiles.push(await still(n));
      for (const f of [`${n}-lift.png`, `${n}-model.png`]) if (existsSync(join(REVIEW, f))) tiles.push(await readFile(join(REVIEW, f)));
      const parts = await Promise.all(tiles.map((b) => sharp(b).resize(640, 640, { fit: 'contain', background: '#222' }).jpeg().toBuffer()));
      await sharp({ create: { width: 640 * parts.length, height: 640, channels: 3, background: '#222' } })
        .composite(parts.map((input, i) => ({ input, left: i * 640, top: 0 })))
        .jpeg({ quality: 82 })
        .toFile(join(REVIEW, `${n}-sheet.jpg`));
      console.log(`sheet  ${join(REVIEW, `${n}-sheet.jpg`)}`);
    }
  },
};

// the credit public/games/credits.json keeps for a model Meshy made, under
// `meshy/tatooine/<name>`: the key names the file's folder too, so it credits
// models/tatooine/<name>.glb and no other world's <name>.glb
// (scripts/ai-e2e/assets/credits.mjs)
export function creditLine(name, id) {
  const m = MODELS[name];
  return {
    source: 'https://www.meshy.ai',
    id,
    name: `${name}, generated for this site with Meshy AI`,
    authors: ['Tilak Patel, with Meshy AI'],
    license: 'Meshy paid-plan output, owned by the site owner',
    use: `Tatooine: /models/tatooine/${name}.glb (and its .ultra, .hq and .lo cuts)`,
    derived: m.ref ? 'Lifted by Meshy’s image model from a reference still, then made into a model from that picture.' : 'Made from a concept picture Meshy’s image model drew from words.',
  };
}

async function main([step, ...names]) {
  if (!steps[step]) throw new Error(`steps: ${Object.keys(steps).join(', ')}`);
  const all = names.length ? names : Object.keys(MODELS);
  for (const n of all) if (!MODELS[n]) throw new Error(`no model ${n}`);
  await mkdir(REVIEW, { recursive: true });
  await steps[step](all, await load());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
