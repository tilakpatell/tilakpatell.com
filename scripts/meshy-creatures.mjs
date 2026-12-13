// The universe map's creatures (and the Infinity Stones' cut gem), made with
// Meshy (meshy.ai, the site owner's account) in place of the shapes built in
// code that stood for them: the
// purrgil (a migration's and a Star Wars crew's pod, leviathans.js), the
// lantern jellies of a bloom, and three kinds of the Expanse's own wildlife
// that its herds and swarms now are (universe/events/species.js): rime rays,
// stone grazers and ember skitters.
//
// Made from words in one call on Meshy's game-asset model (Smart Topology,
// `meshy-t2.5`) at a triangle budget each, the mesh alone (5 credits): a
// creature is drawn by the dozen as an instanced mesh, and the map paints
// it in its species' colours (universe/creatureLook.js), dark above and pale
// below, as a sea animal is. One with a `texture` prompt is then textured
// by Retexture (10 credits, meshy-7, 2K PBR), for one flown right up to
// where a painted surface is worth its bytes. The result goes to
// public/models/universe/props/<name>.glb, centred, a metre along its
// longest side (the map fits each to what it stands in for:
// universe/meshyProps.js), its maps WebP at `tex`, meshopt-compressed.
//
//   node scripts/meshy-creatures.mjs <step> [name …]
//
// Steps, in order: mesh (5 credits each), texture (10 each, only those with
// `texture`), fetch (free: the result into the site), look (free: prints
// each file's size, triangles and bounds). Each task's id is kept in
// scripts/meshy-creatures-tasks.json, so a step run again never pays twice
// (delete a name's entry to make it again); a job Meshy fails or lets expire
// is made again on its own, twice at most (`again`). MESHY_API_KEY comes from the
// environment and is never printed. Prompts name no film or show (Meshy
// turns the names down).

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, getBounds, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'meshy-creatures-tasks.json');
const RAW = join(ROOT, 'lab', 'meshy', 'creatures');
const API = 'https://api.meshy.ai/openapi/v2';

const POSE = 'A single creature, the whole body in frame, no base, no ground, no rider, no text.';

// name → { prompt, tris: the triangle budget, texture?: Retexture's prompt, tex: its maps' size }
export const CREATURES = {
  // (asked first as a whale with tentacles, it came back a plain whale, its
  // tentacles taken for flippers: asked again with no flippers and the
  // tentacles each as long as the body)
  purrgil: {
    prompt: `A huge alien space creature with no flippers and no fins on its sides: a long smooth rounded body like a whale shark's, a broad rounded head with a short blunt snout and small eyes set wide, and four long thick sinuous tentacles, each as long as its body, hanging from its belly and trailing back below and behind it, a broad pair of horizontal tail flukes at the end of a tapering tail. Swimming pose, the tentacles streaming back. ${POSE}`,
    tris: 3500,
  },
  jelly: {
    prompt: `A glowing space jellyfish: a smooth bell-shaped dome with eight faint radial ridges and a frilled scalloped rim, a cluster of short frilly oral arms hanging from the middle beneath, and twelve long thin tentacles hanging straight down below it. ${POSE}`,
    tris: 1200,
  },
  ray: {
    prompt: `A graceful alien manta ray that glides through space: a broad flat diamond-shaped body with wide swept pointed wing fins, two curled horn-like fins at the front of its head, a long thin whip-like tail, a gently ridged back. Gliding pose, wings spread flat. ${POSE}`,
    tris: 2000,
  },
  grazer: {
    prompt: `An alien space creature that grazes on asteroids: a squat heavy armoured body like a giant woodlouse or tardigrade, covered in thick overlapping rocky armour plates with jagged crystal growths between them, six short stubby clawed legs underneath, a blunt rounded head with a wide grinding mouth and small deep-set eyes. ${POSE}`,
    tris: 3000,
    texture:
      'Rough weathered stone-grey and rust-brown rocky armour plates dusted with pale mineral grit, small violet crystals growing in the seams between the plates, dark leathery grey skin on the legs and belly, small glowing amber eyes. Realistic, physically based materials.',
    tex: 1024,
  },
  // the Infinity Stones round Earth-616 (infinityStones.js, props.js's glowingGems): one cut
  // stone, the shape alone, each of the six lit in its own colour by the map's glowing material
  gem: {
    prompt: 'A single large cut gemstone: an oval brilliant cut with a flat table on top, many sharp crisp triangular and kite-shaped facets on the crown, a girdle, and a deep faceted pavilion tapering to a point beneath. Clear and smooth, no setting, no ring, no base, no text.',
    tris: 1500,
  },
  skitter: {
    prompt: `A small alien flying insect creature: a slim segmented body like a dragonfly crossed with a moth, two pairs of broad veined wings spread wide, long thin curved antennae, a bulbous tail tip. Wings spread, seen from above at an angle. ${POSE}`,
    tris: 700,
  },
};

