// One body from the 2017 game's parts: a head, clothes, boots and hands, each a
// GLB that game.mjs brought in whole, all bound to the same 248-joint skeleton
// in the same rest pose (src/lib/three/walrusRig.js). Dressing them is merging
// the files and letting every skin share the first part's joints, matched by
// name, so the body has one skeleton and moves as one. Each part keeps its own
// meshes and materials: eyes, teeth and loose cloth stay separate (rule 3 of
// 7801826634) and the weathering tool finds every material by name.
//
//   node scripts/houdini/world/people/dress.mjs <out.glb> <part.glb> …
//   sharedJoints(skins) → name → the first skin's joint of that name (pure)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

export function sharedJoints(skins) {
  const by = new Map();
  for (const j of skins[0]?.listJoints() ?? []) by.set(j.getName(), j);
  return by;
}

export async function dress(out, parts) {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(parts[0]);
  const scene = doc.getRoot().listScenes()[0];
  for (const p of parts.slice(1)) {
    const map = mergeDocuments(doc, await io.read(p));
    for (const s of doc.getRoot().listScenes()) {
      if (s === scene) continue;
      for (const n of s.listChildren()) scene.addChild(n);
      s.dispose();
    }
    void map;
  }
  const skins = doc.getRoot().listSkins();
  const joints = sharedJoints(skins);
  const missing = new Set();
  for (const skin of skins.slice(1)) {
    const own = skin.listJoints();
    const ibm = skin.getInverseBindMatrices();
    for (const j of own) skin.removeJoint(j);
    for (const j of own) {
      const into = joints.get(j.getName());
      if (!into) missing.add(j.getName());
      skin.addJoint(into ?? j);
    }
    skin.setInverseBindMatrices(ibm);
    skin.setSkeleton(skins[0].getSkeleton());
  }
  // the other parts' skeletons now drive nothing: drop their roots from the scene
  const kept = new Set(skins[0]?.listJoints() ?? []);
  const drop = (n) => {
    for (const c of n.listChildren()) drop(c);
    n.dispose();
  };
  for (const n of scene.listChildren()) {
    if (n.getMesh() || kept.has(n)) continue;
    let used = false;
    n.traverse((c) => (used ||= kept.has(c) || !!c.getMesh()));
    if (!used) drop(n);
  }
  for (const n of doc.getRoot().listNodes()) {
    if (n.getMesh()) n.setName(basename(n.getName()).replace(/_mesh$/, ''));
  }
  // a GLB holds one buffer: every part's data goes into the first
  const [buffer, ...rest] = doc.getRoot().listBuffers();
  for (const a of doc.getRoot().listAccessors()) a.setBuffer(buffer);
  for (const b of rest) b.dispose();
  await doc.transform(prune({ keepLeaves: false }));
  await io.write(out, doc);
  return { joints: joints.size, missing: [...missing], meshes: doc.getRoot().listMeshes().length, materials: doc.getRoot().listMaterials().length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, ...parts] = process.argv.slice(2);
  dress(out, parts)
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
