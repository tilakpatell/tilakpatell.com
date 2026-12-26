// What the site takes from bf2-web, and how it checks a build before Hoth plays it
// (docs/decisions/2026-10-28-bf2web-pipeline.md). bf2-web exports a play site and uploads it to the private bucket
// as sites/<build>/ (its manifest.json last, so a manifest there means every file before it went up); the site
// adopts one by naming it in src/data/bf2web/play.json, which cloudflare/play.js serves. Nothing of bf2-web's source
// comes here: a new build is data, and a build that keeps to the contract below is adopted with no one rewriting
// anything. One that breaks it is refused with what broke, and that is the change a person (or a session) looks at.
// Pure: the scripts read the bucket and pass what they read.
//
//   CONTRACT   the schema, the roots the Worker serves, the files and the page's hooks the site relies on
//   contractProblems(manifest) → [why, …]     hookProblems(worldPlay) → [why, …]   (its runtime/world-play.mjs text)
//   missingFiles(manifest, prefix, listed) → [why, …]   listed: [{ key, size }] under sites/<build>/
//   rulebookProblems(listed) → [why, …]   listed: a rulebook folder's files
//   uiDataFor(id, own, shared) → { uiData, problems }: the build's own rulebooks (sites/<build>/ui-data/, the build
//     self-contained, so going back to it brings its rulebooks back too) when all are there, else the shared folder's
//   newest(candidates, current) → the newest adoptable build's id newer than current's, or null
//     candidates: [{ id, created, problems }]   current: { id, created } | null
//     only a build of bf2-web's main (MAIN_BUILD, main-<sha8>, as the desktop names them) is taken on its own: a
//     build the desktop made from a branch or a worktree is played only when it's named (adopt --build)
//   programNeeds(graphics, used) → { features, limits }: what the programs the build draws (used: the names its
//     pipeline cache, pipelines.json, lists) ask of the GPU. Each stage's bindings are counted against WebGPU's
//     per-stage limits: a layout over one can't be made, its pipeline never comes and the engine waits on it for good
//     (frame 0 never presents: 2026-10-28, ten of Hoth's materials sample 23 textures in one pixel stage, over the
//     default 16), and the dual-source blend. The site asks the visitor's GPU for them before it sends anyone to the
//     engine (lib/bf2web/engineSupport). Compute isn't counted: what its programs ask isn't known to stop a round.
//   floorNeeds(floor, packed, requires) → { features, limits }: a build that sends its own floor (its runtime/
//     play-quality.mjs's FLOOR, and play-config.json's requires: the most a stage of its catalog binds) is held to what
//     its page refuses below (belowFloor) rather than to its programs' raw counts: FLOOR's features, FLOOR's limits with
//     requires over them, the sampled textures capped at packed (PACKED_SAMPLED_TEXTURES: SH-10's renderer draws a
//     program over the device's limit through texture arrays, so Hoth's 23 need 16)
//   levelProblems(config, worlds) → [why, …]: play-config.json's levels against the galaxy's worlds (worlds: src/data/
//     bf2017/modes.json's, each world's ground levels). The galaxy opens the engine on the worlds whose ground they are
//     (src/lib/bf2web/levels.js), so a build that lists none of theirs is refused, not adopted to take the engine off
//     Hoth; a level no world has beside one that is, is left to the engine
//   adopted(play, id, manifest, uiData, needs, levels) → play.json for that build (levels: its play-config.json's)
//     it keeps the one build it replaces, for a rollback and pages still open, and lets the others go: the builds before
//     that, and the staged ones of its round or an earlier one. Their names go to retiredBuilds
//   removable(play) → the retired builds whose bucket files may be deleted (scripts/bf2web-retire.mjs, after the deploy)
//   compressible(manifest, typeOf) → the entries worth a brotli copy: the binary files Cloudflare sends as they are
//     (typeOf: cloudflare/play.js's contentType, application/octet-stream), 1 KB or more
//   ENCODINGS: encodings.json's schema   encodingsOf(sizes, quality) → encodings.json for those copies
//   uploadPlan(manifest, { prefix, previous, previousPrefix, existing, previousExisting }) → [{ action, key, path?, from? }]
//     existing: [{ key, size, sha256? }] (sha256: the object's x-amz-meta-sha256, which the uploader writes and reads back)
//     copy a file the previous build has byte for byte (by its sha256), skip one already there with the manifest's size AND
//     sha256 (13 Nov 2026: a key at the same size was skipped unhashed, so a rebuilt site under a build id already used kept
//     stale bytes; an object with no recorded sha256 is sent again), put the rest;
//     moved files additionally require equal size/extension and a matching prior remote inventory entry; the manifest always last

