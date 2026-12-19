// A GLB read as three reads it, in Node, for the tools that pose a rig and
// measure its skin on the CPU (scripts/rig-hilt-grip.mjs, scripts/saber-hands.mjs):
// gltf-transform reads the file (any extension, meshopt decoded), its maps are
// dropped (three in Node has no image decoder, and a skin needs none), and
// three's GLTFLoader parses what is left into a scene of bones and skinned
// meshes, exactly as the browser would build them.
//
//   parseGlb(file) → Promise<GLTF>   file: a path, or the bytes

import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let io = null;
async function ioOf() {
  if (io) return io;
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.ERROR))
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function parseGlb(file) {
  const rw = await ioOf();
  const doc = typeof file === 'string' ? await rw.read(file) : await rw.readBinary(file);
  for (const t of doc.getRoot().listTextures()) t.dispose();
  const glb = await rw.writeBinary(doc);
  return new Promise((ok, no) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no));
}
