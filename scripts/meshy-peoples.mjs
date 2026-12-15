// The generated universe's own peoples (the living cast's lane D: docs/
// superpowers/HANDOFF-living-cast.md), a body and a ship each, made with
// Meshy (meshy.ai, the site owner's account), as the owner asked: "quality
// of different aliens use meshy and other things to help and asset packs".
// Five body plans (the design's "What they look like"), keyed by plan until
// the cast names its peoples (src/lib/npc/peoples.js says which people has
// which plan and which ship):
//
//   biped      a grunt, rigged by Meshy on its 24-bone skeleton (the one the
//              clip library in public/games/meshy/ plays), and its heavy:
//              the same body, bigger bones (lib/three/castLook) and the
//              armour pieces below, fitted onto its bones here
//   quadruped  a four-legged hunter, rigged by Meshy as a quadruped after a
//              rig check, with the library's wolf clips
//   floater    a mesh alone; a shader moves it, as the lantern jellies swim
//   swarm      one small mesh, instanced; a shader moves it
//   serpent    a mesh with a chain of bones made here (Meshy rigs no body
//              that isn't two- or four-legged): code swims it
//
// Every model is made ahead and committed (nothing is fetched at runtime),
// into public/models/universe/peoples/, under 1.5 MB, WebP and meshopt
// (scripts/gen3d/web.mjs's webReady), each body and ship with a tint mask:
// its texture's three main colours found (castMask) and each vertex's
// nearest kept as `_CASTMASK` (three reads `_castmask`), which the variation
// module recolours per person. Credited in public/games/credits.json.
//
//   node scripts/meshy-peoples.mjs <step> [plan …]
//   steps, in order: balance (free), body, ship, pieces (biped), remesh (the
//   rigged two, under Meshy's rigging limit), check (1 credit, the rig check), rig, clips (quadruped), fetch (free: the
//   results into the site), look (free: each file's size and triangles)
//
// Meshy's v2 routes throughout (v1's stop on 15 March 2027, `mode` with
// them; `meshy-7` stops making shapes on 31 December 2026 and stays a
// texture model). Each task's id is kept in scripts/meshy-peoples-tasks.json
// with the balance the lane started from (`_start`), so a step run again
// never pays twice, and no step starts that would take the lane past its
// BUDGET (600 credits, the owner's). MESHY_API_KEY comes from the
// environment and is never printed. Prompts name no film or game.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seeded } from '../src/lib/seeded.js';
import { credits, modelBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'meshy-peoples-tasks.json');
const RAW = join(ROOT, 'lab', 'meshy', 'peoples');
export const OUT = join(ROOT, 'public', 'models', 'universe', 'peoples');
const API = 'https://api.meshy.ai/openapi/v2';
export const BUDGET = 600;
export const MAX_BYTES = 1.5 * 1024 * 1024;

const ALONE = 'One creature, the whole body in frame, no base, no ground, no rider, no weapon, no text.';
const CRAFT = 'One spacecraft alone, the whole craft in frame, no base, no stand, no pilot figure, no text, no logos.';
const PIECE = 'The armour piece on its own, no body, no head, no mannequin, no stand, no text.';

