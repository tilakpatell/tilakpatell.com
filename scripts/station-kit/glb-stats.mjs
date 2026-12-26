// Counts what a GLB holds, for the three-way tank's table: triangles,
// vertices, materials, and each map's size and what it is, read from the file
// itself (meshopt-compressed files included).
//
//   node scripts/station-kit/glb-stats.mjs <file.glb> …

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';
import { MeshoptDecoder } from 'meshoptimizer';
import { statSync } from 'node:fs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const file of process.argv.slice(2)) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  let tris = 0, verts = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const n = p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount();
    tris += n / 3; verts += p.getAttribute('POSITION').getCount();
  }
  const maps = root.listTextures().map((t) => {
    const s = t.getSize();
    const slots = root.listMaterials().flatMap((m) => [['color', m.getBaseColorTexture()], ['metal-rough', m.getMetallicRoughnessTexture()], ['normal', m.getNormalTexture()], ['occlusion', m.getOcclusionTexture()], ['emission', m.getEmissiveTexture()]].filter(([, x]) => x === t).map(([k]) => k));
    return `${slots.join('+') || '?'} ${s?.[0]}×${s?.[1]} ${t.getMimeType()}`;
  });
  const b = getBounds(root.listScenes()[0]);
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(3));
  console.log(JSON.stringify({ file: file.split(/[\\/]/).pop(), MB: +(statSync(file).size / 1e6).toFixed(1), triangles: tris, vertices: verts, materials: root.listMaterials().length, maps, size }));
}
