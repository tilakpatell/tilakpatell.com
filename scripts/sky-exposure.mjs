// How dark a sky is and how its stars stand out of it, from a picture (docs/superpowers/evidence/sky/README.md):
//   node scripts/sky-exposure.mjs <image> [<x> <y> <w> <h>]
// Over the square given (the whole picture by default), in luma 0 to 255 of the picture as written:
//   median, p95: the pixels' median and 95th percentile
//   black: the share of pixels at 3 or under (true black on an 8-bit screen)
//   diffuse, bandPeak: the diffuse light, the median of each 8 × 8 block (so a star is not counted), its median and
//     its 99.5th percentile (the band's or a cloud's brightest)
//   gasSat, gasShare: the blocks whose diffuse light stands over 12, their share of the frame and their mean saturation
//     (0 grey-white, 1 a pure colour)
//   stars: the points standing 32 over their floor (a 3 × 3 top over a 5 × 5 floor's least, sky-measure.mjs's count),
//     and starsFaint, those standing 12 over it
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

export async function measureExposure(file, box = null) {
  let img = sharp(file);
  if (box) img = img.extract({ left: box[0], top: box[1], width: box[2], height: box[3] });
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const C = info.channels;
  const n = W * H;
  const L = new Float32Array(n);
  const S = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * C];
    const g = data[i * C + 1];
    const b = data[i * C + 2];
    L[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const hi = Math.max(r, g, b);
    S[i] = hi > 8 ? (hi - Math.min(r, g, b)) / hi : 0;
  }
  const q = (a, p) => {
    const s = Float32Array.from(a).sort();
    return s[Math.min(s.length - 1, Math.floor(p * s.length))];
  };
  const k = 8;
  const D = [];
  const DS = [];
  const block = [];
  for (let y = 0; y + k <= H; y += k)
    for (let x = 0; x + k <= W; x += k) {
      block.length = 0;
      let s = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          block.push(L[(y + j) * W + x + i]);
          s += S[(y + j) * W + x + i];
        }
      block.sort((a, b) => a - b);
      D.push(block[(k * k) >> 1]);
      DS.push(s / (k * k));
    }
  let black = 0;
  for (const v of L) if (v <= 3) black++;
  let sat = 0;
  let gas = 0;
  for (let i = 0; i < D.length; i++)
    if (D[i] > 12) {
      sat += DS[i];
      gas++;
    }
  const at = (i, j) => L[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
  let stars = 0;
  let faint = 0;
  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      const v = at(i, j);
      let top = true;
      for (let dj = -1; dj <= 1 && top; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && at(i + di, j + dj) > v) top = false;
      if (!top) continue;
      let floor = 255;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) floor = Math.min(floor, at(i + di, j + dj));
      if (v - floor > 12) faint++;
      if (v - floor > 32) stars++;
    }
  const r1 = (v) => Number(v.toFixed(1));
  return {
    median: r1(q(L, 0.5)), p95: r1(q(L, 0.95)), black: Number((black / n).toFixed(3)),
    diffuse: r1(q(D, 0.5)), bandPeak: r1(q(D, 0.995)),
    gasSat: gas ? Number((sat / gas).toFixed(2)) : 0, gasShare: Number((gas / D.length).toFixed(3)),
    stars, starsFaint: faint,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, ...box] = process.argv.slice(2);
  if (!file || (box.length !== 0 && box.length !== 4)) {
    console.error('node scripts/sky-exposure.mjs <image> [<x> <y> <w> <h>]');
    process.exit(2);
  }
  console.log(JSON.stringify(await measureExposure(file, box.length ? box.map(Number) : null)));
}
