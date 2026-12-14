// The hero A-wing's files, made from the owner's Meshy export (2026-12-14:
// 1,892,334 triangles, an 8,192 colour map, 4,096 normal and
// metal-roughness maps, 104.5 MB, kept by the owner: it is over what the
// repository takes in one file).
//
//   node scripts/awing-hero.mjs <the export.glb> [out dir]
//   node scripts/awing-hero.mjs --refit [out dir]
//       the files already cut, their normal maps turned green up where
//       they came green down (no export needed: what 2026-12-14's were)
//
// Writes, under public/models/galaxy/hero/ by default:
//   awing.glb       the mesh at TRIS.full, its normal and metal-roughness
//                   maps at 4,096 inside it, its colour beside it
//   awing-hq.webp   the colour map at its own 8,192 (the cruiser's way: a
//                   relative URI, so a pack can leave it out by its suffix)
//   awing.lo.glb    the mesh at TRIS.lo with 1,024 maps inside it
//
// The export's normal map is written green down (DirectX's way), where glTF
// and three read green up, so its panels lit inside out: each cut's map is
// read for its handedness (scripts/lib/normal-handed.mjs) and turned green up
// before it is written.
//
// Docs: docs/assets/awing.md.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { GENERATOR } from './lib/lighter-cuts.mjs';
import { flipGreen, handedness } from './lib/normal-handed.mjs';

export const TRIS = { full: 300_000, lo: 40_000 };
export const MAPS = { full: { colour: 8192, data: 4096 }, lo: { colour: 1024, data: 1024 } };

const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

async function webp(texture, size, quality) {
  const image = await sharp(texture.getImage(), { limitInputPixels: false }).resize(size, size, { kernel: 'lanczos3', withoutEnlargement: true }).webp({ quality, effort: 5, smartSubsample: true }).toBuffer();
  texture.setImage(image).setMimeType('image/webp');
}

// a normal map turned green up if it came green down (or `green` says it
// did: a map cut too small to read, from one that was read); says which it was
async function greenUp(texture, { quality = 92, green = null } = {}) {
  const { data, info } = await sharp(texture.getImage(), { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const read = handedness(data, info.width);
  if ((green ?? read.green) !== 'down') return read;
  flipGreen(data);
  const image = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality, effort: 5, smartSubsample: true }).toBuffer();
  texture.setImage(image).setMimeType('image/webp');
  return { ...read, flipped: true };
}

// A binary glTF with one of its pictures taken out and named by a relative
// URI: the picture's bytes leave the buffer, every later view moves down, and
// the views after the picture's are numbered again. Returns the file's bytes
// and the picture's.
export function beside(glb, imageName, uri) {
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  const bin = glb.subarray(20 + jsonLength + 8, 20 + jsonLength + 8 + glb.readUInt32LE(20 + jsonLength));
  const image = json.images.find((i) => i.name === imageName);
  const gone = image.bufferView;
  const { byteOffset = 0, byteLength } = json.bufferViews[gone];
  const picture = Buffer.from(bin.subarray(byteOffset, byteOffset + byteLength));
  // a meshopt view's bytes are named by its extension (the view itself points
  // at the fallback buffer, which a binary file does not carry)
  const spans = json.bufferViews.flatMap((view) => [view, view.extensions?.EXT_meshopt_compression]).filter((span) => span && span.buffer === 0);
  const next = Math.min(bin.length, ...spans.filter((span) => (span.byteOffset ?? 0) > byteOffset).map((span) => span.byteOffset));
  const cut = next - byteOffset; // the picture and its padding
  for (const span of spans) if ((span.byteOffset ?? 0) > byteOffset) span.byteOffset -= cut;
  json.bufferViews.splice(gone, 1);
  const renumber = (holder) => { if (holder && holder.bufferView > gone) holder.bufferView -= 1; };
  for (const accessor of json.accessors ?? []) { renumber(accessor); renumber(accessor.sparse?.indices); renumber(accessor.sparse?.values); }
  for (const other of json.images) renumber(other);
  delete image.bufferView;
  image.uri = uri;
  const data = Buffer.concat([bin.subarray(0, byteOffset), bin.subarray(next)]);
  json.buffers[0].byteLength = data.length;
  const pad = (bytes, fill) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);
  const text = pad(Buffer.from(JSON.stringify(json)), 0x20);
  const body = pad(data, 0);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + text.length + 8 + body.length, 8);
  const chunk = (bytes, kind) => { const h = Buffer.alloc(8); h.writeUInt32LE(bytes.length, 0); h.writeUInt32LE(kind, 4); return Buffer.concat([h, bytes]); };
  return { glb: Buffer.concat([head, chunk(text, 0x4e4f534a), chunk(body, 0x004e4942)]), picture };
}

