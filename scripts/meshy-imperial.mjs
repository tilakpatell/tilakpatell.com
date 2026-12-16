// The six Imperial TIE hulls made again in high definition with Meshy
// (approved by the owner on 2026-12-14, 240 credits: six at 40). Each is
// Multi-Image to 3D from four views of the hull it replaces (front, left,
// back, top: its shape, from the Imperial fleet's files in
// public/models/imperial/), with a texture prompt for its materials, so the
// old 512 maps are never copied. The request is built by
// scripts/lib/meshy-spec.mjs: meshy-7.5, the mesh as made at the 4K Ultra
// pass, 8K PBR maps. The result is cut to HULL_TRIS triangles and its maps
// written as WebP (8,192 colour, 4,096 normal and metal-roughness) by
// scripts/gen3d/web.mjs's webReady, into public/models/imperial-hd/<name>.glb,
// with the Imperial fleet's frame and names (nose +Z, up +Y, the top node
// "Imperial <class>", materials "hull", "solar" and "viewport" where they
// can be told apart). The fleet lane wires them in.
//
//   meshy=<key> node scripts/meshy-imperial.mjs views <name …>   the four views, from the hull it replaces (free)
//   meshy=<key> node scripts/meshy-imperial.mjs make <name …>    the task (40 credits each), its id kept
//   meshy=<key> node scripts/meshy-imperial.mjs fetch <name …>   waits, downloads, cuts, writes
//   meshy=<key> node scripts/meshy-imperial.mjs balance
//
// The key is read from the environment (`meshy`, or MESHY_API_KEY) and is
// never printed. Task ids are kept in scripts/meshy-imperial-tasks.json, so a
// step run again never pays twice. The raw downloads and the views are kept
// in lab/meshy/imperial/, which is not shipped.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { credits, modelBody, retextureBody } from './lib/meshy-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASKS = join(ROOT, 'scripts', 'meshy-imperial-tasks.json');
const LAB = join(ROOT, 'lab', 'meshy', 'imperial');
export const OUT = join(ROOT, 'public', 'models', 'imperial-hd');
export const HULL_TRIS = 150000; // (the census's 100,000 for a ship in space, with room for the panels)
export const TEX = 8192;
const API = 'https://api.meshy.ai/openapi/v1';

// what each is, for its texture prompt (up to 800 characters)
const LOOK = 'A photoreal studio-scale filming miniature, physically based materials, no lighting or shadow painted into the colour. Matte medium blue-grey painted metal with fine engraved panel lines, small rivets, hatches and greebles, light weathering: chipped paint and grime along the edges.';
export const HULLS = {
  'tie-fighter': { name: 'Imperial fighter', what: 'an Imperial TIE fighter from Star Wars: a ball cockpit with a round nine-pane window in dark metal and tinted glass, two short wing pylons, two flat hexagonal wings of black solar-cell panels in a fine grid inside raised blue-grey frame struts, twin dark gunmetal chin laser cannons, two ion engine ports at the rear' },
  'tie-interceptor': { name: 'Imperial interceptor', what: 'an Imperial TIE interceptor from Star Wars: a ball cockpit with a round nine-pane window, two dagger-shaped bent wings of black solar-cell panels in a fine grid inside blue-grey frames, four laser cannons at the wing tips, two ion engine ports at the rear' },
  'tie-advanced': { name: 'Imperial advanced', what: 'Darth Vader\'s TIE Advanced x1 from Star Wars: a ball cockpit with a round window on a long flattened rear hull, two bent wings of black solar-cell panels with blue-grey frames, two laser cannons under the cockpit' },
  'tie-bomber': { name: 'Imperial bomber', what: 'an Imperial TIE bomber from Star Wars: two pods side by side, a cockpit pod with a round window and a long ordnance pod, joined by bent wings of black solar-cell panels with blue-grey frames' },
  'tie-defender': { name: 'Imperial defender', what: 'an Imperial TIE defender from Star Wars: a ball cockpit with a round window on a long rear hull, three wings of black solar-cell panels with blue-grey frames set 120 degrees apart, laser cannons at each wing tip' },
  'tie-striker': { name: 'Imperial striker', what: 'an Imperial TIE striker from Star Wars: a long flattened wedge cockpit hull with a wide window, two long flat wings of black solar-cell panels with blue-grey frames, laser cannons along the hull' },
};

const key = () => {
  const k = process.env.meshy ?? process.env.MESHY_API_KEY;
  if (!k) throw new Error('no Meshy key in the environment (meshy or MESHY_API_KEY)');
  return k;
};
async function api(method, path, body, base = API) {
  const res = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}
