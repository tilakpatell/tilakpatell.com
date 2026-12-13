// The gate's lighter models: a copy of each GLB the gate stands in the
// courtyard (src/components/dickansh/gateway.js's MODELS), and the Tiffin
// House's chair and fan for `low` (src/components/dickansh/tiffin/props.js), its parts that
// share a material joined into one draw, welded, and simplified with
// meshoptimizer to about the triangles it is worth from where it is seen,
// its textures, UVs and materials kept as they are. Written beside the
// originals as public/models/dickansh/lod/<name>.glb (a copy in lod/ is
// credited as its original, src/data/modelCredits.json), quantized and
// meshopt-compressed as every GLB here is. The gate loads the copy on the
// tiers its row names (gateway.js's `LO`); the original stays for the rest.
//
//   node scripts/dickansh-lods.mjs            every model below
//   node scripts/dickansh-lods.mjs ganesha    just these
//
// One line per model says what it made.

import { mkdirSync, statSync } from 'node:fs';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, simplifyPrimitive, textureCompress, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

// name → the triangles it is worth, and the error (a fraction of each part's
// size) the simplifier may not pass to get there
const MODELS = {
  // a clay lamp a hand across, on the ground along the path: the whole of it
  diya: { tris: 520, error: 0.02 },
  // the statues at the gate's steps, five metres off at the nearest
  ganesha: { tris: 16000, error: 0.004 },
  nandi: { tris: 8000, error: 0.004 },
  // a palm's trunk, crown and fronds, from ten metres off and more
  palm: { tris: 3600, error: 0.01 },
  // Meshy's tiffin cart (scripts/meshy-gate.mjs): its shape kept, its 2K maps at 1K (`tex`)
  'gate/cart': { tris: 12000, error: 0.004, tex: 1024 },
  // and the plants, the mast and the bell, their maps at 512, a little lighter in shape
  'gate/banana': { tris: 6000, error: 0.004, tex: 512 },
  'gate/mast': { tris: 6000, error: 0.004, tex: 512 },
  'gate/bell': { tris: 4500, error: 0.004, tex: 512 },
  // the Tiffin House's plastic chair and its ceiling fan, on `low` (tiffin/props.js): thirty-two chairs
  // and four fans seen from a few metres, the chair's 3,356 triangles and the fan's 8,000 more than
  // their shapes need there
  'tiffin/chair': { tris: 1200, error: 0.01 },
  'tiffin/fan': { tris: 3000, error: 0.01 },
};
const SRC = 'public/models/dickansh';

const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const trisOf = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);

const want = process.argv.slice(2);
for (const [name, { tris, error }] of Object.entries(MODELS)) {
  if (want.length && !want.includes(name)) continue;
  mkdirSync(`${SRC}/${name.replace(/[^/]+$/, 'lod')}`, { recursive: true });
  const doc = await io.read(`${SRC}/${name}.glb`);
  const from = trisOf(doc);
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld());
  // each part brought down by the same share, so the whole comes to `tris`
  // (tried at a wider error if the first pass stops short)
  for (const e of [error, error * 2, error * 4]) {
    const now = trisOf(doc);
    if (now <= tris * 1.08) break;
    const ratio = tris / now;
    for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: e, lockBorder: false });
  }
  // (tangents no longer fit the simplified surface: three works them out from the normal map's UVs)
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) if (prim.getAttribute('TANGENT')) prim.setAttribute('TANGENT', null);
  // (and its maps no bigger than `tex`, where it says)
  if (MODELS[name].tex) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [MODELS[name].tex, MODELS[name].tex] }));
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  // (beside its original, in a lod/ folder: gate/cart's in gate/lod/)
  const out = `${SRC}/${name.replace(/([^/]+)$/, 'lod/$1')}.glb`;
  await io.write(out, doc);
  const draws = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).length;
  console.log(`${name.padEnd(8)} ${String(from).padStart(6)} → ${String(trisOf(doc)).padStart(6)} triangles, ${draws} draw${draws === 1 ? '' : 's'}, ${Math.round(statSync(`${SRC}/${name}.glb`).size / 1024)} → ${Math.round(statSync(out).size / 1024)} KB`);
}
