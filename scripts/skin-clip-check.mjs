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
//   flip     the share of the bone's triangles turned inside out: a fold
//            that pushes skin through itself shows a triangle's back,
//            which is not drawn, so the dark behind shows as a crack
//
// A vertex counts for the bone whose line it lies nearest at bind (a leaf,
// the hand or the toe, carried on past its joint), read off the mesh and
// the skeleton alone, so two weightings of one file are judged by the
// same regions.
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
//   segmentsOf(bones), nearestSegment(p, segs), isHelper(name, hasChild): the regions (pure)
//   parse(file) → a glTF as three reads it, its maps left out; srcImport(rel) → a module of src/, read as Vite reads it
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
export const LINES = { stretch: 4, squash: 1 / 3, radius: 0.5, flip: 0.002 };
export const KINDS = ['stretch', 'squash', 'radius', 'flip'];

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

// Each bone's line, as a region is read: to its child (the head's runs to
// its helper end, the crown); a leaf, the hand or the toe, carried on past
// its joint by half its parent's length; a helper (an end or the face's
// marker) no region at all. bones: [{ at, end (its child's place), real, child, parent }]
export function segmentsOf(bones) {
  return bones.map((b) => {
    if (!b.real) return null;
    if (b.child >= 0) return [b.at, b.end];
    if (b.parent < 0) return [b.at, b.at];
    const par = bones[b.parent].at, a = b.at;
    return [a, [a[0] + (a[0] - par[0]) * 0.5, a[1] + (a[1] - par[1]) * 0.5, a[2] + (a[2] - par[2]) * 0.5]];
  });
}
// The index of the segment nearest a point (nulls skipped).
export function nearestSegment(q, segs) {
  let best = -1, bd = Infinity;
  segs.forEach((s, k) => { if (!s) return; const d = segmentDistance(q, s[0], s[1]); if (d < bd) { bd = d; best = k; } });
  return best;
}
// A bone that ends a chain only to mark a place (Meshy's head_end and headfront, Mixamo's _End).
export const isHelper = (name, hasChild) => /(_end|end|front)$/i.test(name) && !hasChild;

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
export const worse = (kind, a, b) => (kind === 'stretch' || kind === 'flip' ? a > b : a < b);

// A bone's frames, one measure: the worst-side 95th percentile and the share past its line.
export function spread(kind, values) {
  const v = Float64Array.from(values).sort();
  const p95 = worse(kind, 2, 1) ? percentile(v, 0.95) : percentile(v, 0.05);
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
export async function parse(file) {
  const doc = await (await ioOf()).read(file);
  for (const t of doc.getRoot().listTextures()) t.dispose(); // (three in Node has no image decoder; a skin needs none)
  const glb = await io.writeBinary(doc);
  return new Promise((ok, no) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no));
}

// The library, read through Node: its modules import one another without
// extensions and read JSON as Vite does, so both are allowed for this run.
export function srcImport(rel) {
  if (!hooked) {
    const hook = `export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (/^\\.\\.?\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }
export async function load(u, c, next) { if (/\\.json$/.test(u)) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`;
    register('data:text/javascript,' + encodeURIComponent(hook));
    hooked = true;
  }
  return import(pathToFileURL(join(ROOT, rel)).href);
}
let hooked = false;
const library = () => srcImport('src/lib/three/clipLibrary.js');

// ── one figure ──

function prepare(gltf) {
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  gltf.scene.updateMatrixWorld(true);
  return meshes.map((m) => {
    const g = m.geometry;
    const pa = g.attributes.position, n = pa.count;
    // the positions as three reads them: a quantized file's are normalized integers, divided out here
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P[i * 3] = pa.getX(i); P[i * 3 + 1] = pa.getY(i); P[i * 3 + 2] = pa.getZ(i); }
    const bones = m.skeleton.bones;
    // the bones a region can be (not the helpers that end a chain), each with its child for its line
    const real = bones.map((b) => !isHelper(b.name, b.children.some((c) => c.isBone)));
    const child = bones.map((b) => bones.indexOf(b.children.find((c) => c.isBone)));
    const index = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    // unique edges
    const seen = new Set(), edges = [];
    for (let k = 0; k + 2 < index.length; k += 3) for (const [a, b] of [[index[k], index[k + 1]], [index[k + 1], index[k + 2]], [index[k + 2], index[k]]]) {
      const key = a < b ? a * n + b : b * n + a;
      if (!seen.has(key)) { seen.add(key); edges.push(a, b); }
    }
    return { m, n, P, top: new Int32Array(n), child, real, index, edges: Uint32Array.from(edges), bones, T: new Float32Array(n * 12) };
  });
}

