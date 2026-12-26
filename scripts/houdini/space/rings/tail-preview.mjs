// An offline look at a baked dust tail (comet_tail.py's .bin): each grain's light splatted onto
// an image from above the orbit's plane and from its side, the star off to the left, tone-mapped
// as a long exposure. A working note, not a frame from the game.
//
//   node scripts/houdini/space/rings/tail-preview.mjs C:/houdini-space/rings/comet/tail-1 [--size 1600x900] [--reach 1.3]
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { parseArgs } from '../../../lib/args.mjs';

const args = parseArgs(process.argv.slice(2));
const base = args._[0];
const [W, H] = (typeof args.size === 'string' ? args.size : '1600x900').split('x').map(Number);
const meta = JSON.parse(await readFile(`${base}.json`, 'utf8'));
const buf = await readFile(`${base}.bin`);
const f = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
// (an ion tail's bake, comet_ion.py's: five floats a point, its length 1, its weight the fifth)
const ion = meta.streamers > 0;
const stride = ion ? 5 : 6;
const wAt = ion ? 4 : 3;
const reach = (ion ? 1 : meta.reach95) * Number(args.reach ?? (ion ? 1.05 : 1.3));

// (x along the image from a little left of the head, the other axis up; half the height each view)
function view(axis) {
  const h = H / 2;
  const img = new Float32Array(W * h);
  const scale = (W * 0.9) / reach;
  for (let i = 0; i < f.length; i += stride) {
    const px = Math.round(W * 0.06 + f[i] * scale);
    const py = Math.round(h / 2 - f[i + axis] * scale);
    if (px < 0 || px >= W || py < 0 || py >= h) continue;
    img[py * W + px] += f[i + wAt];
  }
  return img;
}
const top = view(1);
const side = view(2);
let most = 0;
for (const v of [...top, ...side]) most = Math.max(most, v);
const out = Buffer.alloc(W * H * 3);
const tone = (v) => Math.round(255 * Math.min(1, Math.log1p(v * 4000 / most) / Math.log1p(400)));
[top, side].forEach((img, k) => {
  for (let j = 0; j < img.length; j++) {
    const t = tone(img[j]);
    const o = (k * img.length + j) * 3;
    // (dust warm white; the ions' CO+ blue)
    out[o] = ion ? Math.round(t * 0.45) : t;
    out[o + 1] = Math.round(t * (ion ? 0.7 : 0.94));
    out[o + 2] = ion ? t : Math.round(t * 0.82);
  }
});
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90 }).toFile(`${base}-preview.jpg`);
console.log(`${base}-preview.jpg`);