async function cut(source, file, tris, maps, { colourBeside } = {}) {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(source);
  await doc.transform(dedup(), weld());
  const ratio = tris / count(doc);
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01, lockBorder: false }), prune());
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const material of doc.getRoot().listMaterials()) {
    material.setName('awing_hull');
    const colour = material.getBaseColorTexture();
    await webp(colour, maps.colour, 90);
    colour.setName('awing_colour');
    await greenUp(material.getNormalTexture(), { quality: 100 }); // (read at the export's own size, before the cut makes it small)
    for (const [name, data] of [['awing_normal', material.getNormalTexture()], ['awing_orm', material.getMetallicRoughnessTexture()]]) {
      await webp(data, maps.data, 92);
      data.setName(name);
    }
  }
  doc.getRoot().listNodes().forEach((n, i) => n.setName(i ? `awing_${i}` : 'awing'));
  // (the light cut stamped as scripts/lighter-cuts.mjs stamps its own, so that
  // script's list, src/lib/three/lighterCuts.js, keeps naming it: the loader
  // fetches it in place of awing.glb at mid and low, lib/three/lighter.js)
  if (!colourBeside) doc.getRoot().getAsset().generator = GENERATOR;
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
  if (colourBeside) {
    const { glb, picture } = beside(Buffer.from(await io.writeBinary(doc)), 'awing_colour', colourBeside);
    writeFileSync(file, glb);
    writeFileSync(join(dirname(file), colourBeside), picture);
  } else await io.write(file, doc);
  return { file, tris: count(doc), bytes: statSync(file).size };
}

// the files already cut, their normal maps read and turned green up (the
// colour, the mesh and the other map as they were: the geometry is decoded
// and written again with the same quantisation)
async function refit(file, { colourBeside, green = null } = {}) {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(file);
  const reads = [];
  for (const material of doc.getRoot().listMaterials()) reads.push(await greenUp(material.getNormalTexture(), { green }));
  const asset = doc.getRoot().getAsset();
  const stamp = !colourBeside && asset.generator !== GENERATOR;
  if (stamp) asset.generator = GENERATOR;
  if (!stamp && !reads.some((r) => r.flipped)) return { file, reads, bytes: statSync(file).size, kept: true };
  if (colourBeside) {
    const { glb, picture } = beside(Buffer.from(await io.writeBinary(doc)), 'awing_colour', colourBeside);
    writeFileSync(file, glb);
    writeFileSync(join(dirname(file), colourBeside), picture);
  } else await io.write(file, doc);
  return { file, reads, bytes: statSync(file).size };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === '--refit') {
  const out = process.argv[3] ?? 'public/models/galaxy/hero';
  const full = await refit(join(out, 'awing.glb'), { colourBeside: 'awing-hq.webp' });
  console.log(full);
  // (the light cut's 1,024 map is too small to read: it is the same export's, so it goes as the full one's did)
  console.log(await refit(join(out, 'awing.lo.glb'), { green: full.reads[0]?.green }));
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const [source, out = 'public/models/galaxy/hero'] = process.argv.slice(2);
  if (!source) throw new Error('usage: node scripts/awing-hero.mjs <the export.glb> [out dir]');
  mkdirSync(out, { recursive: true });
  console.log(await cut(source, join(out, 'awing.glb'), TRIS.full, MAPS.full, { colourBeside: 'awing-hq.webp' }));
  console.log(await cut(source, join(out, 'awing.lo.glb'), TRIS.lo, MAPS.lo));
}
