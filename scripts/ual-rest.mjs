// The rest the UAL bakes were squared onto. scripts/ual-bake.mjs lays each
// clip on Luke with his bones first swung to point the way the mannequin's
// do (preview/ualRetarget.js's `align`), so a baked clip's turns are from
// that swung rest, not from Luke's own: down the back, the neck and the
// head it is the mannequin's build (a neck set forward), and a figure
// played from its own rest stoops and looks at the floor. This prints the
// six bones' swung rest, each in the space the hips turn in, as
// src/lib/three/ualRest.js keeps it for clipLibrary.js's retarget.
//
//   node scripts/ual-rest.mjs [ual1|ual2]     (the pack fetched: scripts/assets-fetch.mjs)

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { keepRest, prepareUal, ualRig } from './preview/ualRetarget.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILT = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head'];
const pack = process.argv[2] ?? 'ual1';
const glbJson = (buf) => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));

// Luke's skeleton at rest, from the GLB's nodes (ual-bake.mjs's restRig)
function restRig(json) {
  const joints = new Set(json.skins.flatMap((s) => s.joints));
  const objs = json.nodes.map((n, i) => {
    const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name ?? `node${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => objs[i].add(objs[c])));
  const root = new THREE.Group();
  for (const i of json.scenes[json.scene ?? 0].nodes) root.add(objs[i]);
  root.updateMatrixWorld(true);
  return root;
}

const buf = await readFile(join(ROOT, 'lab', 'assets', pack, 'Unreal-Godot', `${pack.toUpperCase()}.glb`));
const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', resolve, reject));
const luke = restRig(glbJson(await readFile(join(ROOT, 'public', 'models', 'galaxy', 'crew', 'luke.glb'))));
const P = prepareUal(keepRest(ualRig(gltf)), luke);
const inv = P.tParent.q.clone().invert();
const out = {};
for (const n of BUILT) {
  const own = inv.clone().multiply(P.tRest[n].q);
  const swung = inv.clone().multiply(P.align[n]).multiply(P.tRest[n].q);
  out[n] = swung.toArray().map((v) => +v.toFixed(6));
  console.error(n.padEnd(8), 'swung from his own by', ((own.angleTo(swung) * 180) / Math.PI).toFixed(1), 'deg');
}
console.log(JSON.stringify(out));
