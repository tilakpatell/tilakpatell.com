// A compressed GLB (meshopt, quantized, WebP maps) as a plain .gltf with its maps beside it.
//   node glb_plain.cjs IN.glb OUT_DIR/name.gltf
// Then the WebP maps are turned into PNG by street.py (PIL), since Karma reads no WebP.
const { createRequire } = require('module');
const R = createRequire('C:/Users/tilak/src/tilakpatell.com/package.json');
const { NodeIO } = R('@gltf-transform/core');
const { ALL_EXTENSIONS } = R('@gltf-transform/extensions');
const { dequantize } = R('@gltf-transform/functions');
const { MeshoptDecoder } = R('meshoptimizer');
const fs = require('fs');
const path = require('path');
(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(process.argv[2]);
  await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) {
    if (e.extensionName === 'EXT_meshopt_compression' || e.extensionName === 'KHR_mesh_quantization') e.dispose();
  }
  fs.mkdirSync(path.dirname(process.argv[3]), { recursive: true });
  await io.write(process.argv[3], doc);
  console.log('ok', process.argv[3]);
})().catch((e) => { console.error(e); process.exit(1); });
