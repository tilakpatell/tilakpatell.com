// The galaxy's five pickups (public/models/galaxy/pickups.glb, Quaternius's
// Ultimate Space Kit, CC0) given Meshy's PBR paint in place of the kit's 32 px
// palette: each kind's mesh was painted alone (scripts/meshy-imperial.mjs
// retexture pickup-<kind> <its mesh> "<style>", 15 credits each), and is put
// back here in its own place: the painted mesh fitted to the box of the mesh
// it replaces, under the same nodes (`repair` › `repair-fit` › `Pickup_Health`
// and so on), so galaxy/pickupFx.js finds each kind by name and fits it as
// before. Maps at 1,024 (a pickup is a metre across), WebP, meshopt.
//
//   node scripts/pickups-hd.mjs <dir of pickup-<kind>-re.glb> [out.glb]
//
// Docs: docs/superpowers/evidence/tie-remake/2026-12-15-pickups.md.

import { getBounds } from '@gltf-transform/core';
import { dequantize, flatten, join, mergeDocuments, prune, unpartition } from '@gltf-transform/functions';
import { join as path } from 'node:path';
import { io, webReady } from './gen3d/web.mjs';

const KINDS = { repair: 'Pickup_Health', overcharge: 'Pickup_Thunder', rapid: 'Pickup_Bullets', bubble: 'Pickup_Sphere', charge: 'Pickup_Crate' };
const [dir, out = 'public/models/galaxy/pickups.glb'] = process.argv.slice(2);
if (!dir) throw new Error('usage: node scripts/pickups-hd.mjs <dir of pickup-<kind>-re.glb> [out.glb]');

const nio = await io();
const doc = await nio.read('public/models/galaxy/pickups.glb');
await doc.transform(dequantize());
const box = (positions) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], positions[i + k]);
    max[k] = Math.max(max[k], positions[i + k]);
  }
  return { min, max };
};
for (const [kind, nodeName] of Object.entries(KINDS)) {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === nodeName);
  const old = node.getMesh();
  // the mesh it replaces, in its node's own frame
  const was = box(old.listPrimitives().flatMap((p) => [...p.getAttribute('POSITION').getArray()]));
  const painted = await nio.read(path(dir, `pickup-${kind}-re.glb`));
  await painted.transform(dequantize(), flatten(), join());
  const scene = painted.getRoot().listScenes()[0];
  const b = getBounds(scene);
  const size = (x) => x.max.map((v, i) => v - x.min[i]);
  const k = Math.max(...size(was)) / Math.max(...size(b));
  const c0 = b.max.map((v, i) => (v + b.min[i]) / 2), c1 = was.max.map((v, i) => (v + was.min[i]) / 2);
  // the painted mesh's world transform baked into its positions, then fitted to the old box
  const meshNode = painted.getRoot().listNodes().find((n) => n.getMesh());
  const w = meshNode.getWorldMatrix();
  for (const prim of meshNode.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const a = pos.getArray().slice();
    for (let i = 0; i < a.length; i += 3) {
      const [x, y, z] = [a[i], a[i + 1], a[i + 2]];
      const p = [w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]];
      for (let j = 0; j < 3; j++) a[i + j] = (p[j] - c0[j]) * k + c1[j];
    }
    pos.setArray(new Float32Array(a));
    const nrm = prim.getAttribute('NORMAL');
    if (nrm) {
      const n = nrm.getArray().slice();
      for (let i = 0; i < n.length; i += 3) {
        const v = [w[0] * n[i] + w[4] * n[i + 1] + w[8] * n[i + 2], w[1] * n[i] + w[5] * n[i + 1] + w[9] * n[i + 2], w[2] * n[i] + w[6] * n[i + 1] + w[10] * n[i + 2]];
        const l = Math.hypot(...v) || 1;
        for (let j = 0; j < 3; j++) n[i + j] = v[j] / l;
      }
      nrm.setArray(new Float32Array(n));
    }
  }
  const mesh = meshNode.getMesh();
  mesh.listPrimitives().forEach((p) => p.getMaterial()?.setName(`pickup-${kind}`));
  const map = mergeDocuments(doc, painted);
  node.setMesh(map.get(mesh));
  old.dispose();
}
// (the painted documents' own scenes, merged in, are dropped: only the kit's scene is drawn)
const keep = doc.getRoot().listScenes()[0];
for (const s of doc.getRoot().listScenes()) if (s !== keep) s.dispose();
doc.getRoot().setDefaultScene(keep);
await doc.transform(unpartition(), prune());
const { before, after } = await webReady(doc, { tris: 20000, tex: 1024 });
await nio.write(out, doc);
console.log(`${out}: ${Math.round(before)} → ${Math.round(after)} triangles`);