// plan → { rig: 'biped' | 'quadruped' | 'chain' | null, tris, tex,
//   height (m, rigged) | length (m, its longest side), prompt, texture,
//   pieces?: { name: { bone, bones?, pad, prompt } }, clips?: { name: action id }, bones?: chain joints }
export const PLANS = {
  biped: {
    rig: 'biped',
    tris: 14000,
    tex: 1024,
    height: 1.95,
    prompt: `A stocky alien soldier standing in an A-pose, arms held out from its sides: thick grey-green leathery skin with hard ridged plates over the shoulders, forearms and shins, a broad low head with a heavy bony brow crest and four small deep-set amber eyes, a wide jaw with two short lower tusks, a thick neck, three thick fingers and a thumb on each hand, sturdy legs with broad two-toed feet. It wears a plain sleeveless harness of dark brown leather straps crossing its chest, a wide belt with pouches and a short cloth kilt. ${ALONE}`,
    texture: 'Mottled grey-green leathery alien skin, paler on the belly and throat, darker bony plates, dark brown worn leather straps, a dull ochre cloth kilt, amber eyes. Realistic, physically based materials.',
    // the heavy's armour, each fitted over the body's vertices that follow its bone (fitPiece)
    pieces: {
      helm: { bone: 'Head', bones: ['Head', 'head_end', 'headfront'], pad: 1.12, prompt: `A heavy alien war helmet: a rounded dome of thick dark gunmetal plate with a raised central crest, a deep brow guard and two short swept-back horns, open at the face and underneath. ${PIECE}` },
      'pauldron.left': { bone: 'LeftArm', bones: ['LeftShoulder', 'LeftArm'], pad: 1.25, prompt: `One heavy curved shoulder guard of thick overlapping dark gunmetal plates with riveted edges and a raised ridge, hollow underneath. ${PIECE}` },
      'pauldron.right': { bone: 'RightArm', bones: ['RightShoulder', 'RightArm'], pad: 1.25, from: 'pauldron.left', mirror: true },
      plate: { bone: 'Spine01', bones: ['Spine02', 'Spine01', 'Spine'], pad: 1.1, prompt: `A heavy armoured breastplate and backplate joined at the sides, thick dark gunmetal plates over a padded collar, hollow inside, open at the neck, arms and waist. ${PIECE}` },
    },
  },
  quadruped: {
    rig: 'quadruped',
    tris: 12000,
    tex: 1024,
    height: 1.2,
    prompt: `A lean four-legged alien predator the size of a large wolf, standing square on all four legs, side view: a long narrow eyeless head with a split lower jaw and rows of small teeth, a ridge of bony quills along its spine, a deep narrow chest, long slender legs with three-toed clawed feet, a long whip-like tail. ${ALONE}`,
    texture: 'Smooth dark slate-blue hide, paler grey belly, faint glowing teal stripes along its flanks, ivory quills and claws. Realistic, physically based materials.',
    // Meshy's library, its four-legged wolf (GET /v2/animations/library, 2026-12-13)
    clips: { idle: 1251, walk: 1259, run: 1257, alert: 1249, die: 1250, pounce: 1256 },
  },
  floater: {
    rig: null,
    tris: 6000,
    tex: 1024,
    length: 1,
    prompt: `A floating alien creature like a living balloon: a large translucent ribbed gas sac on top, a small soft body hanging beneath it with two thin grasping arms, and a curtain of long thin trailing feelers hanging straight down below. ${ALONE}`,
    texture: 'Pale translucent violet gas sac with darker ribs and glowing pink spots, a soft mauve body, feelers fading to faint glowing cyan at their tips.',
  },
  swarm: {
    rig: null,
    // (its thin wings hold the simplifier at about 4,300: that is the close cut, and `far`, a
    // sloppy cut at the plan's 700, is what a cloud of them draws past arm's length)
    tris: 4400,
    far: 700,
    tex: 512,
    length: 1,
    prompt: `A small alien flying insect drone the size of a hand: a hard glossy beetle-like shell, four short stiff translucent wings spread wide, one large round glowing eye at the front, hooked mandibles, three pairs of short legs tucked under. Wings spread, seen from above at an angle. ${ALONE}`,
    texture: 'Glossy dark bronze shell with an oily green sheen, smoky translucent wings, one glowing red eye, black legs.',
  },
  serpent: {
    rig: 'chain',
    tris: 8000,
    tex: 1024,
    length: 1,
    bones: 14,
    prompt: `A long alien space serpent lying perfectly straight and flat, seen from the side: a long smooth eel-like body of even thickness, a broad flat arrow-shaped head at one end with two pairs of small eyes and frilled gills behind them, a row of short fin spines along its back, a flat paddle tail at the other end. The body straight, not coiled. ${ALONE}`,
    texture: 'Iridescent deep teal scales shading to gold on the belly, dark fin spines with glowing blue edges, pale gold eyes.',
  },
};