// three's skinning, flattened for speed: the bind matrix, each bone's
// matrix times its inverse bind, the four weights, the bind's inverse.
// Each vertex's whole matrix is kept too (world · inverse bind · its
// weighted bones), so a triangle can be moved as one of its corners moves.
function skin(mesh, out) {
  const { m, n, T, P: p } = mesh;
  m.skeleton.update();
  const bm = m.skeleton.boneMatrices, g = m.geometry;
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const C = new THREE.Matrix4().multiplyMatrices(m.matrixWorld, m.bindMatrixInverse).elements, B = m.bindMatrix.elements;
  const S = new Float64Array(16), CS = new Float64Array(16);
  for (let i = 0; i < n; i++) {
    S.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (!w) continue;
      const o = si.getComponent(i, k) * 16;
      for (let e = 0; e < 16; e++) S[e] += w * bm[o + e];
    }
    // CS = C · S, then T = CS · B (column-major, affine)
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) CS[c * 4 + r] = C[r] * S[c * 4] + C[4 + r] * S[c * 4 + 1] + C[8 + r] * S[c * 4 + 2] + C[12 + r] * S[c * 4 + 3];
    const t = i * 12;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) T[t + c * 3 + r] = CS[r] * B[c * 4] + CS[4 + r] * B[c * 4 + 1] + CS[8 + r] * B[c * 4 + 2] + CS[12 + r] * B[c * 4 + 3];
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    out[i * 3] = T[t] * x + T[t + 3] * y + T[t + 6] * z + T[t + 9];
    out[i * 3 + 1] = T[t + 1] * x + T[t + 4] * y + T[t + 7] * z + T[t + 10];
    out[i * 3 + 2] = T[t + 2] * x + T[t + 5] * y + T[t + 8] * z + T[t + 11];
  }
  return out;
}

// The share of triangles, by region, turned inside out: each triangle as
// skinned against the same triangle moved whole by its first corner's
// matrix (how it would face had it not folded).
function flips(mesh, posed) {
  const { index, T, top, P: p } = mesh;
  const at = (i, t) => [T[t] * p[i * 3] + T[t + 3] * p[i * 3 + 1] + T[t + 6] * p[i * 3 + 2] + T[t + 9], T[t + 1] * p[i * 3] + T[t + 4] * p[i * 3 + 1] + T[t + 7] * p[i * 3 + 2] + T[t + 10], T[t + 2] * p[i * 3] + T[t + 5] * p[i * 3 + 1] + T[t + 8] * p[i * 3 + 2] + T[t + 11]];
  const normal = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
  const per = new Map();
  for (let k = 0; k + 2 < index.length; k += 3) {
    const a = index[k], b = index[k + 1], c = index[k + 2], t = a * 12;
    const P = (i) => [posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]];
    const got = normal(P(a), P(b), P(c)), want = normal(at(a, t), at(b, t), at(c, t));
    const w = Math.hypot(...want), g = Math.hypot(...got);
    if (w < mesh.tiny) continue; // (a sliver too small to see says nothing)
    const d = (got[0] * want[0] + got[1] * want[1] + got[2] * want[2]) / (w * (g || 1));
    const e = per.get(top[a]) ?? per.set(top[a], [0, 0]).get(top[a]);
    e[1]++;
    if (d < -0.5) e[0]++; // (turned well past edge on: its back shows)
  }
  return per;
}

