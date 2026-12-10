// Makes C-137's couriers with Meshy (meshy.ai, the site owner's account):
// three original designs for the town's errands (lane R4 of
// docs/superpowers/plans/2026-12-09-rm-feel-and-depth.md), shared with the
// Citadel's and the planets' traders after. A concept image each, then a
// textured model from it; the moth, who walks, is rigged with walk and idle
// clips into public/games/meshy/ (compressed as the other Meshy figures are);
// the wheel and the crate roll, so they stay static and are cut for the web
// by scripts/gen3d/web.mjs into public/models/gen3d/ (its three cuts and
// its credit). Every prompt describes only its own design.
//
//   node --env-file=.env.local scripts/meshy-couriers.mjs <step> [name …]
//
// Steps, in order: images (9 credits each), models (30), rig (5, the moth),
// anim (an idle clip, 3), fetch (free: download, compress, credit), balance.
// Task ids are kept in scripts/meshy-couriers-tasks.json, so a step run again
// never pays twice. scripts/rm-models.json claims the names (push that
// before any paid step); fetch marks them done. MESHY_API_KEY comes from
// .env.local (git ignores it); it is never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// (glTF-Transform's own sharp: two libvips in one process break textures on Windows)
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('ndarray-pixels'))('sharp');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'games', 'meshy');
const REVIEW = join(ROOT, 'lab', 'meshy', 'couriers'); // concepts and raw models, for judging (not shipped)
const TASKS = join(ROOT, 'scripts', 'meshy-couriers-tasks.json');
const LEDGER = join(ROOT, 'scripts', 'rm-models.json');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');
const API = 'https://api.meshy.ai/openapi';

const STYLE = 'A flat-coloured cartoon look: cel colours with one step of shade, clean thick black outlines, simple rounded shapes, bright colours. Plain white background, no text, no shadow.';
const BODY = 'Full body, front view, standing straight in an A-pose with the arms held a little away from the body, empty hands.';
const PROP = 'The whole figure in frame, three-quarter front view, centred.';

export const COURIERS = {
  'courier-wheel': {
    what: 'a one-wheeled parcel courier',
    prompt: `An original cartoon alien delivery courier: a round, plump teal creature the size of a large beach ball, balanced on one wide black rubber wheel under its body, four short stubby arms hugging a stack of brown paper parcels tied with string, a small round brass hatch with rivets on its belly, two big friendly eyes on short bendy stalks on top, a wide happy mouth, a little red courier flag on a thin pole sticking up from its back. ${PROP}`,
  },
  'courier-moth': {
    rig: true,
    height: 1.9,
    what: 'a moth-like postal courier',
    prompt: `An original cartoon alien postal courier: a tall slender moth-like person standing upright on two legs, soft fuzzy amber-orange fur, big round black eyes, two long feathery antennae, large amber wings with brown eye-spots folded close down the back like a cloak, a peaked navy postal cap with a small gold badge, a brown leather satchel on a strap across the chest, a short navy waistcoat, three-fingered grey gloves, slim legs with dark boots. ${BODY}`,
  },
  'courier-crate': {
    what: 'a crate-bodied courier robot on treads',
    prompt: `An original cartoon courier robot: a stocky boxy robot whose body is a wooden-look shipping crate with metal corner brackets, rolling on two short rubber caterpillar treads, a round lamp for a head on a short neck with one big glowing yellow lens, one arm ending in a big rubber stamp and the other in a gripper, a small ticket printer slot on its chest with a paper ticket sticking out, painted mustard yellow and grey. ${PROP}`,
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
const json = async (f, d = {}) => (existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : d);
const put = (f, v) => writeFile(f, `${JSON.stringify(v, null, 2)}\n`);
const tasks = await json(TASKS);
const save = () => put(TASKS, tasks);

async function mark(names, status) {
  const ledger = await json(LEDGER);
  for (const n of names) ledger[n] = { status, by: 'cloud' };
  await put(LEDGER, ledger);
}

let io = null;
async function squeeze(from, to, { tex = 0, clip = false } = {}) {
  if (!io) {
    await MeshoptEncoder.ready;
    await MeshoptDecoder.ready;
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  }
  const doc = await io.read(from);
  const root = doc.getRoot();
  if (clip) {
    for (const node of root.listNodes()) {
      node.setMesh(null);
      node.setSkin(null);
    }
    for (const m of root.listMeshes()) m.dispose();
    for (const m of root.listMaterials()) m.dispose();
    for (const t of root.listTextures()) t.dispose();
  }
  await doc.transform(dedup(), prune(), resample(), ...(tex ? [textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex] })] : []), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await mkdir(dirname(to), { recursive: true });
  await io.write(to, doc);
}

const meshyCredit = (n, a, s) => ({ source: 'https://www.meshy.ai', id: s.model, name: `${n}, ${a.what}, an original design generated for this site with Meshy AI`, authors: ['Tilak Patel, with Meshy AI'], license: 'Meshy paid-plan output, owned by the site owner' });

