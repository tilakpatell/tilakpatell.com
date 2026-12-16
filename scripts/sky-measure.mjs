// How full and how sharp a sky is, from a picture of it (docs/superpowers/evidence/sky-choices/README.md):
//   node scripts/sky-measure.mjs <image> <x> <y> <w> <h>
// In the square given (pick one with no body in it): the points standing 16 and 32 of 255 over their floor
// (a 3 × 3 top over a 5 × 5 floor), the full width at half height of those standing 32 (pixels, quartiles:
// a crisp star is 1 to 2), how far those stand over their floor (rise: quartile, 90th percentile, most) and how
// many stand 200 over, their colour's saturation at the peak (median: 0 grey-white, 1 pure), and the floor (the
// square's 20th percentile luma) and its median; gas: the share of the square standing 8 of 255 over the floor
// with no star at it, and that light's mean saturation. The Curve's sky, 2026-12-15, a 400 × 300 square: 42 to 59 over
// 16, 34 to 39 over 32, FWHM 1.7 to 1.8, floor 1.
import sharp from 'sharp';

const [file, ...box] = process.argv.slice(2);
if (!file || box.length !== 4) {
  console.error('node scripts/sky-measure.mjs <image> <x> <y> <w> <h>');
  process.exit(2);
}
const [left, top, width, height] = box.map(Number);
const { data, info } = await sharp(file).extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const C = info.channels;
const L = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) L[i] = 0.2126 * data[i * C] + 0.7152 * data[i * C + 1] + 0.0722 * data[i * C + 2];
const at = (i, j) => L[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
const over = { 16: 0, 32: 0 };
const widths = [];
const rises = [];
const sats = [];
const px = (i, j) => { const o = (Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))) * C; return [data[o], data[o + 1], data[o + 2]]; };
for (let j = 1; j < H - 1; j++)
  for (let i = 1; i < W - 1; i++) {
    const v = at(i, j);
    let peak = true;
    for (let dj = -1; dj <= 1 && peak; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && at(i + di, j + dj) > v) peak = false;
    if (!peak) continue;
    let floor = 255;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) floor = Math.min(floor, at(i + di, j + dj));
    const rise = v - floor;
    if (rise > 16) over[16]++;
    if (rise <= 32) continue;
    over[32]++;
    rises.push(rise);
    {
      const [r, g, b] = px(i, j);
      const hi = Math.max(r, g, b);
      sats.push(hi > 0 ? (hi - Math.min(r, g, b)) / hi : 0);
    }
    // (the half height's crossing each way, between whole pixels)
    const half = floor + rise / 2;
    const run = (dx, dy) => {
      for (let k = 1; k <= 4; k++) {
        const a = at(i + dx * (k - 1), j + dy * (k - 1));
        const b = at(i + dx * k, j + dy * k);
        if (b <= half) return k - 1 + (a - half) / Math.max(a - b, 1e-6);
      }
      return 4;
    };
    widths.push((run(1, 0) + run(-1, 0) + run(0, 1) + run(0, -1)) / 2);
  }
const q = (a, p) => {
  const s = [...a].sort((m, n) => m - n);
  return s.length ? Number(s[Math.floor(p * (s.length - 1))].toFixed(2)) : null;
};
const sorted = Float32Array.from(L).sort();
const floorL = sorted[Math.floor(sorted.length * 0.2)];
let gasN = 0;
let gasSat = 0;
for (let k = 0; k < W * H; k++) {
  if (L[k] < floorL + 8 || L[k] > floorL + 120) continue;
  const r = data[k * C];
  const g = data[k * C + 1];
  const b = data[k * C + 2];
  const hi = Math.max(r, g, b);
  gasN++;
  gasSat += hi > 0 ? (hi - Math.min(r, g, b)) / hi : 0;
}
console.log(JSON.stringify({ file, box: [left, top, width, height], over16: over[16], over32: over[32], over200: rises.filter((r) => r > 200).length, rise: [q(rises, 0.5), q(rises, 0.9), q(rises, 1)], saturation: q(sats, 0.5), fwhm: [q(widths, 0.25), q(widths, 0.5), q(widths, 0.75)], floor: Number(floorL.toFixed(1)), gas: Number(((100 * gasN) / (W * H)).toFixed(1)), gasSaturation: gasN ? Number((gasSat / gasN).toFixed(2)) : null, median: Number(sorted[Math.floor(sorted.length / 2)].toFixed(1)) }));
