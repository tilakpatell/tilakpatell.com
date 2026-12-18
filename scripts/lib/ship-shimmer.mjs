// Ships against their own truth: shimmer-survey.mjs's `--ships` measure, pure.
// A frame as the site draws it is laid beside the same frame drawn at four
// times the width and height (in tiles of the canvas's own size, through the
// same chain: lens shifted by camera.setViewOffset) and averaged down. What
// differs is what the site's samples lose: a rib broken into dashes, a stair,
// a highlight that a pixel's worth of samples misses. Over a slow turn the
// frame's own change is laid beside the truth's: what changes in the one and
// not the other is crawl and sparkle.
//
//   boxDown(img, k) → the image averaged k × k pixels to one
//   stitch(tiles, cols, rows) → one image from a grid of tiles, row-major
//   tilesFor(box, W, H, k) → the tiles of a W × H canvas that cover `box` at k times
//   wrongShare(frame, truth, mask, { tol }) → share of the mask's pixels further than tol from the truth
//   flickerShare(frames, truths, mask, { tol }) → share of the mask's pixels whose change frame to frame differs from the truth's by over tol, averaged over the steps
//   lineFor(r) → 'ok' | 'over': a row against the line
//
// Images are { width, height, data } with three bytes a pixel (RGB, sRGB as
// screenshotted). Differences are in luma (Rec. 709 weights on the sRGB
// bytes): a stair is a step in brightness first.

// A pixel is wrong where its luma is more than TOL off the truth's: 16 of 255
// is about where a step on a dark hull against space is seen as a dash on a
// desktop screen, and twice what two runs of one frame differ by.
export const TOL = 16;
// The line a ship's row is held to: a picture "the same frame with many more
// samples" leaves under these on the ship's own pixels.
export const LINE = { wrong: 0.05, flicker: 0.03 };

const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

// (averaged in linear light, as light adds and as the site's own resolve folds its samples: an average of
// the sRGB bytes would darken every thin bright rib and read the site's frame as wrong where it is right)
const LIN = Float64Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const toByte = (l) => Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));
export function boxDown(img, k) {
  const width = Math.floor(img.width / k), height = Math.floor(img.height / k);
  const data = new Uint8Array(width * height * 3);
  const n = k * k;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const s = 3 * ((y * k + j) * img.width + x * k + i);
          r += LIN[img.data[s]], g += LIN[img.data[s + 1]], b += LIN[img.data[s + 2]];
        }
      const o = 3 * (y * width + x);
      data[o] = toByte(r / n), data[o + 1] = toByte(g / n), data[o + 2] = toByte(b / n);
    }
  return { width, height, data };
}

export function stitch(tiles, cols, rows) {
  const tw = tiles[0].width, th = tiles[0].height;
  const width = tw * cols, height = th * rows;
  const data = new Uint8Array(width * height * 3);
  tiles.forEach((t, n) => {
    const ox = (n % cols) * tw, oy = Math.floor(n / cols) * th;
    for (let y = 0; y < th; y++) data.set(t.data.subarray(3 * y * tw, 3 * (y + 1) * tw), 3 * ((oy + y) * width + ox));
  });
  return { width, height, data };
}

// The tiles (each the canvas's own W × H, in the k-times frame's pixels) that
// cover `box` ({ x0, y0, x1, y1 } in the canvas's pixels), and where the
// covered part sits in the canvas: a whole number of the canvas's pixels, so
// the truth boxes down onto the same grid as the frame.
export function tilesFor(box, W, H, k) {
  const x0 = Math.max(0, Math.floor(box.x0)), y0 = Math.max(0, Math.floor(box.y0));
  const x1 = Math.min(W, Math.ceil(box.x1)), y1 = Math.min(H, Math.ceil(box.y1));
  const cols = Math.max(1, Math.ceil(((x1 - x0) * k) / W)), rows = Math.max(1, Math.ceil(((y1 - y0) * k) / H));
  // (the covered part, in the canvas's pixels: cols × W / k across, from x0, held inside the frame)
  const cw = (cols * W) / k, ch = (rows * H) / k;
  const left = Math.max(0, Math.min(x0, W - cw)), top = Math.max(0, Math.min(y0, H - ch));
  const tiles = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) tiles.push({ x: left * k + c * W, y: top * k + r * H });
  return { cols, rows, left, top, width: cw, height: ch, tiles };
}

// The part of a canvas-sized image the tiles covered.
export function crop(img, { left, top, width, height }) {
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) data.set(img.data.subarray(3 * ((top + y) * img.width + left), 3 * ((top + y) * img.width + left + width)), 3 * y * width);
  return { width, height, data };
}

const count = (mask) => mask.reduce((n, v) => n + (v ? 1 : 0), 0);

export function wrongShare(frame, truth, mask, { tol = TOL } = {}) {
  const n = count(mask);
  if (!n) return null;
  let bad = 0;
  for (let p = 0; p < mask.length; p++) if (mask[p] && Math.abs(luma(frame.data, 3 * p) - luma(truth.data, 3 * p)) > tol) bad++;
  return bad / n;
}

export function flickerShare(frames, truths, mask, { tol = TOL } = {}) {
  const n = count(mask);
  if (!n || frames.length < 2) return null;
  let sum = 0;
  for (let t = 1; t < frames.length; t++) {
    let bad = 0;
    for (let p = 0; p < mask.length; p++) {
      if (!mask[p]) continue;
      const i = 3 * p;
      const own = luma(frames[t].data, i) - luma(frames[t - 1].data, i);
      const real = luma(truths[t].data, i) - luma(truths[t - 1].data, i);
      if (Math.abs(own - real) > tol) bad++;
    }
    sum += bad / n;
  }
  return sum / (frames.length - 1);
}

export const lineFor = (r) => (r.wrong > LINE.wrong || r.flicker > LINE.flicker ? 'over' : 'ok');