const key = process.env.MESHY_API_KEY;
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, body) {
  const r = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
async function wait(id, label) {
  for (let i = 0; ; i++) {
    const t = await api('GET', `/tasks/${id}`);
    if (t.status === 'SUCCEEDED') return t;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(t.status)) throw new Error(`${label}: ${t.status} ${t.task_error?.message ?? ''}`);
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
// (a job Meshy failed or let expire is made again, up to RETRIES times, its new id kept, so a
// run left going finishes on its own: a failure Meshy charges nothing for)
const RETRIES = 2;
async function again(n, s, kind, make, label) {
  for (let tries = 0; ; tries++) {
    try {
      return await wait(s[n][kind], label);
    } catch (e) {
      if (tries >= RETRIES || !/FAILED|EXPIRED|CANCELED/.test(String(e.message))) throw e;
      console.log(`  ${e.message.trim()}, made again`);
      s[n] = { ...s[n], [kind]: await make() };
      await save(s);
    }
  }
}
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);
const balance = async () => (await api('GET', '/balance')).balance;

let io = null;
async function getIO() {
  if (!io) {
    await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  }
  return io;
}
const trianglesOf = (root) => {
  let count = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) count += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return count;
};

// For the web: flattened, centred, a metre along its longest side, held to
// its budget, its maps (where it has any) WebP at `tex`, meshopt
async function squeeze(from, to, a) {
  const io = await getIO();
  const doc = await io.read(from);
  const root = doc.getRoot();
  for (const anim of root.listAnimations()) anim.dispose();
  await doc.transform(flatten(), weld());
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const b = getBounds(scene);
  const size = b.max.map((v, i) => v - b.min[i]);
  const k = 1 / Math.max(...size);
  const centre = doc.createNode('centred').setScale([k, k, k]).setTranslation(b.min.map((v, i) => -((v + b.max[i]) / 2) * k));
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    centre.addChild(child);
  }
  scene.addChild(centre);
  for (const error of [0.001, 0.005, 0.02]) {
    const count = trianglesOf(root);
    if (count <= a.tris * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: a.tris / count, error }));
  }
  await doc.transform(dedup(), prune());
  const maps = root.listTextures().length
    ? [
        textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor|emissive/, resize: [a.tex ?? 1024, a.tex ?? 1024], quality: 84 }),
        textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal|occlusion|metallicRoughness/, resize: [(a.tex ?? 1024) / 2, (a.tex ?? 1024) / 2], quality: 80 }),
      ]
    : [];
  await doc.transform(...maps, meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
  return { tris: trianglesOf(root), size: size.map((v) => +(v * k).toFixed(3)) };
}

const fileOf = (n) => join(ROOT, 'public', 'models', 'universe', 'props', `${n}.glb`);

