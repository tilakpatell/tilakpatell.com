// node scripts/astra-relief-tiers.mjs: the erosion tile at the sizes Mid and
// Low read from orbit (galaxy/astraOrbit.js), made from the 4096² master
// (scripts/astra-erosion.mjs's relief.webp) and never the other way round.
//
// Each level halves the one above by the mean of its 2 × 2 texels. A box
// keeps the tile toroidal exactly: a kernel wider than the block would need
// texels from across the edge, which an image resize does not wrap. Lossless,
// as the master is: the three channels are height, bare rock and runoff, data.
//
//   relief.webp 4096²  →  relief-sm.webp 2048² (Mid)  →  relief-xs.webp 1024² (Low)
//
// After a run, put each file's bytes and SHA-256 in scripts/astra-assets.mjs.
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = new URL('../public/astra/', import.meta.url);

export function halve(src, w, h, channels = 3) {
  const W = w >> 1, H = h >> 1;
  const out = new Uint8Array(W * H * channels);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < channels; c++) {
        const a = (2 * y * w + 2 * x) * channels + c;
        const b = a + w * channels;
        out[(y * W + x) * channels + c] = (src[a] + src[a + channels] + src[b] + src[b + channels] + 2) >> 2;
      }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const master = sharp(new URL('relief.webp', root).pathname, { limitInputPixels: false });
  const { width, height, channels } = await master.metadata();
  let data = await master.raw().toBuffer();
  let w = width, h = height;
  for (const name of ['relief-sm.webp', 'relief-xs.webp']) {
    data = halve(data, w, h, channels);
    w >>= 1;
    h >>= 1;
    const file = await sharp(data, { raw: { width: w, height: h, channels } }).webp({ lossless: true, effort: 6 }).toBuffer();
    await writeFile(new URL(name, root), file);
    console.log(name, `${w}x${h}`, file.length, 'bytes SHA-256', createHash('sha256').update(file).digest('hex'));
  }
}
