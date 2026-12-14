// The height of each of the flight ground's scans, for the relief the ground
// draws per pixel up close (src/components/expanse/flight/astraParallax.js).
// The rock and the forest floor are Poly Haven's Rocks Ground 06 and Forest
// Ground 01 (Rob Tuytel, CC0), which publish the scan's measured displacement
// beside the colour and the normals the site already carries: this fetches
// the 4K displacement of each, once, ahead of time, and packs it. The molten
// scan carries its height already (melt.webp's red), which the shader reads
// where it is, so it has no file here. Run
//
//   node scripts/astra-scan-heights.mjs
//
// from any directory, on a machine that can reach dl.polyhaven.org (the
// downloads are kept in scripts/.cache/polyhaven/, which is not committed).
// It writes public/astra/<name>height.webp at 4096 (High and Ultra: the
// scans' own size), -md at 1024 and -sm at 512 (src/lib/detail.js's sizes;
// each texel the mean of the block above it, as scripts/astra-ground-copies.mjs
// makes the scans' copies), a grey lossless WebP, the lowest point 0 and the
// highest 255, and prints each file's size and SHA-256 as
// scripts/astra-assets.mjs lists them.
//
// It also says how well each height sits on the scan the site ships: the
// correlation of the height's own slopes with the shipped normal map's
// (1 the same surface, 0 unrelated; 0.63 measured for both, 2026-12-14). A
// normal map's green points up the picture and its rows run down it, so the
// comparison takes green the other way; measured on the shipped maps, their
// slopes are then 87 to 97% a height's, and half that with green as stored.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { shrink } from './astra-ground-copies.mjs';

const root = new URL('../public/astra/', import.meta.url);
const cache = new URL('./.cache/polyhaven/', import.meta.url);
const N = 4096;
// name → [Poly Haven's asset, the shipped normal map, how a texel of it gives a slope]
// (the rock stores the slope in red and green; the forest floor a whole normal)
export const SCANNED = {
  strata: ['rocks_ground_06', 'stratanormal', (r, g) => [r, g]],
  forest: ['forrest_ground_01', 'forestnormal', (r, g, b) => { const z = Math.max(0.45, b); return [r / z, g / z]; }],
};

async function fetched(asset) {
  const file = new URL(`${asset}_disp_4k.png`, cache);
  const have = await readFile(file).catch(() => null);
  if (have) return have;
  const url = `https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/${asset}/${asset}_disp_4k.png`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(cache, { recursive: true });
  await writeFile(file, bytes);
  return bytes;
}

// how well a height's own central differences agree with a normal map's slopes, both n × n and wrapping
export function agreement(h, slopes, n) {
  let ab = 0, aa = 0, bb = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) / 2;
      const dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) / 2;
      // (the shader leans the normal by the stored pair, so the ground falls that way; green is up the picture)
      const gx = -slopes[i * 2], gy = slopes[i * 2 + 1];
      ab += dx * gx + dy * gy;
      aa += dx * dx + dy * dy;
      bb += gx * gx + gy * gy;
    }
  return ab / Math.sqrt(aa * bb);
}

// a grey RGB8 image of n × n from heights, the lowest 0 and the highest 255
function grey(h, n) {
  let lo = Infinity, hi = -Infinity;
  for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const out = Buffer.alloc(n * n * 3);
  for (let i = 0; i < n * n; i++) out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = Math.round((255 * (h[i] - lo)) / (hi - lo));
  return out;
}

async function write(name, rgb) {
  for (const [tag, size] of [['', N], ['-md', 1024], ['-sm', 512]]) {
    const data = size === N ? rgb : shrink(rgb, N, N, N / size);
    const file = await sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ lossless: true, effort: 6 }).toBuffer();
    await writeFile(new URL(`${name}height${tag}.webp`, root), file);
    console.log(`  '${name}height${tag}.webp': [${size}, ${size}, ${file.length}, '${createHash('sha256').update(file).digest('hex')}'],`);
  }
}

async function main() {
  for (const [name, [asset, normal, slopeOf]] of Object.entries(SCANNED)) {
    const image = sharp(await fetched(asset));
    const { width, height } = await image.metadata();
    if (width !== N || height !== N) throw new Error(`${asset}: expected ${N} × ${N}`);
    // (sixteen bits a texel as published: the first channel, read whole)
    const raw = await image.extractChannel(0).toColourspace('grey16').raw({ depth: 'ushort' }).toBuffer();
    const h = new Float64Array(new Uint16Array(raw.buffer, raw.byteOffset, N * N));
    await write(name, grey(h, N));
    // the fit, at 1024: the height against the shipped normal map
    const n = 1024, k = N / n;
    const low = new Float64Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let s = 0;
        for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += h[(y * k + j) * N + x * k + i];
        low[y * n + x] = s;
      }
    const shipped = sharp(await readFile(new URL(`${normal}.webp`, root)));
    const meta = await shipped.metadata();
    const px = shrink(await shipped.raw().toBuffer(), meta.width, meta.height, meta.width / n);
    const slopes = new Float64Array(n * n * 2);
    for (let i = 0; i < n * n; i++) {
      const [sx, sy] = slopeOf(px[i * 3] / 127.5 - 1, px[i * 3 + 1] / 127.5 - 1, px[i * 3 + 2] / 127.5 - 1);
      slopes[i * 2] = sx;
      slopes[i * 2 + 1] = sy;
    }
    console.log(`  // ${name}: its slopes agree ${agreement(low, slopes, n).toFixed(3)} with ${normal}.webp's`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