const STEPS = {
  async mesh(names, s) {
    const todo = names.filter((n) => !s[n]?.mesh);
    const have = await balance();
    console.log(`mesh: ${todo.length} to make (${todo.length * 5} credits), balance ${have}`);
    if (todo.length * 5 > have) throw new Error('not enough credits');
    const make = async (n) => {
      const a = CREATURES[n];
      const t = await api('POST', '/text-to-3d', { prompt: a.prompt, ai_model: 'meshy-t2.5', target_polycount: a.tris, should_texture: false, target_formats: ['glb'] });
      return t.id ?? t.result;
    };
    for (const n of todo) {
      s[n] = { ...s[n], mesh: await make(n) };
      await save(s);
      console.log(`mesh     ${n.padEnd(8)} ${s[n].mesh}`);
    }
    for (const n of names) {
      const t = await again(n, s, 'mesh', () => make(n), `${n} mesh`);
      console.log(`mesh     ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits`);
      if (t.thumbnail_url ?? t.output?.thumbnail_url) await download(t.thumbnail_url ?? t.output.thumbnail_url, join(RAW, `${n}-mesh.png`));
    }
  },
  async texture(names, s) {
    const todo = names.filter((n) => CREATURES[n].texture && !s[n]?.texture);
    const have = await balance();
    console.log(`texture: ${todo.length} to make (${todo.length * 10} credits), balance ${have}`);
    if (todo.length * 10 > have) throw new Error('not enough credits');
    const make = async (n) => {
      if (!s[n]?.mesh) throw new Error(`${n}: no mesh yet`);
      const t = await api('POST', '/retexture', { input_task_id: s[n].mesh, texture_model: 'meshy-7', texture_prompt: CREATURES[n].texture, enable_pbr: true, texture_resolution: '2k', target_formats: ['glb'] });
      return t.id ?? t.result;
    };
    for (const n of todo) {
      s[n] = { ...s[n], texture: await make(n) };
      await save(s);
      console.log(`texture  ${n.padEnd(8)} ${s[n].texture}`);
    }
    for (const n of names.filter((x) => s[x]?.texture)) {
      const t = await again(n, s, 'texture', () => make(n), `${n} texture`);
      console.log(`texture  ${n.padEnd(8)} ${t.consumed_credits ?? '?'} credits`);
    }
  },
  async fetch(names, s) {
    for (const n of names) {
      const id = s[n]?.texture ?? s[n]?.mesh;
      if (!id) throw new Error(`${n}: nothing made yet`);
      const t = await wait(id, n);
      const url = t.output?.model_urls?.glb ?? t.model_urls?.glb;
      const raw = join(RAW, `${n}.glb`);
      await download(url, raw);
      const r = await squeeze(raw, fileOf(n), CREATURES[n]);
      const { size } = await stat(fileOf(n));
      console.log(`fetch    ${n.padEnd(8)} ${r.tris} tris, ${(size / 1024).toFixed(0)} KB, ${r.size.join(' × ')}`);
    }
  },
  async look(names) {
    const io = await getIO();
    for (const n of names) {
      if (!existsSync(fileOf(n))) continue;
      const doc = await io.read(fileOf(n));
      const b = getBounds(doc.getRoot().listScenes()[0]);
      const { size } = await stat(fileOf(n));
      console.log(`${n.padEnd(8)} ${trianglesOf(doc.getRoot())} tris, ${(size / 1024).toFixed(0)} KB, ${b.min.map((v, i) => (b.max[i] - v).toFixed(2)).join(' × ')}, maps ${doc.getRoot().listTextures().length}`);
    }
  },
};

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const [step, ...rest] = process.argv.slice(2);
  if (!STEPS[step]) throw new Error(`step: one of ${Object.keys(STEPS).join(', ')}`);
  if (!key && step !== 'look') throw new Error('MESHY_API_KEY is not set');
  const names = rest.length ? rest : Object.keys(CREATURES);
  for (const n of names) if (!CREATURES[n]) throw new Error(`no creature ${n}`);
  await STEPS[step](names, await load());
}
