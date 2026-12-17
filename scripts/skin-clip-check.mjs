// How a figure's skin holds through every clip it can play, joint by joint.
// skin-pose-check.mjs reads one frame of the clips inside a file; a Meshy
// figure keeps no clips of its own (Walt has none, Rick four), so what it
// plays is the shared library (src/lib/three/clipLibrary.js, 277 clips on
// the 24-bone skeleton), retargeted to it as the site does (`retarget` with
// the figure's hips and `restOf`). Each clip is sampled at FRAMES even steps
// and the mesh skinned on the CPU as three skins it (linear blend, four
// weights), then each vertex is read against the bone it hangs from most:
//
//   stretch  an edge's length over its bind length, the 99.9th percentile
//            over the bone's edges (a tear drags a band of edges long)
//   squash   the 0.1st percentile of the same (a pinch folds edges short)
//   radius   a vertex's distance from its bone's line (the bone to its
//            child) over the same at bind, the 1st percentile over the
//            bone's vertices (an elbow that collapses or a wrist that
//            twists like a sweet wrapper pulls the skin into the bone)
//
// Each is given as its worst over every frame of every clip, with where it
// happened; as its 95th-worst percentile over those frames (`p95`), which
// one wild clip (lying down, a push-up) cannot set alone; and as the share
// of frames past the line where a fault shows (`bad`: stretch over
// LINES.stretch, squash and radius under theirs). Two files of one mesh (its weights and another's) print side by
// side, so a rigger's weights are judged against the file's own.
//
//   node scripts/skin-clip-check.mjs <body.glb> [<other.glb> …] [--clips a,b,…] [--frames 12] [--json out.json]
//     (paths from the repository's root; --clips defaults to the whole library)
//
//   percentile(sorted, p) → value                                       (pure)
//   segmentDistance(p, a, b) → distance from p to the segment a–b       (pure)
//   regionOf(bone) → the joint a Meshy bone's skin bends at             (pure)
//   worse(kind, a, b) → whether a is worse than b for that measure      (pure)

import { writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FRAMES = 12;
// past these a fault shows in a picture: a band dragged four times its length, an edge folded to a third, skin pulled halfway into the bone
export const LINES = { stretch: 4, squash: 1 / 3, radius: 0.5 };

export function percentile(sorted, p) {
  if (!sorted.length) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))];
}

// p, a, b: [x, y, z]
export function segmentDistance(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = len2 > 0 ? Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2)) : 0;
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

// The joint a bone's skin bends at: a vertex hung from the forearm folds at
// the elbow, one hung from the hand at the wrist.
const REGIONS = {
  Hips: 'hip', LeftUpLeg: 'hip', RightUpLeg: 'hip',
  LeftLeg: 'knee', RightLeg: 'knee',
  LeftFoot: 'ankle', RightFoot: 'ankle', LeftToeBase: 'ankle', RightToeBase: 'ankle',
  Spine: 'spine', Spine01: 'spine', Spine02: 'spine',
  neck: 'neck', Head: 'neck', head_end: 'neck', headfront: 'neck',
  LeftShoulder: 'shoulder', RightShoulder: 'shoulder', LeftArm: 'shoulder', RightArm: 'shoulder',
  LeftForeArm: 'elbow', RightForeArm: 'elbow',
  LeftHand: 'wrist', RightHand: 'wrist',
};
export function regionOf(bone) {
  if (REGIONS[bone]) return REGIONS[bone];
  if (/finger|thumb|index|middle|ring|pinky/i.test(bone)) return 'finger';
  return 'other';
}

// stretch is worse high, squash and radius worse low
export const worse = (kind, a, b) => (kind === 'stretch' ? a > b : a < b);

// A bone's frames, one measure: the worst-side 95th percentile and the share past its line.
export function spread(kind, values) {
  const v = Float64Array.from(values).sort();
  const p95 = kind === 'stretch' ? percentile(v, 0.95) : percentile(v, 0.05);
  const bad = v.filter((x) => worse(kind, x, LINES[kind])).length / (v.length || 1);
  return { p95, bad };
}

// ── reading ──

let io;
async function ioOf() {
  if (io) return io;
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function parse(file) {
  const doc = await (await ioOf()).read(file);
  for (const t of doc.getRoot().listTextures()) t.dispose(); // (three in Node has no image decoder; a skin needs none)
  const glb = await io.writeBinary(doc);
  return new Promise((ok, no) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no));
}

