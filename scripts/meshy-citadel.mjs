// The Citadel at the End of Time's models, made with Meshy (meshy.ai, the site
// owner's account) in place of the owner's desktop, on the owner's word of
// 2026-12-13: six rounds of the desktop's asks had not made one model to the
// bar (docs/gen3d/marvel/asks.md, "The tries"). Each model is a row of
// src/components/avengers/manifest.js; what it is made from is its ask in
// asks.md (its prompt and one of the page's three looks), unless MESHY below
// gives words of its own for Meshy's picture model. A concept picture from
// those words (text to image), then a textured model from the picture (image
// to 3D, PBR maps), then the three cuts the desktop's models ship as
// (scripts/gen3d/web.mjs's publish: <name>.hq.glb, <name>.glb, <name>.lo.glb
// in public/models/gen3d/, scaled down from the row's faces), credited to
// Meshy in public/games/credits.json.
//
//   node scripts/meshy-citadel.mjs <step> [name …]       (MESHY_VIA_PROXY=1 where a proxy holds the key)
//
// Steps, in order: images (9 credits each: nano-banana-pro, which keeps fine detail; the account refuses nano-banana-2), models (30: image
// to 3D at the row's faces, 4k maps for a hero, 2k for the rest), fetch
// (free: the raw model into lab/, then the three cuts into the site), sheet
// (free: the concept picture and two views of the model side by side,
// lab/meshy/citadel/<name>-gate.jpg, for judging by eye). With no names, a
// step runs on every model of M4's stretch (STRETCH). Each task's id is kept
// in scripts/meshy-citadel-tasks.json as soon as it is asked for, so a step
// run again never pays twice: delete a name's entry (or only its `model`) to
// make it again. The key comes from the environment and is never printed.
// No prompt names a film, a show, a studio or a character.

import sharp from 'sharp';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELS } from '../src/components/avengers/manifest.js';
import { ASKS, parseAsks } from './mv-asks.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REVIEW = join(ROOT, 'lab', 'meshy', 'citadel'); // concept pictures, thumbnails, raw models, sheets (git ignores lab/)
const TASKS = join(ROOT, 'scripts', 'meshy-citadel-tasks.json');
const API = 'https://api.meshy.ai/openapi';

// The models lane M4 builds with: the shelf, the causeway, the front, the
// asteroid's rocks, the sentinels, the doors and the hall. (The lift is M5's.)
export const STRETCH = Object.freeze([
  'mv-shelf', 'mv-stair-run', 'mv-stair-landing', 'mv-crown-centre', 'mv-crown-west', 'mv-crown-east', 'mv-crown-tower',
  'mv-rock-a', 'mv-rock-b', 'mv-rock-c', 'mv-rock-d', 'mv-rock-e', 'mv-rock-f',
  'mv-sentinel-left', 'mv-sentinel-right', 'mv-sentinel-fallen',
  'mv-door-left', 'mv-door-right', 'mv-hall-bay', 'mv-hall-column', 'mv-dial', 'mv-pendulum',
]);

