// The clip-only GLBs (a skeleton's clips, no mesh: public/games/meshy's
// act-*, ual-*, clips-*, the casts' idle, walk and run) meshopt-compressed,
// as every model with a mesh already is. Lossless: each accessor is written
// back as it was read, with no quantising filter, so a finger or a foot
// keeps every key it had (the decoded arrays are compared before a file is
// replaced). The site's loader decodes meshopt for every GLB
// (src/lib/three/gltf.js), so nothing else changes.
//
//   node scripts/clip-compress.mjs [--dry]

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const dry = process.argv.includes('--dry');

const walk = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (!/^(battlefront|bf2017|bf2-web)$/i.test(e.name)) walk(p, out);
    } else if (e.name.endsWith('.glb')) out.push(p);
  }
  return out;
};

const jsonOf = (b) => JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
const arrays = (doc) => doc.getRoot().listAccessors().map((a) => Buffer.from(a.getArray().buffer, a.getArray().byteOffset, a.getArray().byteLength));

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

let n = 0;
let before = 0;
let after = 0;
for (const f of walk(PUBLIC)) {
  const b = readFileSync(f);
  if (b.readUInt32LE(0) !== 0x46546c67) continue;
  const j = jsonOf(b);
  if (j.meshes?.length || !j.animations?.length || (j.extensionsUsed ?? []).includes('EXT_meshopt_compression')) continue;
  const doc = await io.readBinary(new Uint8Array(b));
  const was = arrays(doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = Buffer.from(await io.writeBinary(doc));
  const back = arrays(await io.readBinary(new Uint8Array(out)));
  if (back.length !== was.length || back.some((a, i) => !a.equals(was[i]))) throw new Error(`${relative(PUBLIC, f)}: the clips changed in the round trip`);
  if (out.length >= b.length) continue;
  n += 1;
  before += b.length;
  after += out.length;
  if (!dry) writeFileSync(f, out);
}
console.log(`${n} clip files${dry ? ' (dry)' : ''}: ${(before / 1e6).toFixed(1)} MB → ${(after / 1e6).toFixed(1)} MB`);