// The library, read through Node: its modules import one another without
// extensions and read JSON as Vite does, so both are allowed for this run.
async function library() {
  const hook = `export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (/^\\.\\.?\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }
export async function load(u, c, next) { if (/\\.json$/.test(u)) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`;
  register('data:text/javascript,' + encodeURIComponent(hook));
  return import(pathToFileURL(join(ROOT, 'src/lib/three/clipLibrary.js')).href);
}

// ── one figure ──

function prepare(gltf) {
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  gltf.scene.updateMatrixWorld(true);
  return meshes.map((m) => {
    const g = m.geometry;
    const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const n = pos.count;
    const bones = m.skeleton.bones;
    // each vertex's bone: the one it hangs from most
    const top = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let best = 0, w = -1;
      for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k); if (wk > w) { w = wk; best = si.getComponent(i, k); } }
      top[i] = best;
    }
    // each bone's child, for its line (the first bone among its children)
    const child = bones.map((b) => bones.indexOf(b.children.find((c) => c.isBone)));
    const index = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    // unique edges
    const seen = new Set(), edges = [];
    for (let k = 0; k + 2 < index.length; k += 3) for (const [a, b] of [[index[k], index[k + 1]], [index[k + 1], index[k + 2]], [index[k + 2], index[k]]]) {
      const key = a < b ? a * n + b : b * n + a;
      if (!seen.has(key)) { seen.add(key); edges.push(a, b); }
    }
    return { m, n, top, child, edges: Uint32Array.from(edges), bones };
  });
}

// three's skinning, flattened for speed: the bind matrix, each bone's
// matrix times its inverse bind, the four weights, the bind's inverse.
function skin(mesh, out) {
  const { m, n } = mesh;
  m.skeleton.update();
  const bm = m.skeleton.boneMatrices, g = m.geometry;
  const p = g.attributes.position.array, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const B = m.bindMatrix.elements, Bi = m.bindMatrixInverse.elements, W = m.matrixWorld.elements;
  for (let i = 0; i < n; i++) {
    const x0 = p[i * 3], y0 = p[i * 3 + 1], z0 = p[i * 3 + 2];
    const x = B[0] * x0 + B[4] * y0 + B[8] * z0 + B[12], y = B[1] * x0 + B[5] * y0 + B[9] * z0 + B[13], z = B[2] * x0 + B[6] * y0 + B[10] * z0 + B[14];
    let sx = 0, sy = 0, sz = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (!w) continue;
      const o = si.getComponent(i, k) * 16;
      sx += w * (bm[o] * x + bm[o + 4] * y + bm[o + 8] * z + bm[o + 12]);
      sy += w * (bm[o + 1] * x + bm[o + 5] * y + bm[o + 9] * z + bm[o + 13]);
      sz += w * (bm[o + 2] * x + bm[o + 6] * y + bm[o + 10] * z + bm[o + 14]);
    }
    const lx = Bi[0] * sx + Bi[4] * sy + Bi[8] * sz + Bi[12], ly = Bi[1] * sx + Bi[5] * sy + Bi[9] * sz + Bi[13], lz = Bi[2] * sx + Bi[6] * sy + Bi[10] * sz + Bi[14];
    out[i * 3] = W[0] * lx + W[4] * ly + W[8] * lz + W[12];
    out[i * 3 + 1] = W[1] * lx + W[5] * ly + W[9] * lz + W[13];
    out[i * 3 + 2] = W[2] * lx + W[6] * ly + W[10] * lz + W[14];
  }
  return out;
}

const boneLines = (mesh) => mesh.bones.map((b, k) => {
  const a = b.getWorldPosition(new THREE.Vector3()).toArray();
  const c = mesh.child[k] >= 0 ? mesh.bones[mesh.child[k]].getWorldPosition(new THREE.Vector3()).toArray() : a;
  return [a, c];
});

const radii = (mesh, pos, lines) => {
  const r = new Float32Array(mesh.n);
  for (let i = 0; i < mesh.n; i++) { const [a, b] = lines[mesh.top[i]]; r[i] = segmentDistance([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], a, b); }
  return r;
};