// Each vertex's region: the bone whose line it lies nearest at bind.
function regions(mesh, bind, lines) {
  const { n, real, top, bones } = mesh;
  const segs = segmentsOf(lines.map(([a], k) => ({ at: a, real: real[k], child: mesh.child[k], parent: bones[k].parent?.isBone ? bones.indexOf(bones[k].parent) : -1, end: lines[k][1] })));
  for (let i = 0; i < n; i++) top[i] = nearestSegment([bind[i * 3], bind[i * 3 + 1], bind[i * 3 + 2]], segs);
  return segs;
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
// the regions' lines as the bones stand now, leaves carried on as at bind
const posedLines = (mesh, segs) => boneLines(mesh).map(([a, c], k) => {
  const s = segs[k];
  if (!s) return [a, c];
  if (mesh.child[k] >= 0) return [a, c];
  // a leaf: its bind extension turned with the bone
  const b = mesh.bones[k], ext = new THREE.Vector3(...s[1]).sub(new THREE.Vector3(...s[0]));
  const q = b.getWorldQuaternion(new THREE.Quaternion()), q0 = mesh.bindQ[k];
  ext.applyQuaternion(q0.clone().invert()).applyQuaternion(q);
  return [a, [a[0] + ext.x, a[1] + ext.y, a[2] + ext.z]];
});

// One pose's numbers, bone by bone: { bone: { stretch, squash, radius } }
function measure(mesh, bind, posed, bindR, posedR, floorLen, floorR, flipped) {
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
    const f = flipped.get(b);
    out[mesh.bones[b].name] = { stretch: percentile(e, 0.999), squash: percentile(e, 0.001), radius: r.length >= 20 ? percentile(r, 0.01) : 1, flip: f && f[1] ? f[0] / f[1] : 0 };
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
  const segs = meshes.map((ms, k) => regions(ms, bind[k], boneLines(ms)));
  meshes.forEach((ms) => { ms.bindQ = ms.bones.map((b) => b.getWorldQuaternion(new THREE.Quaternion())); });
  const bindR = meshes.map((ms, k) => radii(ms, bind[k], segs[k].map((s) => s ?? [[0, 0, 0], [0, 0, 0]])));
  const size = meshes.map((ms, k) => new THREE.Box3().setFromArray(bind[k]).getSize(new THREE.Vector3()).length());
  meshes.forEach((ms, k) => { ms.tiny = (size[k] * 0.001) ** 2; }); // a triangle's doubled area under a millimetre's square on a 1.8 m figure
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
        const r = radii(ms, posed, posedLines(ms, segs[k]));
        const got = measure(ms, bind[k], posed, bindR[k], r, size[k] * 0.002, size[k] * 0.004, flips(ms, posed));
        for (const [bone, v] of Object.entries(got)) for (const kind of KINDS) note(bone, kind, v[kind], name, t);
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
const pct = (x) => (x == null ? '   -  ' : `${(x * 100).toFixed(2)}%`.padStart(6));
const fmtBad = (x) => (x == null ? '  -  ' : `${(x.bad * 100).toFixed(1)}%`.padStart(5));
function table(results) {
  const bones = [...new Set(results.flatMap((r) => Object.keys(r.worst)))].sort((a, b) => regionOf(a).localeCompare(regionOf(b)) || a.localeCompare(b));
  const lines = [];
  const head = ['bone'.padEnd(14), 'joint'.padEnd(8)];
  for (const r of results) head.push(`| ${r.label.padEnd(22).slice(0, 22)}: worst st/sq/rad  p95 st/sq/rad  bad st/sq/rad  flip worst/p95/bad`);
  lines.push(head.join(' '));
  for (const b of bones) {
    const row = [b.padEnd(14), regionOf(b).padEnd(8)];
    for (const r of results) { const w = r.worst[b] ?? {}; row.push(`| ${fmt(w.stretch)}${fmt(w.squash)}${fmt(w.radius)}  ${fmt95(w.stretch)}${fmt95(w.squash)}${fmt95(w.radius)}  ${fmtBad(w.stretch)}${fmtBad(w.squash)}${fmtBad(w.radius)}  ${pct(w.flip?.v)}${pct(w.flip?.p95)}${fmtBad(w.flip)}`); }
    lines.push(row.join(' '));
  }
  return lines.join('\n');
}
// The figure's worst of each, and its faults: past-the-line frames summed over its bones.
export function summary(r) {
  let stretch = 1, squash = 1, radius = 1, flip = 0, faults = 0, folds = 0;
  for (const w of Object.values(r.worst)) {
    if (w.stretch) stretch = Math.max(stretch, w.stretch.v);
    if (w.squash) squash = Math.min(squash, w.squash.v);
    if (w.radius) radius = Math.min(radius, w.radius.v);
    if (w.flip) flip = Math.max(flip, w.flip.v);
    for (const k of ['stretch', 'squash', 'radius']) faults += w[k]?.bad ?? 0;
    folds += w.flip?.bad ?? 0;
  }
  return { stretch, squash, radius, flip, faults, folds };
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
    console.log(`${r.label}: ${r.clips} clips × ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s; worst stretch ${s.stretch.toFixed(2)}, squash ${s.squash.toFixed(2)}, radius ${s.radius.toFixed(2)}, flip ${(s.flip * 100).toFixed(2)}%; frames past a line, summed over bones: stretch, squash and radius ${(s.faults * 100).toFixed(1)}%, folds ${(s.folds * 100).toFixed(1)}%`);
  }
  console.log(table(results));
  for (const r of results) {
    console.log(`\n${r.label}, where each worst happened:`);
    for (const [b, w] of Object.entries(r.worst)) console.log(`  ${b.padEnd(14)} ${KINDS.map((k) => w[k] ? `${k} ${w[k].v.toFixed(2)} (${w[k].clip} @${w[k].t.toFixed(2)}s)` : '').join('  ')}`);
  }
  if (json) writeFileSync(json, JSON.stringify(results.map(({ file, label, clips, frames, worst }) => ({ file, label, clips, frames, worst, summary: summary({ worst }) })), null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
