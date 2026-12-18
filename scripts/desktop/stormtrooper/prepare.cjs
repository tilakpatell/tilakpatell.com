// Decode the supplied stormtrooper GLB and its embedded BasisU textures.
// Run: node prepare.cjs <source.glb> <output-dir> <ktx.exe>
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { dequantize } = require('@gltf-transform/functions');
const { MeshoptDecoder } = require('meshoptimizer');
const sourceSha256 = '2fe419352123f2e4ab90b642269e9acf95db78c1759dd161a56e39b0cc143f3c';

async function main(input, output, ktx) {
  if (!input || !output || !ktx) {
    throw new Error('Usage: node prepare.cjs <source.glb> <output-dir> <ktx.exe>');
  }
  const sourceBytes = fs.readFileSync(input);
  const actualSha256 = createHash('sha256').update(sourceBytes).digest('hex');
  if (actualSha256 !== sourceSha256) {
    throw new Error(`Source SHA-256 mismatch: expected ${sourceSha256}, got ${actualSha256}`);
  }
  const source = path.join(output, 'source');
  fs.mkdirSync(source, { recursive: true });
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.readBinary(sourceBytes);
  await document.transform(dequantize());
  for (const texture of document.getRoot().listTextures()) {
    const name = texture.getName();
    if (!/^[a-zA-Z0-9_]+\.ktx2$/.test(name)) {
      throw new Error('Unexpected embedded texture name: ' + name);
    }
    const compressed = path.join(source, name);
    const pngName = name.replace(/\.ktx2$/, '.png');
    const decoded = path.join(source, pngName);
    fs.writeFileSync(compressed, texture.getImage());
    execFileSync(ktx, ['extract', '--transcode', 'rgba8', compressed, decoded], { stdio: 'inherit' });
    texture.setImage(fs.readFileSync(decoded)).setMimeType('image/png').setURI(pngName);
  }
  const removed = new Set(['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_basisu']);
  for (const extension of document.getRoot().listExtensionsUsed()) {
    if (removed.has(extension.extensionName)) extension.dispose();
  }
  await io.write(path.join(source, 'rigged.gltf'), document);
}

main(...process.argv.slice(2)).catch((error) => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
});
