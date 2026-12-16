// A map the game binds to a material that a built cut lost (its shader
// graph names it, not the mesh: Leia's light cut's braid caps,
// `mat_Hair_Braids_LODCaps`, drew white for want of
// T_LODCaps_Braids_01_Brown_CM, 2026-12-15) bound back from the owner's
// texture library at its native size: the colour master from
// library/masters/, the normal from library/derived/textures/ (its z rebuilt),
// each UASTC KTX2 with its mips, stamped sRGB or linear. A colour map with
// cut-out alpha (`_cm`, `_ca`) keeps its alpha for the material's mask. The
// ORM map (`--orm`, the library's derived `__orm_<hash>` map: occlusion, roughness,
// metalness in red, green, blue, as glTF reads them) is bound to the material's
// metal-rough and occlusion slots at once, its factors at 1 so the map rules.
// `--material` takes several names, comma-separated, for parts sharing the maps.
// Refused, not written, if the file then has a fault (lib/model-faults.mjs).
//
//   node scripts/bf2017-bind-map.mjs <in.glb> <out.glb> --material <name>
//     [--color <game texture path>] [--normal <game texture path>]
//     [--orm <game texture path>__orm_<hash>] [--root lab/assets/bf2017-bucket]
//
// a game texture path as texlib names it, lower case, e.g.
// characters/heads/texture_shared/hair/braids_01/t_lodcaps_braids_01_brown_cm.
// The keys: R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (or R2_ACCESS_KEY and
// R2_SECRET_KEY) from the environment, never printed.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/args.mjs';
import { bucketEnv, objectUrl } from './lib/bucket.mjs';
import { encodeImage } from './ktx2.mjs';
import { withTransfer } from './lib/ktx2-colour.mjs';
import { modelFaults } from './lib/model-faults.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flags = parseArgs(process.argv.slice(2));
const [input, output] = flags._;
if (!input || !output || !flags.material) throw new Error('usage: bf2017-bind-map.mjs <in.glb> <out.glb> --material <name> [--color <path>] [--normal <path>]');
const root = flags.root ?? join(ROOT, 'lab/assets/bf2017-bucket');
const env = bucketEnv(); // (lib/bucket.mjs's keysOf takes every name the keys go by)
if (!env) throw new Error('no R2 keys in the environment');
const get = async (key) => {
  const local = join(root, key);
  if (existsSync(local)) return readFileSync(local);
  const r = await env.fetch(objectUrl('bf2017-assets', key));
  if (!r.ok) throw new Error(`${r.status} ${key}`);
  const b = Buffer.from(await r.arrayBuffer());
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, b);
  return b;
};

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const names = String(flags.material).split(',');
const materials = names.map((n) => doc.getRoot().listMaterials().find((m) => m.getName() === n) ?? null);
const lost = names.filter((n, i) => !materials[i]);
if (lost.length) throw new Error(`${lost.join(', ')}: no such material in ${input}`);
// one texture a map, shared by every material named
const made = new Map();
const once = (path, role) => made.get(`${role}:${path}`) ?? made.set(`${role}:${path}`, map(path, role)).get(`${role}:${path}`);
const map = async (path, role) => {
  const key = role === 'normal' ? `library/derived/textures/${path}__normal.png` : role === 'orm' ? `library/derived/textures/${path}.png` : `library/masters/${path}.png`;
  const { ktx2 } = await encodeImage(await get(key), { role: role === 'orm' ? 'arm' : role });
  const stamped = withTransfer(Buffer.from(ktx2), role === 'color' ? 'srgb' : 'linear');
  console.log(`${flags.material}: ${role} ← ${key}`);
  return doc.createTexture(`${path.split('/').pop()}${role === 'normal' ? '__normal' : ''}.ktx2`).setImage(new Uint8Array(stamped.buffer, stamped.byteOffset, stamped.length)).setMimeType('image/ktx2');
};
for (const material of materials) {
  if (flags.color) material.setBaseColorTexture(await once(flags.color, 'color'));
  if (flags.normal) material.setNormalTexture(await once(flags.normal, 'normal'));
  if (flags.orm) {
    const orm = await once(flags.orm, 'orm');
    material.setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setMetallicFactor(1).setRoughnessFactor(1);
  }
}
// a map the file carried that no material binds any more is dropped, and one
// bound by an earlier run (the same picture) is kept once
for (const t of doc.getRoot().listTextures()) if (!t.listParents().some((p) => p !== doc.getRoot())) t.dispose();
await doc.transform(dedup({ propertyTypes: ['Texture'] }));
doc.createExtension(KHRTextureBasisu).setRequired(true);
const faults = modelFaults(doc);
if (faults.length) throw new Error(`${input}: not fit to serve\n  ${faults.join('\n  ')}`);
mkdirSync(dirname(output), { recursive: true });
await io.write(output, doc);
console.log(`→ ${output}`);