// One pose's numbers, bone by bone: { bone: { stretch, squash, radius } }
function measure(mesh, bind, posed, bindR, posedR, floorLen, floorR) {
  const per = new Map();
  const at = (b) => per.get(b) ?? per.set(b, { e: [], r: [] }).get(b);
  const { edges, top } = mesh;
  for (let k = 0; k < edges.length; k += 2) {
    const a = edges[k], b = edges[k + 1];
    const r0 = Math.hypot(bind[a * 3] - bind[b * 3], bind[a * 3 + 1] - bind[b * 3 + 1], bind[a * 3 + 2] - bind[b * 3 + 2]);
    if (r0 < floorLen) continue;
    const r1 = Math.hypot(posed[a * 3] - posed[b * 3], posed[a * 3 + 1] - posed[b * 3 + 1], posed[a * 3 + 2] - posed[b * 3 + 2]);
    at(top[a]).e.push(r1 / r0);
  }
  for (let i = 0; i < mesh.n; i++) if (bindR[i] > floorR) at(top[i]).r.push(posedR[i] / bindR[i]);
  const out = {};
  for (const [b, { e, r }] of per) {
    if (e.length < 20) continue; // (a bone with a handful of vertices says nothing)
    e.sort((x, y) => x - y); r.sort((x, y) => x - y);
    out[mesh.bones[b].name] = { stretch: percentile(e, 0.999), squash: percentile(e, 0.001), radius: r.length >= 20 ? percentile(r, 0.01) : 1 };
  }
  return out;
}

export async function checkFigure(file, clips, lib, frames = FRAMES) {
  const gltf = await parse(file);
  const meshes = prepare(gltf);
  if (!meshes.length) return null;
  const hips = gltf.scene.getObjectByName('Hips');
  const hipsY = hips?.position.y ?? null;
  const rest = lib.restOf(gltf.scene);
  // the bind pose: each bone at the inverse of its inverse bind
  for (const ms of meshes) ms.m.skeleton.pose();
  gltf.scene.updateMatrixWorld(true);
  const bind = meshes.map((ms) => skin(ms, new Float32Array(ms.n * 3)));
  const bindLines = meshes.map(boneLines);
  const bindR = meshes.map((ms, k) => radii(ms, bind[k], bindLines[k]));
  const size = meshes.map((ms, k) => new THREE.Box3().setFromArray(bind[k]).getSize(new THREE.Vector3()).length());
  const worst = {}; // bone → { stretch: { v, clip, t, p95, bad }, … }
  const all = {}; // bone → { stretch: [every frame's], … }
  const note = (bone, kind, v, clip, t) => {
    const w = (worst[bone] ??= {});
    if (!w[kind] || worse(kind, v, w[kind].v)) w[kind] = { v, clip, t };
    ((all[bone] ??= {})[kind] ??= []).push(v);
  };
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const tmp = meshes.map((ms) => new Float32Array(ms.n * 3));
  let played = 0;
  for (const [name, raw] of clips) {
    if (!raw) continue;
    const clip = lib.retarget(raw, hipsY ?? raw.userData.hips, raw.userData.hips ?? lib.RICK_HIPS, rest);
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).play();
    played++;
    for (let f = 0; f < frames; f++) {
      const t = (clip.duration * f) / Math.max(1, frames - 1);
      action.time = t;
      mixer.update(0);
      gltf.scene.updateMatrixWorld(true);
      meshes.forEach((ms, k) => {
        const posed = skin(ms, tmp[k]);
        const r = radii(ms, posed, boneLines(ms));
        const got = measure(ms, bind[k], posed, bindR[k], r, size[k] * 0.002, size[k] * 0.004);
        for (const [bone, v] of Object.entries(got)) for (const kind of ['stretch', 'squash', 'radius']) note(bone, kind, v[kind], name, t);
      });
    }
    mixer.uncacheClip(clip);
  }
  for (const [bone, kinds] of Object.entries(all)) for (const [kind, v] of Object.entries(kinds)) Object.assign(worst[bone][kind], spread(kind, v));
  return { file, clips: played, frames, worst };
}

// ── the report ──

