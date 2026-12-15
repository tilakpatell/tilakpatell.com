// Astra against Astra, judged (scripts/astra-parity.mjs): how far two
// pictures of one frozen frame stand apart, the noise floor a set of such
// pairs gives, and the line a later leg (Astra's renderer hosted in the
// site) must clear to be called the same picture. Pure, on raw pixel
// buffers as sharp gives them.
//
//   worstOf(a, b) → the largest difference of any channel of any pixel, 0…255
//   measure(a, b) → { psnr, off, worst, mad }: scripts/gpu-parity/diff.mjs's numbers and the worst pixel
//   floorOf(rows) → { psnr, off, worst }: the worst of each over the rows (rows: measure()'s results)
//   passLine(floor) → { psnr, off }: what a compared picture must reach
//   judge(row, line) → whether it does
//
// The line. A reference that repeats itself exactly sets no noise to allow
// for, so the line is one code value: a root-mean-square error of 1 in 255,
// which is ONE_CODE dB, and no more than TENTH of the pixels more than
// 16/255 off. A reference that does not repeat itself (a mode that adapts,
// a chip that dithers) widens the line by what it measured: 3 dB under its
// own worst pair, and twice its share of pixels off. The line is never
// stricter than the reference is with itself, and never looser than
// gpu-parity's bar (32 dB, 2%).

import { diff } from '../gpu-parity/diff.mjs';

export const ONE_CODE = 20 * Math.log10(255); // 48.13 dB: an RMS error of one code value
export const TENTH = 0.001;
export const MARGIN = 3; // dB
export const LOOSEST = Object.freeze({ psnr: 32, off: 0.02 });

export function worstOf(a, b) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`two sizes: ${a.width}×${a.height} and ${b.width}×${b.height}`);
  const n = a.width * a.height;
  let worst = 0;
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a.data[i * a.channels + c] - b.data[i * b.channels + c]);
      if (d > worst) worst = d;
    }
  return worst;
}

export const measure = (a, b) => ({ ...diff(a, b), worst: worstOf(a, b) });

export function floorOf(rows) {
  if (!rows.length) return { psnr: Infinity, off: 0, worst: 0 };
  return { psnr: Math.min(...rows.map((r) => r.psnr)), off: Math.max(...rows.map((r) => r.off)), worst: Math.max(...rows.map((r) => r.worst)) };
}

export function passLine(floor) {
  const psnr = Math.max(LOOSEST.psnr, Math.min(ONE_CODE, floor.psnr - MARGIN));
  const off = Math.min(LOOSEST.off, Math.max(TENTH, 2 * floor.off));
  return { psnr, off };
}

export const judge = (row, line) => row.psnr >= line.psnr && row.off <= line.off;