import { worldsOf } from '../../src/lib/bf2web/levels.js';

export const CONTRACT = {
  schema: 'bf2-play-site/1',
  // the roots the page asks for by absolute path that the Worker maps (cloudflare/play.js); another is a new contract
  routes: ['/export/', '/ui-data/', '/profile/'],
  // what play.js and the front end must find in a build
  files: ['index.html', 'original-frame-graph.js', 'original-frame-graph.wasm', 'ui/main.js', 'runtime/world-play.mjs'],
  // what cloudflare/playReturn.js reads off the play page (runtime/world-play.mjs): its record, its sessions' end
  // reason and the state it names on the body
  hooks: [
    ['window.__playFlow', 'the flow’s record (window.__playFlow)'],
    ['flow.sessions.push', 'each session’s record kept in flow.sessions'],
    ['endReason', 'a session’s endReason'],
    ["document.body.className = 'play-' + state", 'the state named on the body (play-<state>)'],
    ["'quit'", 'the Quit action'],
  ],
  // the front end's rulebooks (bf2-web's frontend/tools/extract.mjs), served at /ui-data/
  rulebooks: ['screens.json', 'shapes.json', 'options.json', 'option-screens.json', 'palettes.json', 'loading.json', 'info.json', 'films.json', 'fonts.json'],
};

const safe = (path) => typeof path === 'string' && path.length > 0 && !path.startsWith('/') && !path.split('/').some((p) => p === '' || p === '.' || p === '..');

export function contractProblems(manifest) {
  if (!manifest || typeof manifest !== 'object') return ['no manifest'];
  const out = [];
  if (manifest.schema !== CONTRACT.schema) out.push(`schema ${JSON.stringify(manifest.schema)}, not ${CONTRACT.schema}`);
  const entries = Array.isArray(manifest.entries) ? manifest.entries : [];
  if (!entries.length) out.push('no entries');
  const paths = new Set();
  for (const e of entries) {
    if (!safe(e?.path)) out.push(`an unsafe path: ${JSON.stringify(e?.path)}`);
    else if (paths.has(e.path)) out.push(`listed twice: ${e.path}`);
    else paths.add(e.path);
    if (!Number.isInteger(e?.bytes) || e.bytes < 0) out.push(`no size: ${e?.path}`);
    if (!/^[0-9a-f]{64}$/.test(e?.sha256 ?? '')) out.push(`no sha256: ${e?.path}`);
  }
  for (const f of CONTRACT.files) if (!paths.has(f)) out.push(`missing ${f}`);
  for (const r of Object.keys(manifest.routes ?? {})) if (!CONTRACT.routes.includes(r)) out.push(`a root the Worker doesn’t serve: ${r}`);
  if (paths.has('manifest.json')) out.push('the manifest lists itself');
  return out;
}

export function hookProblems(worldPlay) {
  if (typeof worldPlay !== 'string' || !worldPlay) return ['no runtime/world-play.mjs'];
  return CONTRACT.hooks.filter(([text]) => !worldPlay.includes(text)).map(([, what]) => `the play page no longer has ${what}`);
}

export function missingFiles(manifest, prefix, listed) {
  const sizes = new Map(listed.map((f) => [f.key, f.size]));
  const out = [];
  if (!sizes.has(prefix + 'manifest.json')) out.push('manifest.json not uploaded');
  for (const e of manifest.entries ?? []) {
    const size = sizes.get(prefix + e.path);
    if (size === undefined) out.push(`not uploaded: ${e.path}`);
    else if (size !== e.bytes) out.push(`${e.path}: ${size} bytes, the manifest says ${e.bytes}`);
  }
  return out;
}

export function rulebookProblems(listed) {
  const names = new Set(listed.map((f) => f.key.slice(f.key.lastIndexOf('/') + 1)));
  return CONTRACT.rulebooks.filter((r) => !names.has(r)).map((r) => `rulebook missing: ${r}`);
}

export const SHARED_UI = 'library/ui/frontend/';

export function uiDataFor(id, own, shared) {
  if (own.length && !rulebookProblems(own).length) return { uiData: `sites/${id}/ui-data/`, problems: [] };
  return { uiData: SHARED_UI, problems: rulebookProblems(shared) };
}

export const MAIN_BUILD = /^main-[0-9a-f]{8}$/;

const time = (created) => (Number.isFinite(Date.parse(created)) ? Date.parse(created) : -Infinity);

export function newest(candidates, current = null) {
  const after = current ? time(current.created) : -Infinity;
  const ok = candidates.filter((c) => MAIN_BUILD.test(c.id) && !c.problems.length && c.id !== current?.id && time(c.created) > after);
  ok.sort((a, b) => time(b.created) - time(a.created) || (a.id < b.id ? 1 : -1));
  return ok[0]?.id ?? null;
}