const fmt = (x) => (x == null ? '   -  ' : x.v.toFixed(2).padStart(6));
const fmt95 = (x) => (x == null ? '  -  ' : x.p95.toFixed(2).padStart(5));
const fmtBad = (x) => (x == null ? '  -  ' : `${(x.bad * 100).toFixed(1)}%`.padStart(5));
function table(results) {
  const bones = [...new Set(results.flatMap((r) => Object.keys(r.worst)))].sort((a, b) => regionOf(a).localeCompare(regionOf(b)) || a.localeCompare(b));
  const lines = [];
  const head = ['bone'.padEnd(14), 'joint'.padEnd(8)];
  for (const r of results) head.push(`| ${r.label.padEnd(22).slice(0, 22)}: worst st/sq/rad  p95 st/sq/rad  bad st/sq/rad`);
  lines.push(head.join(' '));
  for (const b of bones) {
    const row = [b.padEnd(14), regionOf(b).padEnd(8)];
    for (const r of results) { const w = r.worst[b] ?? {}; row.push(`| ${fmt(w.stretch)}${fmt(w.squash)}${fmt(w.radius)}  ${fmt95(w.stretch)}${fmt95(w.squash)}${fmt95(w.radius)}  ${fmtBad(w.stretch)}${fmtBad(w.squash)}${fmtBad(w.radius)}`); }
    lines.push(row.join(' '));
  }
  return lines.join('\n');
}
// The figure's worst of each, and its faults: past-the-line frames summed over its bones.
export function summary(r) {
  let stretch = 1, squash = 1, radius = 1, faults = 0;
  for (const w of Object.values(r.worst)) {
    if (w.stretch) stretch = Math.max(stretch, w.stretch.v);
    if (w.squash) squash = Math.min(squash, w.squash.v);
    if (w.radius) radius = Math.min(radius, w.radius.v);
    for (const k of ['stretch', 'squash', 'radius']) faults += w[k]?.bad ?? 0;
  }
  return { stretch, squash, radius, faults };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const only = opt('--clips'), frames = Number(opt('--frames') ?? FRAMES), json = opt('--json');
  const files = args.map((a) => resolve(ROOT, a));
  if (!files.length) { console.log('node scripts/skin-clip-check.mjs <body.glb> [<other.glb> …] [--clips a,b] [--frames 12] [--json out.json]'); return; }
  const lib = await library();
  const names = only ? only.split(',') : Object.keys(lib.CLIPS);
  // the library's files, read from public/ (its URLs are the site's)
  const cache = new Map();
  const clips = [];
  for (const n of names) {
    const e = lib.CLIPS[n];
    if (!e) { console.log(`no clip ${n}`); continue; }
    if (!cache.has(e.url)) cache.set(e.url, await parse(join(ROOT, 'public', e.url)).catch(() => null));
    const g = cache.get(e.url);
    if (!g) { console.log(`unread ${e.url}`); continue; }
    const c = (e.take ? g.animations.find((a) => a.name === e.take) : g.animations[0]) ?? null;
    if (!c) continue;
    c.userData = { ...c.userData, hips: e.hips ?? g.scene.getObjectByName('Hips')?.position.y ?? null, rest: lib.restOf(g.scene) };
    clips.push([n, c]);
  }
  const results = [];
  for (const f of files) {
    const t0 = Date.now();
    const r = await checkFigure(f, clips, lib, frames);
    if (!r) { console.log(`${f}: no skin`); continue; }
    r.label = f.replace(/\\/g, '/').split('/').slice(-2).join('/');
    results.push(r);
    const s = summary(r);
    console.log(`${r.label}: ${r.clips} clips × ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s; worst stretch ${s.stretch.toFixed(2)}, squash ${s.squash.toFixed(2)}, radius ${s.radius.toFixed(2)}; frames past a line, summed over bones and measures, ${(s.faults * 100).toFixed(1)}%`);
  }
  console.log(table(results));
  for (const r of results) {
    console.log(`\n${r.label}, where each worst happened:`);
    for (const [b, w] of Object.entries(r.worst)) console.log(`  ${b.padEnd(14)} ${['stretch', 'squash', 'radius'].map((k) => w[k] ? `${k} ${w[k].v.toFixed(2)} (${w[k].clip} @${w[k].t.toFixed(2)}s)` : '').join('  ')}`);
  }
  if (json) writeFileSync(json, JSON.stringify(results.map(({ file, label, clips, frames, worst }) => ({ file, label, clips, frames, worst, summary: summary({ worst }) })), null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
