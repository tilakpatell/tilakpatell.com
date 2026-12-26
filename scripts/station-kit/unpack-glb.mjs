// Tripo's exports come meshopt-compressed and quantised, which Blender's
// glTF importer does not read: this writes the same model plain (float
// positions, no meshopt), so scripts/station-kit/tank_compare.py can measure
// and render it like the others. Nothing about the model changes.
//
//   node scripts/station-kit/unpack-glb.mjs <in.glb> <out.glb>

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) {
  if (e.extensionName === 'EXT_meshopt_compression' || e.extensionName === 'KHR_mesh_quantization') e.dispose();
}
await io.write(out, doc);
console.log(`wrote ${out}`);