const steps = {
  async images(names) {
    await mark(names, 'meshy');
    for (const n of names) {
      const a = COURIERS[n];
      tasks[n] ??= {};
      if (!tasks[n].image) {
        const { result } = await api('POST', '/v1/text-to-image', { ai_model: 'nano-banana-pro', prompt: `${a.prompt} ${STYLE}`, ...(a.rig ? { pose_mode: 'a-pose' } : {}) });
        tasks[n].image = result;
        await save();
      }
      const t = await wait('/v1/text-to-image', tasks[n].image, `${n} image`);
      await download(t.image_urls[0], join(REVIEW, `${n}.png`));
      console.log(`image    ${n.padEnd(14)} ${t.consumed_credits ?? '?'} credits`);
    }
  },
  async models(names) {
    for (const n of names) {
      const a = COURIERS[n];
      if (!tasks[n]?.image) throw new Error(`${n}: no image yet`);
      if (!tasks[n].model) {
        const { result } = await api('POST', '/v1/image-to-3d', {
          input_task_id: tasks[n].image,
          ai_model: 'latest',
          should_texture: true,
          enable_pbr: false,
          should_remesh: true,
          topology: 'triangle',
          target_polycount: 30000,
          texture_resolution: '2k',
          ...(a.rig ? { pose_mode: 'a-pose' } : {}),
          target_formats: ['glb'],
          enable_thumbnail: true,
        });
        tasks[n].model = result;
        await save();
      }
      const t = await wait('/v1/image-to-3d', tasks[n].model, `${n} model`);
      await download(t.model_urls.glb, join(REVIEW, `${n}-model.glb`));
      console.log(`model    ${n.padEnd(14)} ${t.consumed_credits ?? '?'} credits`);
    }
  },
  async rig(names) {
    for (const n of names.filter((x) => COURIERS[x].rig)) {
      if (!tasks[n]?.model) throw new Error(`${n}: no model yet`);
      if (!tasks[n].rig) {
        const { result } = await api('POST', '/v1/rigging', { input_task_id: tasks[n].model, height_meters: COURIERS[n].height });
        tasks[n].rig = result;
        await save();
      }
      const t = await wait('/v1/rigging', tasks[n].rig, `${n} rig`);
      console.log(`rig      ${n.padEnd(14)} ${t.consumed_credits ?? '?'} credits`);
    }
  },
  async anim(names) {
    for (const n of names.filter((x) => COURIERS[x].rig)) {
      if (!tasks[n]?.rig) throw new Error(`${n}: rig first`);
      if (!tasks[n].idle) {
        const { result } = await api('POST', '/v1/animations', { rig_task_id: tasks[n].rig, action_id: 0, post_process: { operation_type: 'extract_armature' } });
        tasks[n].idle = result;
        await save();
      }
      const t = await wait('/v1/animations', tasks[n].idle, `${n} idle`);
      console.log(`anim     ${n.padEnd(14)} ${t.consumed_credits ?? '?'} credits`);
    }
  },
  async fetch(names) {
    const credited = {}; // (the moth's; web.mjs writes the others' itself, so the file's read fresh at the end)
    const done = [];
    for (const n of names) {
      const a = COURIERS[n];
      const s = tasks[n] ?? {};
      if (a.rig) {
        if (!s.rig || !s.idle) {
          console.error(`! ${n}: rig and anim first`);
          continue;
        }
        const r = (await api('GET', `/v1/rigging/${s.rig}`)).result;
        const idle = (await api('GET', `/v1/animations/${s.idle}`)).result;
        for (const [url, file, tex, clip] of [
          [r.rigged_character_glb_url, `${n}.glb`, 1024, false],
          [r.basic_animations.walking_armature_glb_url, `${n}-walk.glb`, 0, true],
          [idle.animation_glb_url, `${n}-idle.glb`, 0, true],
        ]) {
          const raw = join(REVIEW, 'raw', file);
          if (!existsSync(raw)) await download(url, raw);
          await squeeze(raw, join(OUT, file), { tex, clip });
        }
        credited[`meshy/${n}`] = meshyCredit(n, a, s);
      } else {
        if (!s.model) {
          console.error(`! ${n}: no model yet`);
          continue;
        }
        const raw = join(REVIEW, `${n}-model.glb`);
        if (!existsSync(raw)) await download((await api('GET', `/v1/image-to-3d/${s.model}`)).model_urls.glb, raw);
        // (web.mjs cuts it, three ways, and credits it)
        execFileSync(process.execPath, [join(ROOT, 'scripts', 'gen3d', 'web.mjs'), raw, n, '--what', a.what], { stdio: 'inherit' });
        // (web.mjs credits its own generator; these are Meshy's, cut by web.mjs,
        // which gen3d.test.mjs holds every model in public/models/gen3d/ to saying)
        const credit = meshyCredit(n, a, s);
        credited[`gen3d/${n}`] = { ...credit, name: `${credit.name} (scripts/meshy-couriers.mjs), cut for the web by scripts/gen3d/web.mjs` };
      }
      done.push(n);
      console.log(`fetch    ${n}`);
    }
    if (Object.keys(credited).length) await put(CREDITS, { ...(await json(CREDITS)), ...credited });
    if (done.length) await mark(done, 'done');
  },
  async balance() {
    const { balance } = await api('GET', '/v1/balance');
    console.log(`balance  ${balance} credits`);
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [step, ...rest] = process.argv.slice(2);
  if (!steps[step]) throw new Error(`a step: ${Object.keys(steps).join(', ')}`);
  if (step !== 'balance' && !key) throw new Error('MESHY_API_KEY is not set (.env.local)');
  const names = rest.length ? rest : Object.keys(COURIERS);
  for (const n of names) if (!COURIERS[n]) throw new Error(`no courier ${n}`);
  await steps[step](names);
  if (step !== 'balance') await steps.balance().catch(() => {});
}
