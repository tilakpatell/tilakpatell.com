// A contact sheet: the pictures of one surface at one size as labelled thumbnails in a grid, one WebP kept under
// 1 MB (the evidence rule: docs/health/RULES.md, “Evidence is pictures on the bucket”). Each tile is the picture and
// its plate side by side when a plate exists, a line under them naming the state and its count. sharp is the
// site’s own (docs/stack/sharp.md).
//
//   sheet(tiles, file, { cols = 3, width = 560 }) → { bytes, quality }
//     tiles: [{ picture, plate?, label, note? }], paths to PNGs
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const LIMIT = 1_000_000;
const LABEL_H = 44;
const GAP = 8;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const label = (w, top, under) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${LABEL_H}"><rect width="100%" height="100%" fill="#111"/>` +
      `<text x="8" y="18" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="700" fill="#fff">${esc(top)}</text>` +
      `<text x="8" y="36" font-family="DejaVu Sans Mono, monospace" font-size="12" fill="#bbb">${esc(under ?? '')}</text></svg>`,
  );

export async function sheet(tiles, file, { cols = 3, width = 560 } = {}) {
  if (!tiles.length) return null;
  // each tile: the picture (and its plate beside it, at half the width each), then its label
  const first = await sharp(tiles[0].picture).metadata();
  const aspect = first.height / first.width;
  const half = (w) => Math.round(w);
  const made = [];
  for (const t of tiles) {
    const pw = t.plate ? Math.floor((width - GAP) / 2) : width;
    const ph = Math.round(pw * aspect);
    const parts = [{ input: await sharp(t.picture).resize(half(pw), ph, { fit: 'fill' }).png().toBuffer(), left: 0, top: 0 }];
    if (t.plate) parts.push({ input: await sharp(t.plate).resize(half(pw), ph, { fit: 'fill' }).png().toBuffer(), left: pw + GAP, top: 0 });
    parts.push({ input: label(width, t.label, t.note), left: 0, top: ph });
    made.push({ h: ph + LABEL_H, buf: await sharp({ create: { width, height: ph + LABEL_H, channels: 3, background: '#000' } }).composite(parts).png().toBuffer() });
  }
  const rows = Math.ceil(made.length / cols);
  const tileH = Math.max(...made.map((m) => m.h));
  const W = cols * width + (cols + 1) * GAP;
  const H = rows * tileH + (rows + 1) * GAP;
  const grid = sharp({ create: { width: W, height: H, channels: 3, background: '#222' } }).composite(made.map((m, i) => ({ input: m.buf, left: GAP + (i % cols) * (width + GAP), top: GAP + Math.floor(i / cols) * (tileH + GAP) })));
  const raw = await grid.png().toBuffer();
  // the best quality that keeps it under the limit; then narrower if even the lowest does not
  for (const scale of [1, 0.8, 0.64, 0.5]) {
    const base = scale === 1 ? sharp(raw) : sharp(raw).resize(Math.round(W * scale));
    for (const quality of [82, 72, 62, 52, 42]) {
      const out = await base.clone().webp({ quality }).toBuffer();
      if (out.length < LIMIT) {
        await writeFile(file, out);
        return { bytes: out.length, quality, scale };
      }
    }
  }
  throw new Error(`the sheet ${file} would not fit under 1 MB`);
}

// a full picture as a WebP under 1 MB, for the pictures’ branch
export async function webp(png, file) {
  for (const width of [null, 2560, 1920, 1280]) {
    for (const quality of [86, 76, 66]) {
      const s = width ? sharp(png).resize({ width, withoutEnlargement: true }) : sharp(png);
      const out = await s.webp({ quality }).toBuffer();
      if (out.length < LIMIT) {
        await writeFile(file, out);
        return { bytes: out.length, quality, width };
      }
    }
  }
  throw new Error(`${png} would not fit under 1 MB`);
}
