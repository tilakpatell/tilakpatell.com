// A GLB's numbers read from its head alone: the JSON chunk and the first
// bytes of each embedded picture, so a file in the bucket is measured with a
// few range requests instead of a download (scripts/bucket-best.mjs).
//
// glbJson(bytes) → { json, binStart } | null: the JSON chunk of a GLB's first
//   bytes (null when they are too few: ask for `need` = 20 + the JSON length)
// jsonLength(bytes) → the JSON chunk's length from the first 20 bytes
// trianglesOf(json) → the triangles its meshes draw once each (mode 4, or
//   unset; strips and fans as n − 2), indexed or not
// imageSize(bytes, mime) → { w, h } | null from a picture's first bytes:
//   KTX2, PNG, WebP (VP8, VP8L, VP8X) and JPEG (its first SOF in the bytes)
// imageRanges(json, binStart) → [{ image, start, length, mime }]: where
//   each embedded picture sits in the file

export const jsonLength = (b) => (b.length >= 20 && b.readUInt32LE(0) === 0x46546c67 ? b.readUInt32LE(12) : null);

export function glbJson(b) {
  const n = jsonLength(b);
  if (n == null || b.length < 20 + n) return null;
  return { json: JSON.parse(b.subarray(20, 20 + n).toString('utf8')), binStart: 20 + n + 8 };
}

export function trianglesOf(json) {
  let t = 0;
  for (const mesh of json.meshes ?? []) {
    for (const p of mesh.primitives ?? []) {
      const mode = p.mode ?? 4;
      const count = p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count;
      if (mode === 4) t += Math.floor(count / 3);
      else if (mode === 5 || mode === 6) t += Math.max(0, count - 2);
    }
  }
  return t;
}

export function imageRanges(json, binStart) {
  return (json.images ?? []).flatMap((img, image) => {
    if (img.bufferView == null) return [];
    const v = json.bufferViews[img.bufferView];
    if (v.buffer !== 0) return [];
    return [{ image, start: binStart + (v.byteOffset ?? 0), length: v.byteLength, mime: img.mimeType }];
  });
}

const KTX2 = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb]);

export function imageSize(b) {
  if (b.length >= 28 && b.subarray(0, 8).equals(KTX2)) return { w: b.readUInt32LE(20), h: b.readUInt32LE(24) };
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}