const STAGE_LIMITS = ['maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxStorageTexturesPerShaderStage', 'maxUniformBuffersPerShaderStage'];

function stageCounts(bindings = []) {
  const n = Object.fromEntries(STAGE_LIMITS.map((k) => [k, 0]));
  for (const b of bindings) {
    const l = b.layout ?? {};
    if (l.texture) n.maxSampledTexturesPerShaderStage++;
    else if (l.sampler) n.maxSamplersPerShaderStage++;
    else if (l.storageTexture) n.maxStorageTexturesPerShaderStage++;
    else if (l.buffer?.type === 'uniform') n.maxUniformBuffersPerShaderStage++;
    else if (l.buffer) n.maxStorageBuffersPerShaderStage++;
  }
  return n;
}

export function programNeeds(graphics = [], used = null) {
  const limits = Object.fromEntries([...STAGE_LIMITS, 'maxBindGroups'].map((k) => [k, 0]));
  const features = new Set();
  const take = (k, v) => (limits[k] = Math.max(limits[k], v));
  for (const r of graphics) {
    if (used && !used.has(r.name)) continue;
    const stages = [r.vertex?.bindings ?? [], r.pixel?.bindings ?? []];
    for (const bindings of stages) for (const [k, v] of Object.entries(stageCounts(bindings))) take(k, v);
    for (const b of stages.flat()) if (Number.isInteger(b?.group)) take('maxBindGroups', b.group + 1);
    if (String(r.pixel?.wgsl ?? '').includes('enable dual_source_blending')) features.add('dual-source-blending');
  }
  return { features: [...features].sort(), limits };
}

export function floorNeeds(floor = {}, packed = null, requires = {}) {
  const limits = { ...(floor.limits ?? {}), ...(requires ?? {}) };
  if (Number.isInteger(packed) && limits.maxSampledTexturesPerShaderStage > packed) limits.maxSampledTexturesPerShaderStage = packed;
  return { features: [...new Set(floor.features ?? [])].sort(), limits };
}

export function levelProblems(config, worlds) {
  const levels = config?.levels;
  if (!Array.isArray(levels) || !levels.length || !levels.every((l) => typeof l === 'string' && l)) return ['play-config.json lists no levels'];
  return worldsOf(levels, worlds).length ? [] : [`its levels are no galaxy world’s ground: ${levels.join(', ')}`];
}

export function adopted(play, id, manifest, uiData = play.uiData, needs = play.needs ?? null, levels = null) {
  const bytes = manifest.entries.reduce((n, e) => n + e.bytes, 0);
  // Already-open pages still need their immutable files after the pointer changes, and a rollback needs a build to go
  // back to: the one build this replaces is kept. Any before it is let go (each is a whole copy, 54 GB by December
  // 2026, and 41 of them had come to 920: docs/decisions/2026-12-26-the-site-keeps-two-battlefront-builds.md). Only
  // roots that have been published are ever recorded here, never whatever else the bucket holds.
  let retainedBuilds = { ...play.retainedBuilds };
  if (play.build && play.build !== id) {
    const { site, export: exportRoot, uiData: previousUi, exportAllow } = play;
    retainedBuilds = { [play.build]: { site, export: exportRoot, uiData: previousUi, exportAllow: [...(exportAllow ?? [])] } };
  }
  delete retainedBuilds[id];
  // (a staged build adopted is promoted; one staged for this round or an earlier one has been passed by, and goes; a
  // later round's stays, and so does one whose name says no round)
  const passed = (staged) => staged === id || (play.build !== id && roundOf(staged) !== null && roundOf(id) !== null && roundOf(staged) <= roundOf(id));
  const stagedBuilds = play.stagedBuilds ? Object.fromEntries(Object.entries(play.stagedBuilds).filter(([staged]) => !passed(staged))) : null;
  const next = { ...play, build: id, site: `sites/${id}/`, uiData, ...(levels ? { levels: [...levels] } : {}), mb: Math.round(bytes / 1e6), retainedBuilds, ...(stagedBuilds ? { stagedBuilds } : {}), ...(needs ? { needs } : {}) };
  return withRetired(next, [...(play.retiredBuilds ?? []), ...servedBuilds(play)]);
}

// r1085-2fbfc79d → 1085; main-da7a51b3 → null
const roundOf = (id) => { const m = /^r(\d+)/.exec(id); return m ? Number(m[1]) : null; };
const servedBuilds = (play) => [...Object.keys(play.retainedBuilds ?? {}), ...Object.keys(play.stagedBuilds ?? {}), play.build].filter(Boolean);