const load = async () => (existsSync(TASKS) ? JSON.parse(await readFile(TASKS, 'utf8')) : {});
const save = (s) => writeFile(TASKS, `${JSON.stringify(s, null, 2)}\n`);

// the request for one hull: the four views as data URIs, front first
export async function bodyFor(name, read = (f) => readFile(f)) {
  const h = HULLS[name];
  if (!h) throw new Error(`no hull ${name}`);
  const image_urls = [];
  for (const view of ['front', 'left', 'back', 'top']) image_urls.push(`data:image/jpeg;base64,${(await read(join(LAB, 'views', `${name}-${view}.jpg`))).toString('base64')}`);
  return modelBody({ image_urls, close: true, target: HULL_TRIS, texture_prompt: `${h.what}. ${LOOK}`.slice(0, 800), image_enhancement: true });
}

async function make(names) {
  const s = await load();
  const { balance } = await api('GET', '/balance');
  const cost = names.filter((n) => !s[n]?.task).length * credits({ close: true });
  console.log(`balance ${balance}, this step ${cost}`);
  if (balance < cost) throw new Error('the balance is short');
  for (const n of names) {
    if (s[n]?.task) {
      console.log(`${n}: task ${s[n].task} already made`);
      continue;
    }
    const body = await bodyFor(n);
    const { result } = await api('POST', '/multi-image-to-3d', body);
    s[n] = { task: result, model: body.ai_model, settings: { geometry_resolution: body.geometry_resolution, should_remesh: body.should_remesh, texture_model: body.texture_model, texture_resolution: body.texture_resolution, enable_pbr: body.enable_pbr } };
    await save(s);
    console.log(`${n}: task ${result}`);
  }
}

async function wait(id) {
  for (;;) {
    const t = await api('GET', `/multi-image-to-3d/${id}`);
    if (t.status === 'SUCCEEDED') return t;
    if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(`task ${id}: ${t.status} ${JSON.stringify(t.task_error ?? {})}`);
    process.stdout.write(`  ${t.status} ${t.progress ?? 0}%\r`);
    await new Promise((r) => setTimeout(r, 15000));
  }
}

