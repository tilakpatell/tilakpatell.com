// The faults a model is refused for before it is served (lib/model-faults.mjs:
// a missing or stand-in map, an unbound one, no skin on a weighted mesh, a
// degenerate bind pose, over a quarter of its triangles with no colour map),
// for GLB files on disk; exits 1 on any.
//
//   node scripts/model-faults.mjs <file.glb …>

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { modelFaults } from './lib/model-faults.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
let bad = 0;
for (const file of process.argv.slice(2)) {
  const faults = modelFaults(await io.read(file), { bare: 0.25 });
  console.log(`${file}: ${faults.length ? `${faults.length} faults\n  ${faults.join('\n  ')}` : 'fit to serve'}`);
  if (faults.length) bad++;
}
process.exit(bad ? 1 : 0);