// plan → its people's ship family's first ship: a prop, painted per pilot
export const SHIPS = {
  biped: { tris: 6000, tex: 1024, length: 1, prompt: `A heavy blunt alien gunship: a thick wedge-shaped hull of riveted dark armour plates, two stubby side wings each carrying a twin cannon, a small armoured cockpit slit near the front, two large round thrusters at the back. ${CRAFT}`, texture: 'Weathered dark olive-grey armour plates, rust-orange stripes on the wings, scorched gunmetal thrusters, a dim amber cockpit slit.' },
  quadruped: { tris: 5000, tex: 1024, length: 1, prompt: `A lean predatory alien interceptor: a long narrow needle hull like a stretched arrowhead, four thin forward-swept blade fins in an X at the back, a small dark canopy far forward, a cluster of three thin engines. ${CRAFT}`, texture: 'Smooth dark slate-blue hull, thin glowing teal lines along the fins, ivory leading edges, black canopy.' },
  floater: { tris: 5000, tex: 1024, length: 1, prompt: `A slow alien airship-like spacecraft: a large smooth rounded lens-shaped float on top, a small ribbed gondola hanging beneath on thin struts, long thin trailing antennae hanging down below it, soft organic curves. ${CRAFT}`, texture: 'Pale violet translucent-looking float with darker ribs, a mauve gondola, small glowing pink lights, antennae tipped in cyan.' },
  swarm: { tris: 5000, tex: 1024, length: 1, prompt: `An alien hive carrier spacecraft: a rounded segmented hull like a beetle's shell with many hexagonal hatches along its sides, short stiff wing vanes, a single large glowing eye-like sensor at the front. ${CRAFT}`, texture: 'Glossy dark bronze hull with an oily green sheen, hatches edged in black, one glowing red sensor.' },
  serpent: { tris: 5000, tex: 1024, length: 1, prompt: `A long sinuous alien spacecraft shaped like a sea serpent: a long segmented hull of linked rings tapering to a tail fin, a flat arrow-shaped prow with two pairs of small viewports, a row of short fins along its spine. Lying straight. ${CRAFT}`, texture: 'Iridescent deep teal hull plates shading to gold underneath, dark fins with glowing blue edges, pale gold viewports.' },
};

// What a step costs (scripts/lib/meshy-spec.mjs's credits: a model with 4K PBR maps and the 4K
// geometry pass 35), a rig check 1, a rig 5, a library clip 3. (pure)
export function costOf(step, plan) {
  const p = PLANS[plan];
  if (step === 'body' || step === 'ship') return credits();
  if (step === 'pieces') return Object.values(p.pieces ?? {}).filter((x) => !x.from).length * credits();
  if (step === 'check') return p.rig === 'biped' || p.rig === 'quadruped' ? 1 : 0;
  if (step === 'rig') return p.rig === 'biped' || p.rig === 'quadruped' ? 5 : 0;
  if (step === 'clips') return 3 * Object.keys(p.clips ?? {}).length;
  return 0;
}

// Whether a step may start: what the lane has spent (the balance it started
// from less the balance now) and what the step costs stay inside BUDGET,
// and the account can pay. (pure)
export function afford({ start, balance, cost, budget = BUDGET }) {
  const spent = start === undefined ? 0 : Math.max(0, start - balance);
  const left = budget - spent;
  return { ok: cost <= left && cost <= balance, spent, left };
}

