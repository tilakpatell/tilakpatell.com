// A ship's model as Houdini can read it, for the burn's bake (scripts/houdini/ships/entry_burn_bake.py):
// its meshes decoded from meshopt, its textures and materials dropped (the bake wants the shape alone),
// written as a plain GLB. Houdini's glTF importer stops on EXT_meshopt_compression.
//
//   node scripts/ships/entry-hull.mjs <model.glb> <out.glb>

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const [from, to] = process.argv.slice(2);
if (!from || !to) {
  console.error('usage: node scripts/ships/entry-hull.mjs <model.glb> <out.glb>');
  process.exit(2);
}
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const root = doc.getRoot();
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setMaterial(null);
for (const t of root.listTextures()) t.dispose();
for (const m of root.listMaterials()) m.dispose();
for (const e of root.listExtensionsUsed()) e.dispose();
await doc.transform(prune());
await io.write(to, doc);
const tris = root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
console.log(`${to}: ${root.listMeshes().length} meshes, ${Math.round(tris)} triangles`);