// Meshy's picture model reads longer words well, so where the desktop's
// words were cut down to keep its picture model from drawing a whole
// building, the subject can be said whole here. A name not in this list
// uses its ask's prompt (WHOLE, below, for words that drop the look). MIRROR makes a model from another's concept picture
// turned left to right, so a pair (the doors' two leaves) is one design.
export const MESHY = {
  // ("a rounded mass" drew a ball)
  'mv-rock-f': 'a broad, low, irregular mass of weathered rock, twice as wide as it is tall, lumpy and asymmetric with deep cracks, pits and a few sharp broken edges, flattish on top',
  // ("faceted faces" drew a twisted classical column)
  'mv-hall-column': 'a single tall Gothic column, its shaft built of many narrow flat faceted faces like a cut crystal, each ring of facets turned a little from the ring below so the shaft seems to twist, a broad stepped octagonal base, a flared Gothic capital of pointed leaf carving, thin gold lines inlaid along the edges of the facets',
};
// WHOLE: words that stand alone, with no look after them, where the look's
// "made of black stone, gold and aged brass" drew over what the thing is (a
// globe came back black with gold tracery, the loose pages a stone book).
export const WHOLE = {
  'mv-curio-e': 'a neat stack of old loose sheets of paper, yellowed and soft at their worn edges, tied crosswise with a dark brown ribbon in a bow, faint ruled lines and no writing on them, paper only and not a book, no cover',
  'mv-clock-globe-here': 'a small glossy sphere painted as the planet Earth seen from space, deep blue oceans, green and brown continents, swirls of white cloud, the sphere alone with nothing fixed to it, no stand, no ring, no gold',
  'mv-clock-globe-other': 'a small glossy sphere painted as an Earth-like planet that is not Earth, its continents in unfamiliar shapes, deep teal oceans, golden-brown land, faint wisps of white cloud, the sphere alone with nothing fixed to it, no stand, no ring',
  'mv-clock-arm-a': 'a long gently curved arm of polished gilded brass filigree, a round hub ring at one end and at the other end an empty open cup of brass petals, nothing in the cup, spotless and polished, fine Gothic Revival detail',
};
export const MIRROR = { 'mv-door-left': 'mv-door-right' };

// How the picture is framed for image to 3D: one object, nothing round it.
const SHOT = 'A single isolated 3D object, the whole of it in frame, three-quarter view from slightly above, centred on a plain flat white background, soft even studio light, no ground, no shadow, no people, no text.';

const models = Object.fromEntries(MODELS.map((m) => [m.name, m]));
export function inputsFor(name, md = readFileSync(join(ROOT, ASKS), 'utf8')) {
  const model = models[name];
  if (!model) throw new Error(`${name} is not a row of src/components/avengers/manifest.js`);
  const { looks, asks } = parseAsks(md);
  const ask = asks[name];
  if (!ask) throw new Error(`${name} has no ask in ${ASKS}`);
  const look = looks[ask.look];
  if (!look) throw new Error(`${name}: no look called “${ask.look}”`);
  const subject = MESHY[name] ?? ask.prompt;
  const prompt = WHOLE[name] ? `${WHOLE[name]}. ${SHOT}` : `${subject}, ${look}. ${SHOT}`;
  return {
    name,
    what: ask.what ?? model.what,
    prompt,
    faces: model.faces,
    texture: model.hero ? '4k' : '2k',
    top: { faces: model.faces, tex: model.hero ? 4096 : 2048 },
  };
}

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
}
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
const dataUri = (buf) => `data:image/png;base64,${buf.toString('base64')}`;

