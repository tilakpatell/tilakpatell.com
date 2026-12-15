// A built cut of a 2017 model with every map the bucket holds larger put back
// at its native size: each texture of the GLB is found in the owner's texture
// library (library/texlib.jsonl, by its name) and, where the game's own map is
// larger than the one in the file (the web tier capped them at 2,048; the
// X-wing's wings, the Y-wing's body and wings and the ARC-170's and V-wing's
// fuselages are 4,096), replaced by the library's master (library/masters/,
// or library/derived/textures/ for a `__normal` or `__orm_` map) encoded as
// UASTC KTX2 with its mips, stamped sRGB or linear as the game says. The
// geometry, the materials and every other map are left as they are.
// docs/assets/bucket-best.md.
//
//   node scripts/bf2017-native-up.mjs <in.glb> <out.glb> [--root lab/assets/bf2017-bucket] [--dry]
//
// The keys: R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (or R2_ACCESS_KEY and
// R2_SECRET_KEY) from the environment, never printed; the library's files are
// kept under --root as the bucket names them.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { listTextureSlots } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/args.mjs';
import { bucketEnv, objectUrl } from './lib/bucket.mjs';
import { encodeImage, roleOf } from './ktx2.mjs';
import { slotTransfer, wantedTransfer, withTransfer } from './lib/ktx2-colour.mjs';
import { libraryKey } from './lib/bf2017-masters.mjs';
import { modelFaults } from './lib/model-faults.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// a texture's name in the file → its stem and the stem of the game's map it is made from
export function stemsOf(name) {
  const stem = String(name).replace(/\.(ktx2|png|webp|jpe?g)$/, '');
  return { stem, source: stem.replace(/__(normal|orm_[0-9a-f]+)$/, '') };
}

// the library row of a map by its stem (texlib's paths, by their last part); null where two folders share a name
export function indexByStem(rows) {
  const by = new Map();
  for (const r of rows) {
    const s = r.path.split('/').pop();
    by.set(s, by.has(s) ? null : r);
  }
  return by;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const [input, output] = flags._;
  const root = flags.root ?? join(ROOT, 'lab/assets/bf2017-bucket');
  const env = bucketEnv({ R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID ?? process.env.R2_ACCESS_KEY, R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY ?? process.env.R2_SECRET_KEY });
  if (!env) throw new Error('no R2 keys in the environment');
  const get = async (key) => {
    const local = join(root, key);
    if (existsSync(local)) return readFileSync(local);
    const r = await env.fetch(objectUrl('bf2017-assets', key));
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    mkdirSync(dirname(local), { recursive: true });
    writeFileSync(local, b);
    return b;
  };
  const texlib = (await get('library/texlib.jsonl')).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const byStem = indexByStem(texlib);
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(input);
  let n = 0;
  for (const t of doc.getRoot().listTextures()) {
    const { stem, source } = stemsOf(t.getName() || t.getURI());
    const row = byStem.get(source);
    const [w] = t.getSize() ?? [0];
    if (!row) continue;
    const native = Math.max(row.width, row.height);
    if (native <= w) continue;
    const key = libraryKey(`web/textures/${row.path.replace(/[^/]+$/, '')}${stem}.ktx2`);
    console.log(`${stem}: ${w} → ${native}  (${key})`);
    if (flags.dry) continue;
    const png = await get(key);
    if (!png) {
      console.log(`  not in the library: ${key}`);
      continue;
    }
    const slots = listTextureSlots(t);
    const said = wantedTransfer(`${stem}.ktx2`);
    const colour = said ? said === 'srgb' : slots.some((s) => slotTransfer(s) === 'srgb');
    const role = colour ? 'color' : roleOf(slots) === 'color' ? 'other' : roleOf(slots);
    const { ktx2 } = await encodeImage(png, { role });
    const stamped = withTransfer(Buffer.from(ktx2), colour ? 'srgb' : 'linear');
    t.setImage(new Uint8Array(stamped.buffer, stamped.byteOffset, stamped.length)).setMimeType('image/ktx2');
    n++;
  }
  if (flags.dry) return;
  if (n) doc.createExtension(KHRTextureBasisu).setRequired(true);
  // (refused, not written, with a missing or unbound map: lib/model-faults.mjs)
  const faults = modelFaults(doc);
  if (faults.length) throw new Error(`${input}: not fit to serve\n  ${faults.join('\n  ')}`);
  mkdirSync(dirname(output), { recursive: true });
  await io.write(output, doc);
  console.log(`${n} maps at their native size → ${output}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
