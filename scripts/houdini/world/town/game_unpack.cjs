// Decode the game's meshopt-compressed GLBs into plain GLBs with no textures, for Houdini.
const { createRequire } = require('module');
const R = createRequire('C:/Users/tilak/src/tilakpatell.com/package.json');
const { NodeIO } = R('@gltf-transform/core');
const { ALL_EXTENSIONS } = R('@gltf-transform/extensions');
const { MeshoptDecoder } = R('meshoptimizer');
const fs = require('fs');
const path = require('path');
(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const dir = process.argv[2];
  const out = process.argv[3];
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
    const b = fs.readFileSync(path.join(dir, f));
    const n = b.readUInt32LE(12);
    const j = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
    delete j.images; delete j.textures; delete j.samplers;
    j.materials = (j.materials || []).map((m) => ({ name: m.name }));
    const drop = (a) => (a || []).filter((e) => e !== 'KHR_texture_basisu');
    j.extensionsUsed = drop(j.extensionsUsed); j.extensionsRequired = drop(j.extensionsRequired);
    const bin = b.subarray(20 + n + 8, 20 + n + 8 + b.readUInt32LE(20 + n));
    const doc = await io.readJSON({ json: j, resources: { '@glb.bin': new Uint8Array(bin) } });
    const root = doc.getRoot();
    for (const t of root.listTextures()) t.dispose();
    for (const e of root.listExtensionsUsed()) e.dispose();
    // quantized positions: bake to float through the node transforms when written
    const { dequantize } = R('@gltf-transform/functions');
    await doc.transform(dequantize());
    await io.write(path.join(out, f), doc);
    console.log(f, 'ok');
  }
})().catch((e) => { console.error(e); process.exit(1); });