const steps = {
  async images(names, s) {
    for (const [n, from] of Object.entries(MIRROR)) {
      if (!names.includes(n) || !existsSync(join(REVIEW, `${from}.png`))) continue;
      await sharp(join(REVIEW, `${from}.png`)).flop().png().toFile(join(REVIEW, `${n}.png`));
      console.log(`image    ${n.padEnd(19)} ${from}'s, mirrored`);
    }
    names = names.filter((n) => !MIRROR[n]);
    for (const n of names) {
      s[n] ??= {};
      if (!s[n].image) {
        const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: inputsFor(n).prompt });
        s[n].image = result;
        await save(s);
      }
    }
    for (const n of names) {
      try {
        const t = await wait('/v1/text-to-image', s[n].image, `${n} image`);
        await download(t.image_urls[0], join(REVIEW, `${n}.png`));
        console.log(`image    ${n.padEnd(19)} ${t.consumed_credits ?? '?'} credits`);
      } catch (e) {
        console.log(`image    ${n.padEnd(19)} ${e.message}`);
      }
    }
  },
  async models(names, s) {
    const { balance } = await api('GET', '/v1/balance');
    const todo = names.filter((n) => !s[n]?.model);
    console.log(`models: ${todo.length} to make (${todo.length * 30} credits), balance ${balance}`);
    if (todo.length * 30 > balance) throw new Error('not enough credits');
    for (const n of todo) {
      const file = join(REVIEW, `${n}.png`);
      if (!existsSync(file)) throw new Error(`${n}: no concept picture yet (images ${n})`);
      const a = inputsFor(n);
      const { result } = await api('POST', '/v1/image-to-3d', {
        image_url: dataUri(await readFile(file)),
        ai_model: 'latest',
        should_texture: true,
        enable_pbr: true,
        should_remesh: true,
        topology: 'triangle',
        target_polycount: Math.min(300000, a.faces),
        texture_resolution: a.texture,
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
        console.log(`model    ${n.padEnd(19)} ${t.consumed_credits ?? '?'} credits`);
      } catch (e) {
        console.log(`model    ${n.padEnd(19)} ${e.message}`);
      }
    }
  },
  async fetch(names, s) {
    const { publish } = await import('./gen3d/web.mjs');
    for (const n of names) {
      const id = s[n]?.model;
      if (!id) throw new Error(`${n}: no model asked yet`);
      const t = await wait('/v1/image-to-3d', id, `${n} model`);
      const raw = join(REVIEW, 'raw', `${n}.glb`);
      if (!existsSync(raw)) await download(t.model_urls.glb, raw);
      const a = inputsFor(n);
      const credit = { source: 'https://www.meshy.ai', id, name: `${a.what}, generated for this site with Meshy AI, its cuts by the site's pipeline (scripts/meshy-citadel.mjs, scripts/gen3d)`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner' };
      // (a cut its seams hold over budget is cut again across them: only a
      // cut that came out over is changed, and the light one is the one seen far off)
      const r = await publish(raw, n, { what: a.what, top: a.top, credit }).catch((e) => {
        if (!/over the budget/.test(e.message)) throw e;
        console.log(`fetch    ${n.padEnd(19)} ${e.message}: cut again across its seams`);
        return publish(raw, n, { what: a.what, top: a.top, credit, acrossSeams: true });
      });
      for (const [tier, c] of Object.entries(r.cuts)) console.log(`fetch    ${n.padEnd(19)} ${tier}: ${Math.round(c.before)} → ${Math.round(c.after)} triangles, ${(c.bytes / 1024).toFixed(0)} KB`);
    }
  },
  async sheet(names) {
    const { shoot } = await import('./glb-shot.mjs');
    for (const n of names) {
      const tile = (buf) => sharp(buf).resize(640, 480, { fit: 'contain', background: '#202020' }).jpeg().toBuffer();
      const tiles = [];
      if (existsSync(join(REVIEW, `${n}.png`))) tiles.push(await tile(await readFile(join(REVIEW, `${n}.png`))));
      const file = join(ROOT, 'public', 'models', 'gen3d', `${n}.glb`);
      for (const view of await shoot(file, ['three', 'close'])) tiles.push(await tile(view));
      const out = join(REVIEW, `${n}-gate.jpg`);
      await sharp({ create: { width: 640 * tiles.length, height: 480, channels: 3, background: '#111' } })
        .composite(tiles.map((input, i) => ({ input, left: i * 640, top: 0 })))
        .jpeg({ quality: 85 })
        .toFile(out);
      console.log(`sheet    ${n.padEnd(19)} ${out}`);
    }
  },
};

async function main() {
  const [step, ...only] = process.argv.slice(2);
  if (!steps[step]) throw new Error(`steps: ${Object.keys(steps).join(', ')}`);
  if (!key && !process.env.MESHY_VIA_PROXY && (step === 'images' || step === 'models')) throw new Error('MESHY_API_KEY is not set (or MESHY_VIA_PROXY=1)');
  const names = only.length ? only : [...STRETCH];
  for (const n of names) inputsFor(n);
  await steps[step](names, await load());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