// What text-to-3D is asked for a body, a ship and a piece: shape and paint in one call, through the
// floor every Meshy job keeps (scripts/lib/meshy-spec.mjs: meshy-7.5, the mesh as made, PBR maps at
// 4K); the site cuts each to its plan's `tris` and `tex` itself (meshy-peoples-fetch.mjs). (pure)
export const bodyBody = (plan) => {
  const p = PLANS[plan];
  return modelBody({ prompt: p.prompt, texture_prompt: p.texture, ...(p.rig === 'biped' ? { pose_mode: 'a-pose' } : {}) });
};
export const shipBody = (plan) => {
  const s = SHIPS[plan];
  return modelBody({ prompt: s.prompt, texture_prompt: s.texture });
};
export const pieceBody = (plan, name) => {
  const x = PLANS[plan].pieces[name];
  return modelBody({ prompt: x.prompt, texture_prompt: 'Dark gunmetal armour plate, scuffed and dented at the edges, dull rivets.' });
};
// What a body Meshy rigs is remeshed to first: the mesh as made at the 4K geometry pass is millions
// of triangles, and Meshy rigs 380,000 at most (its rig check, 2026-12-15, says remesh to 300,000
// or fewer). The site still cuts the rigged body to its plan's `tris`. (pure)
export const RIG_TRIS = 300000;
export function remeshBody(plan, task) {
  const p = PLANS[plan];
  if (p.rig !== 'biped' && p.rig !== 'quadruped') throw new Error(`${plan} is not rigged by Meshy`);
  return { input_task_id: task, target_polycount: RIG_TRIS, topology: 'triangle', target_formats: ['glb'] };
}
// What the rigger is asked: the biped on `meshyrig`, the 24-bone skeleton the clip library was
// made on (v2's default is another), at its height; a quadruped as one. (pure)
export function rigBody(plan, task) {
  const p = PLANS[plan];
  if (p.rig !== 'biped' && p.rig !== 'quadruped') throw new Error(`${plan} is not rigged by Meshy`);
  return { input_task_id: task, animation_type: p.rig, ...(p.rig === 'biped' ? { skeleton_template: 'meshyrig' } : {}), height_meters: p.height };
}
export const clipsBody = (plan, rig) => (PLANS[plan].clips ? { rig_task_id: rig, action_ids: Object.values(PLANS[plan].clips) } : null);

export const credit = (name) => ({
  source: 'https://www.meshy.ai',
  name: `${name}, one of the generated universe's peoples (the living cast), made for this site with Meshy AI from a description written for it (scripts/meshy-peoples.mjs)`,
  authors: ['Tilak Patel, with Meshy AI'],
  license: 'Meshy paid-plan output, owned by the site owner',
});

// A piece's scale and place that cover a part's box (both { min, max } in the body's space),
// its widest side padded, centred on the part's centre. (pure)
export function fitPiece(part, piece, { pad = 1.1 } = {}) {
  const size = (b) => b.max.map((v, i) => v - b.min[i]);
  const centre = (b) => b.max.map((v, i) => (v + b.min[i]) / 2);
  const scale = (Math.max(...size(part)) * pad) / Math.max(...size(piece));
  const c = centre(part);
  const pc = centre(piece);
  return { scale, offset: c.map((v, i) => v - pc[i] * scale) };
}

// The two joints of an n-joint chain laid evenly from zMin to zMax that a point at z falls
// between, and its weight to each: [joint, joint, weight, weight]. (pure)
export function chainWeights(z, zMin, zMax, n) {
  const f = Math.min(Math.max(((z - zMin) / (zMax - zMin)) * (n - 1), 0), n - 1);
  const a = Math.min(Math.floor(f), n - 1);
  if (a === n - 1) return [a, a, 1, 0];
  const t = f - a;
  return t === 0 ? [a, a + 1, 1, 0] : [a, a + 1, 1 - t, t];
}