// play.json with the names it no longer serves in retiredBuilds, the newest last: the list the deploy deletes from, asked
// again at each deploy, so a deletion cut short is finished by the next. (Names already deleted cost one empty listing.)
export const RETIRED_KEPT = 12;
function withRetired(listed, names) {
  const play = { ...listed };
  delete play.retiredBuilds;
  const served = new Set(servedBuilds(play));
  const retiredBuilds = [...new Set(names)].filter((id) => !served.has(id)).slice(-RETIRED_KEPT);
  return retiredBuilds.length ? { ...play, retiredBuilds } : play;
}

export function removable(play) {
  if (!play?.build) return [];
  const served = new Set(servedBuilds(play));
  const roots = [play, ...Object.values(play.retainedBuilds ?? {}), ...Object.values(play.stagedBuilds ?? {})].flatMap((b) => [b.site, b.uiData, b.export]).filter(Boolean);
  return (play.retiredBuilds ?? []).filter((id) => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) && !served.has(id) && !roots.some((root) => root.startsWith(`sites/${id}/`)));
}

// A build uploaded ahead of adoption (the pre-upload path), held to the same contract, recorded so the Worker serves
// it by its exact name (cloudflare/play.js: noindex, its page no-store) for gates on the hosted path; play.json's build,
// what /battlefront/ opens, does not move. Adopting it later promotes it (adopted() above).
export function staged(play, id, uiData = play.uiData) {
  if (id === play.build) return play;
  const { export: exportRoot, exportAllow } = play;
  return withRetired({ ...play, stagedBuilds: { ...play.stagedBuilds, [id]: { site: `sites/${id}/`, export: exportRoot, uiData, exportAllow: [...(exportAllow ?? [])] } } }, play.retiredBuilds ?? []);
}

// (Cloudflare compresses what it calls text, the wasm and the JSON among it, on its own: 104 MB of engine reaches a
// browser as 17. Not the rest, which is most of a build: 1.65 GB of textures, 0.3 GB of scene data.)
export const ENCODINGS = 'bf2-play-encodings/1';

export const compressible = (manifest, typeOf) => manifest.entries.filter((e) => e.bytes >= 1024 && typeOf(e.path) === 'application/octet-stream');

export function encodingsOf(sizes, quality) {
  return { schema: ENCODINGS, quality, br: Object.fromEntries([...sizes].sort(([a], [b]) => (a < b ? -1 : 1))) };
}

export function uploadPlan(manifest, { prefix, previous = null, previousPrefix = null, existing = [], previousExisting = [] }) {
  const was = new Map((previous?.entries ?? []).map((e) => [e.path, e.sha256]));
  const there = new Map(existing.map((f) => [f.key, f]));
  const previousSizes = new Map(previousExisting.map((f) => [f.key, f.size]));
  const extension = (file) => { const name = file.slice(file.lastIndexOf('/') + 1), dot = name.lastIndexOf('.'); return dot <= 0 ? '' : name.slice(dot); };
  const contentKey = (e) => JSON.stringify([e.sha256, e.bytes, extension(e.path)]);
  const moved = new Map();
  if (previousPrefix) for (const e of [...(previous?.entries ?? [])].filter((e) =>
    safe(e?.path) && !e.path.includes('\\') && /^[0-9a-f]{64}$/.test(e.sha256 ?? '') &&
    Number.isSafeInteger(e.bytes) && e.bytes >= 0 && previousSizes.get(previousPrefix + e.path) === e.bytes
  ).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) {
    const key = contentKey(e);
    if (!moved.has(key)) moved.set(key, previousPrefix + e.path);
  }
  const plan = manifest.entries.map((e) => {
    const key = prefix + e.path;
    const remote = there.get(key);
    if (remote && remote.size === e.bytes && /^[0-9a-f]{64}$/.test(e.sha256 ?? '') && remote.sha256 === e.sha256) return { action: 'skip', key };
    // (every copy, same path or moved, REPLACES its metadata with this upload's, the sha256 among them: a same-path copy used to keep its
    // source's, so chains of copies back to uploads made before the sha header carried none, and the publish run's HEAD found no sha on
    // 44,167 of 44,611 keys and copied them all again, 10 min (1084 publish, run 47029707695). path: the manifest entry, for its sha256)
    if (previousPrefix && was.get(e.path) === e.sha256) return { action: 'copy', key, from: previousPrefix + e.path, path: e.path, replaceMetadata: true };
    const from = moved.get(contentKey(e));
    if (from) return { action: 'copy', key, from, path: e.path, replaceMetadata: true };
    return { action: 'put', key, path: e.path };
  });
  // (always put again, and last: its presence says the upload finished)
  plan.push({ action: 'put', key: prefix + 'manifest.json', path: 'manifest.json' });
  return plan;
}
