// A district's lot table as one file, so it can be written ahead of time, kept
// on the device or fetched, and handed to the shader without running the rules:
// the same table whether it was baked on a build machine or made a moment ago
// in a worker. Little-endian: 'CTY1', the header's length, the header (JSON:
// the district's address, the rules' version, sizes and uniforms), padding to
// four bytes, then the directory and the lots as 32-bit floats.
import { LOTS_WIDE, LOT_TEXELS } from './pack.js';

// Raised when the rules change what a table holds: an older file is not read.
// 2: a lot's roof plant follows it (roofs.js).
export const RULES = 2;
const MAGIC = 0x31595443; // 'CTY1'

// The name a district's table is kept under: its world, its address, the rules.
export const tableName = (world, district) => `${world}/r${RULES}/${district.f}-${district.i}-${district.j}.cty`;

export function encodeTable(packed, district, world = '') {
  const used = packed.count * LOT_TEXELS * 4;
  const header = new TextEncoder().encode(JSON.stringify({ rules: RULES, world, at: [district.f, district.i, district.j], id: district.id, dirSize: packed.dirSize, count: packed.count, uniforms: packed.uniforms }));
  const pad = (4 - (header.length % 4)) % 4, start = 8 + header.length + pad;
  const out = new ArrayBuffer(start + (packed.dir.length + used) * 4), view = new DataView(out);
  view.setUint32(0, MAGIC, true); view.setUint32(4, header.length, true);
  new Uint8Array(out, 8, header.length).set(header);
  new Float32Array(out, start, packed.dir.length).set(packed.dir);
  new Float32Array(out, start + packed.dir.length * 4, used).set(packed.lots.subarray(0, used));
  return out;
}

// The table a file holds, as `packDistrict` gives it, or null when the file is
// not one or was written by other rules.
export function decodeTable(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== MAGIC) return null;
  const length = view.getUint32(4, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)));
  if (header.rules !== RULES) return null;
  const start = 8 + length + ((4 - (length % 4)) % 4), [ni, nj] = header.dirSize, used = header.count * LOT_TEXELS * 4;
  const high = Math.max(1, Math.ceil(header.count * LOT_TEXELS / LOTS_WIDE)), lots = new Float32Array(LOTS_WIDE * high * 4);
  lots.set(new Float32Array(buffer, start + ni * nj * 16, used));
  return { ...header, dir: new Float32Array(buffer.slice(start, start + ni * nj * 16)), lots, lotsSize: [LOTS_WIDE, high] };
}
