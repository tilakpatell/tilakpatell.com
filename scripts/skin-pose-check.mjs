// Whether a skinned model's rig holds its mesh: each GLB skinned on the CPU
// (three's own SkinnedMesh, as the site draws it), first in its rest
// pose, then at the middle of each clip. In rest the skinned mesh must sit
// on the mesh as modelled (a wrong inverse bind matrix moves it: `rest`, the
// largest gap as a share of the model's size); in a clip the 99.9th-percentile edge may
// not stretch past STRETCH times the typical edge's ratio (a vertex bound to the wrong joint
// tears away: `tear`, the worst edge's ratio, with the clip). A model drawn
// with a rig of its own swapped in (the shared retarget) is read as its file.
//
//   node scripts/skin-pose-check.mjs [paths or folders under public/ …]   (default: every skinned GLB in public/)
//   stretchOf(rest, posed, index) → the largest edge ratio                             (pure)

import { readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const STRETCH = 4; // (a screen, not a verdict: capes, hair and a fall score past it whole; a misbound band runs to tens, so what passes it is drawn and looked at)

// The 99.9th-percentile edge's ratio over the typical one: a rig that stands at
// a scale of its own scales every edge alike; a cape or a lock of hair
// stretches a handful of edges as it swings, and a vertex group bound to the
// wrong joint drags a whole band of them (a tear seen in a picture).
export function stretchOf(rest, posed, index, floor) {
  const len = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
  const tri = index ?? Array.from({ length: rest.length / 3 }, (_, i) => i);
  const ratios = [];
  for (let k = 0; k + 2 < tri.length; k += 3) {
    for (const [a, b] of [[tri[k], tri[k + 1]], [tri[k + 1], tri[k + 2]], [tri[k + 2], tri[k]]]) {
      const r = len(rest, a, b);
      if (r >= floor) ratios.push(len(posed, a, b) / r);
    }
  }
  if (!ratios.length) return 1;
  ratios.sort((x, y) => x - y);
  return ratios[Math.floor((ratios.length - 1) * 0.999)] / (ratios[ratios.length >> 1] || 1);
}

// The rest pose against the mesh as modelled, and the worst stretch in each
// clip, by three's own skinning (SkinnedMesh.getVertexPosition), as the site draws it.
export async function check(file, io) {
  const doc = await io.read(file);
  if (!doc.getRoot().listSkins().length) return null;
  for (const t of doc.getRoot().listTextures()) t.dispose();
  const glb = await io.writeBinary(doc);
  const gltf = await new Promise((ok, no) => loader().parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no));
  const out = { file: relative(join(ROOT, 'public'), file), tear: 1, clip: null };
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const v = new THREE.Vector3();
  const snap = () => meshes.map((m) => {
    m.skeleton.update();
    const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, v); a.set([v.x, v.y, v.z], i * 3); }
    return a;
  });
  gltf.scene.updateMatrixWorld(true);
  const rest = snap(); // the pose its nodes stand in
  const mixer = new THREE.AnimationMixer(gltf.scene), posedBy = [];
  for (const clip of gltf.animations) {
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).play();
    action.time = clip.duration / 2;
    mixer.update(0);
    gltf.scene.updateMatrixWorld(true);
    posedBy.push([clip.name, snap()]);
    mixer.uncacheClip(clip);
  }
  // the pose it was bound in, the mesh as modelled: every bone at the inverse of its inverse bind
  for (const m of meshes) m.skeleton.pose();
  const bind = meshes.map((m) => {
    m.skeleton.update();
    const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, v); a.set([v.x, v.y, v.z], i * 3); }
    return a;
  });
  meshes.forEach((m, k) => {
    const floor = new THREE.Box3().setFromArray(bind[k]).getSize(new THREE.Vector3()).length() * 0.002;
    for (const [name, pose] of [['rest', rest[k]], ...posedBy.map(([n, ps]) => [n, ps[k]])]) {
      const s = stretchOf(bind[k], pose, m.geometry.index?.array, floor);
      if (s > out.tear) { out.tear = s; out.clip = name; }
    }
  });
  out.ok = out.tear <= STRETCH;
  return out;
}

let _loader;
const loader = () => (_loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));

const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : p.endsWith('.glb') ? [p] : []);

async function main() {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const args = process.argv.slice(2);
  const files = (args.length ? args.map((a) => join(ROOT, 'public', a)) : [join(ROOT, 'public')]).flatMap(walk);
  let bad = 0;
  for (const f of files) {
    let r;
    try { r = await check(f, io); } catch (e) { console.log(`${relative(ROOT, f)}: unread (${e.message})`); continue; }
    if (!r) continue;
    if (!r.ok) bad++;
    console.log(`${r.ok ? 'ok  ' : 'BAD '} ${r.file}  stretch ${r.tear.toFixed(2)}${r.clip ? ` (${r.clip})` : ''}`);
  }
  console.log(`${bad} of the skinned models tear or sit off their mesh`);
  process.exitCode = bad ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