// A texture's three main colours (k-means over its texels, seeded so the same texture gives the
// same three), the commonest first; and which of them a colour is nearest. (pure)
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const nearest = (c, centres) => centres.reduce((best, x, i) => (d2(c, x) < d2(c, centres[best]) ? i : best), 0);
export function castMask(texels, { seed = 1, k = 3, rounds = 12 } = {}) {
  const rand = seeded(seed);
  // (k-means++: each next centre far from those chosen)
  const centres = [texels[Math.floor(rand() * texels.length)]];
  while (centres.length < k) {
    const far = texels.map((t) => Math.min(...centres.map((c) => d2(t, c))));
    const sum = far.reduce((a, b) => a + b, 0);
    let r = rand() * sum;
    let i = 0;
    while (i < far.length - 1 && (r -= far[i]) > 0) i++;
    centres.push(texels[sum ? i : centres.length]);
  }
  let count = [];
  for (let round = 0; round < rounds; round++) {
    const sums = centres.map(() => [0, 0, 0]);
    count = centres.map(() => 0);
    for (const t of texels) {
      const j = nearest(t, centres);
      count[j]++;
      for (let c = 0; c < 3; c++) sums[j][c] += t[c];
    }
    for (let j = 0; j < k; j++) if (count[j]) centres[j] = sums[j].map((v) => Math.round(v / count[j]));
  }
  return centres.map((c, j) => [c, count[j]]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

// ── the calls ──

const key = process.env.MESHY_API_KEY;
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, path, data) {
  const r = await fetch(`${API}${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
const idOf = (t) => t.result ?? t.id;
// Meshy's v1 routes (the remesh and the rig check have no v2 ones), and a wait on one of their tasks
async function v1(method, path, data) {
  const r = await fetch(`${API.replace('/v2', '/v1')}${path}`, { method, headers, body: data ? JSON.stringify(data) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}
async function waitAt(path, label) {
  for (let i = 0; ; i++) {
    const task = await v1('GET', path);
    if (task.status === 'SUCCEEDED') return task;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(task.status)) throw new Error(`${label}: ${task.status} ${task.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${task.status} ${task.progress ?? 0}%`);
    await sleep(5000);
  }
}
async function wait(id, label) {
  for (let i = 0; ; i++) {
    const t = await api('GET', `/tasks/${id}`);
    const task = t.result && typeof t.result === 'object' ? t.result : t;
    if (task.status === 'SUCCEEDED') return task;
    if (['FAILED', 'CANCELED', 'EXPIRED'].includes(task.status)) throw new Error(`${label}: ${task.status} ${task.task_error?.message ?? ''}`);
    if (i % 6 === 0) console.log(`  ${label}: ${task.status} ${task.progress ?? 0}%`);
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
const balance = async () => (await api('GET', '/balance')).balance;

// a paid call, made only when the budget allows it; the lane's starting balance written the first time
async function pay(s, cost, label, make) {
  const now = await balance();
  s._start ??= now;
  const a = afford({ start: s._start, balance: now, cost });
  if (!a.ok) throw new Error(`${label}: ${cost} credits would pass the budget (spent ${a.spent} of ${BUDGET}, balance ${now}): stopped`);
  const id = idOf(await make());
  await save(s);
  console.log(`${label.padEnd(24)} asked (${cost} credits; spent ${a.spent} of ${BUDGET} before it)`);
  return id;
}

const STEPS = {
  async balance(_, s) {
    const now = await balance();
    console.log(`balance ${now}${s._start === undefined ? '' : `, started at ${s._start}: spent ${s._start - now} of ${BUDGET}`}`);
  },
  async body(plans, s) {
    for (const n of plans) {
      s[n] ??= {};
      s[n].body ??= await pay(s, costOf('body', n), `${n} body`, () => api('POST', '/text-to-3d', bodyBody(n)));
      await save(s);
    }
    for (const n of plans) await thumb(await wait(s[n].body, `${n} body`), `${n}-body`);
  },
  async ship(plans, s) {
    for (const n of plans) {
      s[n] ??= {};
      s[n].ship ??= await pay(s, costOf('ship', n), `${n} ship`, () => api('POST', '/text-to-3d', shipBody(n)));
      await save(s);
    }
    for (const n of plans) await thumb(await wait(s[n].ship, `${n} ship`), `${n}-ship`);
  },
  async pieces(plans, s) {
    for (const n of plans.filter((x) => PLANS[x].pieces)) {
      s[n].pieces ??= {};
      for (const [name, x] of Object.entries(PLANS[n].pieces)) {
        if (x.from) continue;
        s[n].pieces[name] ??= await pay(s, credits(), `${n} ${name}`, () => api('POST', '/text-to-3d', pieceBody(n, name)));
        await save(s);
      }
      for (const [name, id] of Object.entries(s[n].pieces)) await thumb(await wait(id, `${n} ${name}`), `${n}-${name}`);
    }
  },
  // the remesh (rigged plans only) under Meshy's rigging limit, on its v1 route
  async remesh(plans, s) {
    for (const n of plans.filter((x) => costOf('rig', x))) {
      if (!s[n].remesh) {
        const now = await balance();
        if (!afford({ start: (s._start ??= now), balance: now, cost: 5 }).ok) throw new Error(`${n} remesh: past the budget`);
        s[n].remesh = idOf(await v1('POST', '/remesh', remeshBody(n, s[n].body)));
        await save(s);
        console.log(`${n} remesh asked`);
      }
      await waitAt(`/remesh/${s[n].remesh}`, `${n} remesh`);
    }
  },
  // the rig check (1 credit): whether Meshy reads the remeshed body as the plan it is, before 5 on
  // a rig; a task of its own on the v1 route, waited for
  async check(plans, s) {
    for (const n of plans.filter((x) => costOf('check', x))) {
      if (s[n].checked) continue;
      if (!s[n].remesh) throw new Error(`${n}: remesh it first`);
      const now = await balance();
      if (!afford({ start: (s._start ??= now), balance: now, cost: 1 }).ok) throw new Error(`${n} check: past the budget`);
      const id = idOf(await v1('POST', '/rigging/check', { input_task_id: s[n].remesh }));
      const out = (await waitAt(`/rigging/check/${id}`, `${n} check`)).result ?? {};
      console.log(`${n} check: ${JSON.stringify(out).slice(0, 300)}`);
      if (!out.riggable || out.animation_type !== PLANS[n].rig) throw new Error(`${n}: the rig check says ${out.animation_type ?? 'nothing'}${out.riggable ? '' : ', not riggable'}: ${(out.reasons ?? []).map((r) => r.code).join(', ')}`);
      s[n].checked = out.animation_type;
      await save(s);
    }
  },
  async rig(plans, s) {
    for (const n of plans.filter((x) => costOf('rig', x))) {
      if (!s[n]?.checked) throw new Error(`${n}: run the rig check first`);
      s[n].rig ??= await pay(s, 5, `${n} rig`, () => api('POST', '/rigging', rigBody(n, s[n].remesh ?? s[n].body)));
      await save(s);
      await wait(s[n].rig, `${n} rig`);
    }
  },
  async clips(plans, s) {
    for (const n of plans.filter((x) => PLANS[x].clips)) {
      if (!s[n]?.rig) throw new Error(`${n}: not rigged yet`);
      s[n].clips ??= await pay(s, costOf('clips', n), `${n} clips`, () => api('POST', '/animations', clipsBody(n, s[n].rig)));
      await save(s);
      await wait(s[n].clips, `${n} clips`);
    }
  },
  async fetch(plans, s) {
    const { fetchPeople } = await import('./meshy-peoples-fetch.mjs');
    for (const n of plans) await fetchPeople(n, s, { wait, download, RAW, OUT, MAX_BYTES, PLANS, SHIPS, credit, castMask, nearest, fitPiece, chainWeights });
  },
  async look(plans) {
    const { lookPeople } = await import('./meshy-peoples-fetch.mjs');
    for (const n of plans) await lookPeople(n, OUT);
  },
};

// every turnaround is looked at before a model is committed: the thumbnail beside the raw file
async function thumb(task, name) {
  const url = task.thumbnail_url ?? task.output?.thumbnail_url;
  if (url) await download(url, join(RAW, `${name}.png`));
  console.log(`${name.padEnd(24)} done, ${task.consumed_credits ?? '?'} credits${url ? `: lab/meshy/peoples/${name}.png` : ''}`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const [step, ...rest] = process.argv.slice(2);
  if (!STEPS[step]) throw new Error(`step: one of ${Object.keys(STEPS).join(', ')}`);
  if (!key && step !== 'look') throw new Error('MESHY_API_KEY is not set');
  const plans = rest.length ? rest : Object.keys(PLANS);
  for (const n of plans) if (!PLANS[n]) throw new Error(`no plan ${n}`);
  const s = await load();
  try {
    await STEPS[step](plans, s);
  } finally {
    await save(s);
    if (key) await STEPS.balance(plans, s);
  }
}
