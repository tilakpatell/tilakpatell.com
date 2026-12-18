// Decode EXT_meshopt_compression + KHR_mesh_quantization + KHR_texture_basisu (KTX2 -> PNG)
// using already-installed packages in C:/Users/tilak/src/tilakpatell.com/node_modules.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const NM = 'C:/Users/tilak/src/tilakpatell.com/node_modules';
const req = createRequire(import.meta.url);
const { NodeIO } = req(`${NM}/@gltf-transform/core`);
const { ALL_EXTENSIONS } = req(`${NM}/@gltf-transform/extensions`);
const { MeshoptDecoder } = req(`${NM}/meshoptimizer`);
const { unpartition, dequantize } = req(`${NM}/@gltf-transform/functions`);
const BASISU_EXE = `${NM}/basisu/bin/win/x64_sse/basisu.exe`;

async function decodeOne(inPath, outPath, tmpDir) {
  fs.mkdirSync(tmpDir, { recursive: true });
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  const doc = await io.read(inPath);
  const root = doc.getRoot();

  // Transcode every KTX2 texture to PNG via local basisu.exe
  let idx = 0;
  for (const tex of root.listTextures()) {
    const mime = tex.getMimeType();
    if (mime === 'image/ktx2') {
      const ktxFile = path.join(tmpDir, `tex_${idx}.ktx2`);
      const outPrefix = path.join(tmpDir, `tex_${idx}`);
      const imgBytes = tex.getImage();
      fs.writeFileSync(ktxFile, imgBytes);
      // Decode KTX2 -> PNG inside tmpDir (basisu writes unpacked PNGs to cwd)
      execFileSync(BASISU_EXE, ['-unpack', '-no_ktx', '-file', ktxFile], { stdio: 'pipe', cwd: tmpDir });
      // Pick level-0 RGBA32 PNG (fallback to any level-0 RGBA/RGB PNG)
      const pngs = fs.readdirSync(tmpDir).filter(f => f.startsWith(`tex_${idx}_unpacked_`) && f.endsWith('.png'));
      const chosen = pngs.find(f => f.includes('_RGBA32_0_0_')) || pngs.find(f => f.includes('_rgba_') && f.includes('_0_0_')) || pngs.find(f => f.includes('_rgb_') && f.includes('_0_0_')) || pngs[0];
      if (chosen) {
        tex.setImage(fs.readFileSync(path.join(tmpDir, chosen)));
        tex.setMimeType('image/png');
        for (const f of pngs) fs.unlinkSync(path.join(tmpDir, f));
      } else {
        throw new Error(`basisu produced no PNG for ${ktxFile}`);
      }
      fs.unlinkSync(ktxFile);
      idx++;
    }
  }

  // Drop meshopt & basisu & quantization extensions so Blender 5.2 imports cleanly!
  await doc.transform(dequantize());
  for (const ext of root.listExtensionsUsed()) {
    const n = ext.extensionName;
    if (n === 'EXT_meshopt_compression' || n === 'KHR_texture_basisu' || n === 'KHR_mesh_quantization') {
      ext.dispose();
    }
  }

  await io.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`DECODED_OK ${path.basename(inPath)} -> ${path.basename(outPath)} (${idx} ktx2->png, ${(sz/1e6).toFixed(2)} MB)`);
}

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const inp = args[i], outp = args[i + 1];
  const tmp = path.join(path.dirname(outp), '_ktx_tmp_' + path.basename(outp, '.glb'));
  await decodeOne(inp, outp, tmp);
  fs.rmSync(tmp, { recursive: true, force: true });
}
