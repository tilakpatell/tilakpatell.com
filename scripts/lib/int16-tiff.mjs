// A signed 16-bit, single-band, uncompressed TIFF read row by row: what USGS
// publishes its global elevation models as (MOLA, MESSENGER, Magellan). sharp
// reads such a file as unsigned and clips what is under zero, so the rows
// are read here. Classic TIFF, strips or tiles; nothing compressed.
//
//   tiffLayout(buffer of the first 64 kB at least) → { width, height, little, rows: (fd) => generator of Int16Array rows } (see heights)
//   heights(path, w) → Float32Array, w × w/2: the file's values averaged down to w across
//       (whole source texels to a box, then between boxes: never brought up;
//       a texel at −32,768 is a gap in the survey: left out of its box, and a
//       box with nothing in it takes the mean of the whole, so a gap lies level)

import { openSync, readSync, closeSync } from 'node:fs';

const GAP = -32768;
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 16: 8 };

export function readIfd(fd) {
  const head = Buffer.alloc(8);
  readSync(fd, head, 0, 8, 0);
  const little = head.toString('latin1', 0, 2) === 'II';
  const u16 = (b, o) => (little ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (b, o) => (little ? b.readUInt32LE(o) : b.readUInt32BE(o));
  if (u16(head, 2) !== 42) throw new Error('not a classic TIFF');
  const at = u32(head, 4);
  const n = Buffer.alloc(2);
  readSync(fd, n, 0, 2, at);
  const entries = Buffer.alloc(u16(n, 0) * 12);
  readSync(fd, entries, 0, entries.length, at + 2);
  const tags = {};
  for (let i = 0; i < entries.length; i += 12) {
    const tag = u16(entries, i);
    const type = u16(entries, i + 2);
    const count = u32(entries, i + 4);
    const bytes = (SIZE[type] ?? 1) * count;
    let data = entries.subarray(i + 8, i + 12);
    if (bytes > 4) {
      data = Buffer.alloc(bytes);
      readSync(fd, data, 0, bytes, u32(entries, i + 8));
    }
    if (type !== 3 && type !== 4) continue;
    const values = [];
    for (let k = 0; k < count; k++) values.push(type === 3 ? u16(data, k * 2) : u32(data, k * 4));
    tags[tag] = values;
  }
  return { little, tags };
}

// Every row of the image in turn, as Int16Array (a view reused between rows).
export function* rows(fd, { little, tags }) {
  const [width] = tags[256];
  const [height] = tags[257];
  if ((tags[259]?.[0] ?? 1) !== 1) throw new Error('compressed: not read here');
  if (tags[258][0] !== 16 || (tags[277]?.[0] ?? 1) !== 1) throw new Error('not one 16-bit band');
  const fix = (buf) => {
    if (!little) buf.swap16();
    return new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
  };
  if (tags[322]) {
    // tiles: a band of tiles is read, then handed out row by row
    const [tw] = tags[322];
    const [th] = tags[323];
    const across = Math.ceil(width / tw);
    const band = Buffer.alloc(across * tw * th * 2);
    const tile = Buffer.alloc(tw * th * 2);
    const row = Buffer.alloc(width * 2);
    for (let ty = 0; ty * th < height; ty++) {
      for (let tx = 0; tx < across; tx++) {
        readSync(fd, tile, 0, tile.length, tags[324][ty * across + tx]);
        for (let y = 0; y < th; y++) tile.copy(band, (y * across * tw + tx * tw) * 2, y * tw * 2, (y + 1) * tw * 2);
      }
      for (let y = 0; y < th && ty * th + y < height; y++) {
        band.copy(row, 0, y * across * tw * 2, (y * across * tw + width) * 2);
        yield fix(Buffer.from(row));
      }
    }
    return;
  }
  const per = tags[278]?.[0] ?? height;
  const row = Buffer.alloc(width * 2);
  for (let y = 0; y < height; y++) {
    readSync(fd, row, 0, row.length, tags[273][Math.floor(y / per)] + (y % per) * width * 2);
    yield fix(Buffer.from(row));
  }
}

export function heights(path, w) {
  const fd = openSync(path, 'r');
  try {
    const ifd = readIfd(fd);
    const [width] = ifd.tags[256];
    const [height] = ifd.tags[257];
    if (w > width) throw new Error(`${path} is ${width} across: it is not brought up to ${w}`);
    const k = Math.floor(width / w);
    const bw = Math.floor(width / k);
    const bh = Math.floor(height / k);
    const box = new Float64Array(bw * bh);
    const seen = new Uint32Array(bw * bh);
    let y = 0;
    for (const row of rows(fd, ifd)) {
      const by = Math.floor(y / k);
      if (by < bh) {
        for (let x = 0; x < bw * k; x++) {
          if (row[x] === GAP) continue;
          const i = by * bw + Math.floor(x / k);
          box[i] += row[x];
          seen[i]++;
        }
      }
      y++;
    }
    let sum = 0;
    let count = 0;
    for (let i = 0; i < box.length; i++) {
      sum += box[i];
      count += seen[i];
    }
    const mean = count ? sum / count : 0;
    for (let i = 0; i < box.length; i++) box[i] = seen[i] ? box[i] / seen[i] : mean;
    const h = w / 2;
    const out = new Float32Array(w * h);
    for (let oy = 0; oy < h; oy++) {
      const fy = Math.min(bh - 1, ((oy + 0.5) * bh) / h - 0.5);
      const y0 = Math.max(0, Math.floor(fy));
      const y1 = Math.min(bh - 1, y0 + 1);
      const ty = Math.max(0, fy - y0);
      for (let ox = 0; ox < w; ox++) {
        const fx = ((ox + 0.5) * bw) / w - 0.5;
        const x0 = ((Math.floor(fx) % bw) + bw) % bw;
        const x1 = (x0 + 1) % bw;
        const tx = fx - Math.floor(fx);
        const top = box[y0 * bw + x0] * (1 - tx) + box[y0 * bw + x1] * tx;
        const low = box[y1 * bw + x0] * (1 - tx) + box[y1 * bw + x1] * tx;
        out[oy * w + ox] = top * (1 - ty) + low * ty;
      }
    }
    return out;
  } finally {
    closeSync(fd);
  }
}
