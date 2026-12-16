// The SHORT ships' missing maps, made from their own colour maps
// (scripts/lib/maps-from-colour.mjs), written as each ship's finest cut:
// a new file beside the old with the same mesh, UVs and colour maps, byte
// for byte, and a normal map and a metal-rough map wherever a textured
// material had none. A map the file already has is kept. Untextured
// materials are left as they are (a ship's bare hull keeps the run-time
// plates: galaxy/hullPlates.js). galaxy/models.js's PBR table draws the new
// files on High and Ultra; Mid and Low keep the old ones.
//
//   node scripts/ship-maps-bake.mjs [kind …]     (all of BAKES by default)
//
// Each write is read back and checked against its source: every primitive's
// attributes and indices equal, every colour image the same bytes. Normal
// maps are lossless WebP (the house rule, scripts/deathstar-hd.mjs); the
// metal-rough maps WebP at 90.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightFromColour, metalRoughFromColour, normalFromHeight } from './lib/maps-from-colour.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (url) => join(ROOT, 'public', url);

// kind, the file it is made from, the file it writes, the levels that draw it
// (galaxy/models.js's PBR), and how strongly the height reads (`strength`)
export const BAKES = [
  { kind: 'freighter', from: '/models/galaxy/freighter.glb', to: '/models/galaxy/freighter.pbr.glb', levels: ['ultra', 'high'], strength: 5 },
  { kind: 'acclamator', from: '/models/galaxy/acclamator.glb', to: '/models/galaxy/acclamator.pbr.glb', levels: ['ultra', 'high'], strength: 6 },
  { kind: 'deathstar', from: '/models/universe/death-star.glb', to: '/models/universe/death-star.pbr.glb', levels: ['high'], strength: 6 },
  { kind: 'deathstar', from: '/models/universe/death-star.hq.glb', to: '/models/universe/death-star.hq.pbr.glb', levels: ['ultra'], strength: 6 },
];

let io;
export async function reader() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

async function pixels(texture) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height };
}

const webp = (rgba, w, h, opts) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: w, height: h, channels: 4 } }).webp(opts).toBuffer();

// the new map sampled as the colour map is: its UV set, wrap and filters
function sampleLike(info, like) {
  info.setTexCoord(like.getTexCoord()).setWrapS(like.getWrapS()).setWrapT(like.getWrapT());
  if (like.getMinFilter() != null) info.setMinFilter(like.getMinFilter());
  if (like.getMagFilter() != null) info.setMagFilter(like.getMagFilter());
  if (like.getExtension('KHR_texture_transform')) throw new Error('a colour map with KHR_texture_transform: copy it to the new maps first');
}

// → [{ material, added: ['normal', 'metalRough'], size }]
export async function bakeDocument(doc, { strength = 6 } = {}) {
  const made = [];
  const cache = new Map(); // (a colour map shared by several materials is baked once)
  for (const m of doc.getRoot().listMaterials()) {
    const colour = m.getBaseColorTexture();
    if (!colour) continue;
    const added = [];
    if (!cache.has(colour)) {
      const { rgba, w, h } = await pixels(colour);
      cache.set(colour, { rgba, w, h, normal: null, mr: null });
    }
    const c = cache.get(colour);
    const name = colour.getName() || m.getName();
    if (!m.getNormalTexture()) {
      c.normal ??= doc.createTexture(`${name}_normal_baked`).setMimeType('image/webp').setImage(new Uint8Array(await webp(normalFromHeight(heightFromColour(c.rgba, c.w, c.h), c.w, c.h, { strength }), c.w, c.h, { lossless: true })));
      m.setNormalTexture(c.normal).setNormalScale(1);
      sampleLike(m.getNormalTextureInfo(), m.getBaseColorTextureInfo());
      added.push('normal');
    }
    if (!m.getMetallicRoughnessTexture()) {
      c.mr ??= doc.createTexture(`${name}_metalRough_baked`).setMimeType('image/webp').setImage(new Uint8Array(await webp(metalRoughFromColour(c.rgba, c.w, c.h), c.w, c.h, { quality: 90 })));
      m.setMetallicRoughnessTexture(c.mr).setMetallicFactor(1).setRoughnessFactor(1);
      sampleLike(m.getMetallicRoughnessTextureInfo(), m.getBaseColorTextureInfo());
      added.push('metalRough');
    }
    made.push({ material: m.getName(), added, size: [c.w, c.h] });
  }
  return made;
}

const arrays = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives().map((p) => [p.getIndices(), ...p.listSemantics().sort().map((s) => p.getAttribute(s))].map((a) => (a ? Array.from(a.getArray()) : null))));

// the new file's shape and colour are the source's
export async function sameShapeAndColour(fromPath, toPath) {
  const r = await reader();
  const [a, b] = [await r.read(fromPath), await r.read(toPath)];
  const geometry = JSON.stringify(arrays(a)) === JSON.stringify(arrays(b));
  const colours = (doc) => doc.getRoot().listMaterials().map((m) => m.getBaseColorTexture()?.getImage() ?? null);
  const [ca, cb] = [colours(a), colours(b)];
  const colour = ca.length === cb.length && ca.every((img, i) => (img === null ? cb[i] === null : cb[i] && Buffer.compare(Buffer.from(img), Buffer.from(cb[i])) === 0));
  return { geometry, colour };
}

export async function bake({ from, to, strength }) {
  const r = await reader();
  const doc = await r.read(pub(from));
  const made = await bakeDocument(doc, { strength });
  await r.write(pub(to), doc);
  const same = await sameShapeAndColour(pub(from), pub(to));
  if (!same.geometry || !same.colour) throw new Error(`${to}: not the source's ${same.geometry ? 'colour' : 'shape'}`);
  return made;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2);
  for (const row of BAKES.filter((b) => !only.length || only.includes(b.kind))) {
    const made = await bake(row);
    console.log(`${row.to}: ${made.map((m) => `${m.material} ${m.size.join('×')} +${m.added.join('+') || 'nothing'}`).join('; ')}`);
  }
}
