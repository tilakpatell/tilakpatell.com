// Sting's GLB, packed: welded, pruned and meshopt-compressed in place.
//   node scripts/middleearth/pack_sting.mjs
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const FILE = fileURLToPath(new URL('../../public/models/middleearth/sting.glb', import.meta.url));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(FILE);
// Bake tarnish along the silver wire and worn bands around the leather.
// Use object-space coordinates so coincident vertices agree across UV seams.
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const material = prim.getMaterial().getName();
    if (material !== 'Silver' && material !== 'Leather') continue;
    const pos = prim.getAttribute('POSITION');
    const colours = new Uint8Array(pos.getCount() * 3);
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, []);
      const grain = Math.sin(370 * x + 213 * y) * Math.cos(291 * z - 157 * y);
      const wear = 0.5 + 0.3 * grain + 0.2 * Math.sin(920 * y + 90 * x);
      const tint = material === 'Silver' ? [0.16, 0.19, 0.23] : [0.29, 0.36, 0.42];
      colours.set(tint.map((loss) => Math.round(255 * (1 - loss * wear))), 3 * i);
    }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(colours)
      .setNormalized(true).setBuffer(pos.getBuffer()));
  }
}
await doc.transform(weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(FILE, doc);
console.log('sting.glb', statSync(FILE).size, 'bytes');
