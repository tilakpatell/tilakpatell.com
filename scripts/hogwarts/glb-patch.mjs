// Edits a GLB's JSON in place and appends new images to its binary chunk,
// leaving every byte of the geometry, the skins and the animations (meshopt
// and all) exactly as it was.
//
//   readGlb(file) -> { json, bin }          bin: the BIN chunk's data, unpadded to its own length
//   writeGlb(file, json, bin)               padded and re-chunked
//   addWebp(doc, bytes, name) -> imageIndex
//   webpTexture(doc, image, sampler) -> textureIndex       declared through EXT_texture_webp
//   imageBytes(doc, imageIndex) -> Buffer | null           a plain (uncompressed) bufferView's bytes
//   declareWebp(json) -> number             textures given the extension (a plain source holding WebP)
//   zeroUv(json, material) -> number        TEXCOORD_0 (all zero, no bytes) on the primitives that lack one
//   wideVec3(json) -> [{ attribute, componentType }]       NORMAL/TANGENT/COLOR_0 as 8/16-bit VEC3
import { readFileSync, writeFileSync } from 'node:fs';

const WEBP = 'EXT_texture_webp';
const pad = (n) => (4 - (n % 4)) % 4;

export function readGlb(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'glTF' || b.readUInt32LE(4) !== 2) throw new Error(`${file}: not a glTF 2 binary`);
  const jsonLen = b.readUInt32LE(12);
  if (b.toString('ascii', 16, 20) !== 'JSON') throw new Error(`${file}: no JSON chunk first`);
  const json = JSON.parse(b.toString('utf8', 20, 20 + jsonLen));
  let bin = Buffer.alloc(0);
  const at = 20 + jsonLen;
  if (at < b.length) {
    if (b.toString('ascii', at + 4, at + 8) !== 'BIN\0') throw new Error(`${file}: second chunk is not BIN`);
    bin = b.subarray(at + 8, at + 8 + b.readUInt32LE(at));
  }
  return { json, bin, size: b.length };
}

export function writeGlb(file, json, bin) {
  const body = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.concat([body, Buffer.alloc(pad(body.length), 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc(pad(bin.length))]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonChunk.length + (binChunk.length ? 8 + binChunk.length : 0), 8);
  head.writeUInt32LE(jsonChunk.length, 12);
  head.write('JSON', 16, 'ascii');
  const parts = [head, jsonChunk];
  if (binChunk.length) {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(binChunk.length, 0);
    h.write('BIN\0', 4, 'latin1');
    parts.push(h, binChunk);
  }
  const out = Buffer.concat(parts);
  writeFileSync(file, out);
  return out.length;
}

export function imageBytes(doc, index) {
  const im = doc.json.images?.[index];
  const bv = im?.bufferView != null ? doc.json.bufferViews[im.bufferView] : null;
  if (!bv || bv.extensions?.EXT_meshopt_compression || bv.buffer !== 0) return null;
  const at = bv.byteOffset ?? 0;
  return doc.bin.subarray(at, at + bv.byteLength);
}

export function addWebp(doc, bytes, name) {
  const { json } = doc;
  const at = doc.bin.length + pad(doc.bin.length);
  doc.bin = Buffer.concat([doc.bin, Buffer.alloc(pad(doc.bin.length)), bytes]);
  (json.bufferViews ??= []).push({ buffer: 0, byteOffset: at, byteLength: bytes.length });
  (json.images ??= []).push({ name, mimeType: 'image/webp', bufferView: json.bufferViews.length - 1 });
  json.buffers[0].byteLength = doc.bin.length + pad(doc.bin.length);
  return json.images.length - 1;
}

export function webpTexture(doc, image, sampler) {
  const t = { extensions: { [WEBP]: { source: image } } };
  if (sampler != null) t.sampler = sampler;
  (doc.json.textures ??= []).push(t);
  return doc.json.textures.length - 1;
}

export function declareWebp(json) {
  const isWebp = (i) => json.images?.[i]?.mimeType === 'image/webp';
  let n = 0;
  for (const t of json.textures ?? []) {
    if (t.source != null && isWebp(t.source) && !t.extensions?.[WEBP]) {
      (t.extensions ??= {})[WEBP] = { source: t.source };
      delete t.source;
      n++;
    }
  }
  const uses = (json.textures ?? []).some((t) => t.extensions?.[WEBP]) || (json.images ?? []).some((im) => im.mimeType === 'image/webp');
  if (uses) {
    json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), WEBP])].sort();
    // no PNG/JPEG fallback is written, so a reader without WebP cannot show these textures
    if ((json.textures ?? []).every((t) => t.source == null || !t.extensions?.[WEBP])) json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), WEBP])].sort();
  }
  return n;
}

export function wideVec3(json) {
  const out = [];
  for (const m of json.meshes ?? [])
    for (const p of m.primitives ?? [])
      for (const name of ['NORMAL', 'TANGENT', 'COLOR_0']) {
        const a = json.accessors?.[p.attributes?.[name]];
        if (a && a.type === 'VEC3' && [5120, 5121, 5122, 5123].includes(a.componentType)) out.push({ attribute: name, componentType: a.componentType });
      }
  return out;
}

// An accessor with no bufferView reads as zeros (glTF 2.0 §3.6.2.3), so a flat map costs the primitive no bytes.
export function zeroUv(json, material) {
  let n = 0;
  for (const m of json.meshes ?? [])
    for (const p of m.primitives ?? []) {
      if (p.material !== material || p.attributes.TEXCOORD_0 != null) continue;
      (json.accessors ??= []).push({ componentType: 5126, count: json.accessors[p.attributes.POSITION].count, type: 'VEC2' });
      p.attributes.TEXCOORD_0 = json.accessors.length - 1;
      n++;
    }
  return n;
}