async function fetchAll(names) {
  const s = await load();
  const { io, webReady } = await import('./gen3d/web.mjs');
  const { shape } = await import('./lib/imperial-hull.mjs');
  for (const n of names) {
    if (!s[n]?.task) throw new Error(`${n}: no task yet (make it first)`);
    const t = await wait(s[n].task);
    s[n].echo = { ai_model: t.ai_model ?? null, credits: t.consumed_credits ?? null };
    await save(s);
    const raw = join(LAB, 'raw', `${n}.glb`);
    await mkdir(dirname(raw), { recursive: true });
    if (!existsSync(raw)) await writeFile(raw, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
    const doc = await (await io()).read(raw);
    shape(doc, HULLS[n].name, n);
    const { before, after } = await webReady(doc, { tris: HULL_TRIS, tex: TEX });
    await mkdir(OUT, { recursive: true });
    await (await io()).write(join(OUT, `${n}.glb`), doc);
    s[n].tris = { raw: Math.round(before), packed: Math.round(after) };
    await save(s);
    console.log(`${n}: ${Math.round(before)} → ${Math.round(after)} triangles, ${JSON.stringify(s[n].echo)}`);
  }
}

// A found hull whose shape is right but whose surface is flat colour, given
// Meshy's PBR texture from its own mesh (/retexture, 15 credits at 8K) in the
// style of a picture (the accepted fighter's hull, so the fleet's paint
// matches, or a sentence of style instead); the result is downloaded raw, to pack with
// scripts/sketchfab-imperial.mjs and its paint correction
async function retexture(name, mesh, style) {
  const s = await load();
  if (!s[`${name}-re`]?.task) {
    const { balance } = await api('GET', '/balance');
    console.log(`balance ${balance}, this step ${credits({ retexture: true, close: true })}`);
    const body = retextureBody({ model_url: `data:application/octet-stream;base64,${(await readFile(mesh)).toString('base64')}`, ...(existsSync(style) ? { image_style_url: `data:image/jpeg;base64,${(await readFile(style)).toString('base64')}` } : { text_style_prompt: style.slice(0, 800) }), close: true, enable_original_uv: false });
    const { result } = await api('POST', '/retexture', body);
    s[`${name}-re`] = { task: result, mesh, style, settings: { ai_model: body.ai_model, texture_resolution: body.texture_resolution, enable_pbr: body.enable_pbr, enable_original_uv: body.enable_original_uv } };
    await save(s);
  }
  const id = s[`${name}-re`].task;
  console.log(`${name}: retexture ${id}`);
  let t;
  for (;;) {
    t = await api('GET', `/retexture/${id}`);
    if (t.status === 'SUCCEEDED') break;
    if (t.status === 'FAILED' || t.status === 'CANCELED') throw new Error(`task ${id}: ${t.status} ${JSON.stringify(t.task_error ?? {})}`);
    process.stdout.write(`  ${t.status} ${t.progress ?? 0}%\r`);
    await new Promise((r) => setTimeout(r, 15000));
  }
  s[`${name}-re`].echo = { credits: t.consumed_credits ?? null };
  await save(s);
  const raw = join(LAB, 'raw', `${name}-re.glb`);
  await mkdir(dirname(raw), { recursive: true });
  await writeFile(raw, Buffer.from(await (await fetch(t.model_urls.glb)).arrayBuffer()));
  console.log(`${name}: ${raw}`);
}

// The Star Destroyer's gun houses (2026-12-15). The owner's hull has its eight heavy turrets as stacks of drums
// with no gun on them; a gun house with its twin barrels is an addition that sits on a drum, his mesh untouched.
// Nothing on Sketchfab matched (the turbolaser turrets found there are untextured grey boxes of 2,400 to 7,500
// faces), so it is Text to 3D, in our own words, at the spec's settings. `turret <name>` makes the task once and
// keeps its id; the fetch, the cut into a house and a barrel group and the mounting follow in their own change.
export const TURRETS = {
  'turbolaser-gun': {
    prompt: 'A heavy twin-barrel laser cannon gun house for a science-fiction capital warship, the turret head alone: a low, wide, angular armoured housing, octagonal in plan, with flat sloped faceted armour plates and a raised sighting hood on its roof, and two thick short parallel cannon barrels side by side projecting from its front face, each barrel a stepped cylinder with a wide collar at its root and a muzzle ring. A flat underside to sit on a round turntable. No pedestal, no base, no ground.',
    texture: 'Matte pale cool grey painted steel armour plate with fine recessed panel lines, small rivets and access hatches, light weathering and grime along the edges; the two barrels a darker gunmetal with heat discolouration at the muzzles. Physically based materials, no lighting or shadow painted into the colour.',
  },
};
TURRETS['turbolaser-octuple'] = {
  // (the owner, 2026-12-15, asked for it with eight: an Imperial II's flank turret is an octuple barbette)
  prompt: 'A heavy eight-barrel laser cannon gun house for a science-fiction capital warship, the turret head alone: a low, wide, angular armoured housing, octagonal in plan, with flat sloped faceted armour plates and a raised sighting hood on its roof, and eight short thick parallel cannon barrels projecting from its front face in two level rows of four, one row above the other, evenly spaced, each barrel a stepped cylinder with a wide collar at its root and a muzzle ring. A flat underside to sit on a round turntable. No pedestal, no base, no ground.',
  texture: TURRETS['turbolaser-gun'].texture.replace('the two barrels', 'the eight barrels'),
};
export const turretBody = (name) => {
  const t = TURRETS[name];
  if (!t) throw new Error(`no turret ${name}`);
  return modelBody({ prompt: t.prompt, texture_prompt: t.texture, close: true });
};
async function turret(names) {
  const s = await load();
  for (const n of names) {
    const key = `turret:${n}`;
    if (s[key]?.task) {
      console.log(`${n}: task ${s[key].task} already made`);
      continue;
    }
    const body = turretBody(n);
    const { balance } = await api('GET', '/balance');
    console.log(`balance ${balance}, this step ${credits({ close: true })}`);
    if (balance < credits({ close: true })) throw new Error('the balance is short');
    const { result } = await api('POST', '/text-to-3d', body, 'https://api.meshy.ai/openapi/v2');
    s[key] = { task: result, words: true, model: body.ai_model, settings: { geometry_resolution: body.geometry_resolution, should_remesh: body.should_remesh, texture_model: body.texture_model, texture_resolution: body.texture_resolution, enable_pbr: body.enable_pbr } };
    await save(s);
    console.log(`${n}: task ${result}`);
  }
}

const main = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
const [step, ...names] = main ? process.argv.slice(2) : [];
if (step === 'balance') console.log((await api('GET', '/balance')).balance);
else if (step === 'make') await make(names);
else if (step === 'fetch') await fetchAll(names);
else if (step === 'retexture') await retexture(...names);
else if (step === 'turret') await turret(names);
else if (step) throw new Error(`no step ${step}: views (by hand), make, fetch, retexture <name> <mesh.glb> <style.jpg | "style text">, balance`);
