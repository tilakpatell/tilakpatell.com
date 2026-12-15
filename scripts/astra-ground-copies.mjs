// The flight ground's Astra scans at the sizes Mid and Low draw (src/lib/detail.js:
// 1024 and 512), made from the committed 4096 masters in public/astra/. Run
//
//   node scripts/astra-ground-copies.mjs [--check]
//
// from any directory. Each copy is the master's own mip: every texel the plain
// mean of the 4 × 4 or 8 × 8 block above it, on the encoded samples, which is
// what the graphics chip builds for the master (the scans are loaded as data,
// not colour), so Mid and Low see the picture High sees two and three mips
// down, and a tile still wraps (a block never straddles the edge). Nothing is
// enlarged. The scans are packed lossy, as their masters are; a map named in
// FIELDS (data, not a picture) would be packed lossless.
//
// It prints each copy's size and SHA-256 as scripts/astra-assets.mjs lists
// them. `--check` writes nothing and fails if a committed copy is not what
// its master makes today.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = new URL('../public/astra/', import.meta.url);
export const SIZES = { md: 1024, sm: 512 };
export const SCANS = [
  'strata', 'stratanormal', 'forestfloor', 'forestnormal', 'melt', 'meltgrain',
  'soil/sand', 'soil/sand-normal', 'soil/snow', 'soil/snow-normal', 'soil/gravel', 'soil/gravel-normal',
];
export const FIELDS = [];

// the mean of each k × k block of an RGB8 image w wide
export function shrink(data, w, h, k) {
  const ow = w / k, oh = h / k;
  const out = Buffer.alloc(ow * oh * 3);
  const area = k * k;
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < k; j++) {
        let p = ((y * k + j) * w + x * k) * 3;
        for (let i = 0; i < k; i++, p += 3) {
          r += data[p];
          g += data[p + 1];
          b += data[p + 2];
        }
      }
      const o = (y * ow + x) * 3;
      out[o] = Math.round(r / area);
      out[o + 1] = Math.round(g / area);
      out[o + 2] = Math.round(b / area);
    }
  return out;
}

async function main() {
  const check = process.argv.includes('--check');
  let wrong = 0;
  for (const name of [...SCANS, ...FIELDS]) {
    const lossless = FIELDS.includes(name);
    const master = sharp(await readFile(new URL(`${name}.webp`, root)));
    const { width: w, height: h } = await master.metadata();
    const data = await master.raw().toBuffer();
    if (data.length !== w * h * 3) throw new Error(`${name}: expected RGB8`);
    for (const [tag, size] of Object.entries(SIZES)) {
      if (size >= w) continue; // never enlarged
      const small = shrink(data, w, h, w / size);
      const file = await sharp(small, { raw: { width: size, height: h / (w / size), channels: 3 } })
        .webp(lossless ? { lossless: true, effort: 6 } : { quality: 92, effort: 6, smartSubsample: true })
        .toBuffer();
      const to = new URL(`${name}-${tag}.webp`, root);
      const digest = createHash('sha256').update(file).digest('hex');
      if (check) {
        const have = await readFile(to).catch(() => null);
        const same = have && createHash('sha256').update(have).digest('hex') === digest;
        if (!same) wrong++;
        console.log(same ? 'ok  ' : 'FAIL', `${name}-${tag}.webp`);
      } else {
        await writeFile(to, file);
        console.log(`'${name}-${tag}.webp': [${size}, ${h / (w / size)}, ${file.length}, '${digest}'],`);
      }
    }
  }
  process.exitCode = wrong;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
