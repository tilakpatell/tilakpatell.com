// A station’s pictures as one titled sheet, in groups, each group under its
// own heading: the owner’s source pictures first, then the site’s after
// (docs/superpowers/evidence/handover/INDEX-2026-12-15.md, the owner’s rule:
// “grouped titled sheets … never side by side”). A picture no wider than a
// tile is laid at its own size, never brought up; a wider one (a 3840 by
// 2,160 frame) is brought down to the tile, and its caption says the size it
// was drawn at, so the sheet is the index and the frames beside it are the
// evidence. The sheet is 3840 wide and a JPEG under 1 MB (its quality
// stepped down, scripts/lib/capture.mjs): a long one is cut into parts,
// --rows rows of tiles a part, each with the title and its part’s number.
//
//   node scripts/station-sheet.mjs --title "Home: the concourse" --out <folder>/<name> [--rows 4]
//     --group "<heading>=<a folder, or files parted by commas>" [--group …]
//   writes <name>-1.jpg, <name>-2.jpg, … and prints what each holds
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';
import { jpegUnder } from './lib/capture.mjs';

const argv = process.argv.slice(2);
const one = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const groups = argv.flatMap((a, i) => (a === '--group' ? [argv[i + 1]] : [])).map((g) => {
  const at = g.indexOf('=');
  const from = g.slice(at + 1);
  const isDir = !from.includes(',') && statSync(from).isDirectory();
  const files = isDir ? readdirSync(from).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort().map((f) => join(from, f)) : from.split(',');
  return { heading: g.slice(0, at), files };
});
const title = one('title', 'A station');
const out = one('out', 'sheet');
const ROWS = Number(one('rows', 4));
if (!groups.length) throw new Error('--group "<heading>=<folder or files>" at least once');

const W = 3840;
const COLS = 3;
const GAP = 40;
const TILE = Math.floor((W - GAP * (COLS + 1)) / COLS); // 1,226
const TILE_H = Math.round((TILE * 9) / 16);
const CAP = 54;
const HEAD = 150;
const GROUP = 110;
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (t, x, y, size, weight = 500, fill = '#e9e6df') => `<text x="${x}" y="${y}" font-family="Inter, DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(t)}</text>`;

// every row of the sheet, in order: a group’s heading, then its tiles three across
const rows = [];
for (const g of groups) {
  rows.push({ heading: g.heading, count: g.files.length });
  for (let i = 0; i < g.files.length; i += COLS) rows.push({ tiles: g.files.slice(i, i + COLS) });
}
// cut into parts of at most ROWS rows of tiles, a heading never left at a part’s foot
const parts = [[]];
let tiles = 0;
for (const [i, r] of rows.entries()) {
  if (r.tiles && tiles >= ROWS) (parts.push([]), (tiles = 0));
  if (r.heading && tiles >= ROWS - 0 && rows[i + 1]?.tiles) (parts.push([]), (tiles = 0));
  parts.at(-1).push(r);
  if (r.tiles) tiles += 1;
}
for (const [n, part] of parts.entries()) {
  const height = HEAD + part.reduce((h, r) => h + (r.heading ? GROUP : TILE_H + CAP + GAP), 0) + GAP;
  const layers = [];
  let svg = text(title, GAP, 96, 64, 700) + text(`part ${n + 1} of ${parts.length}`, W - GAP - 330, 96, 40, 400, '#9a968c');
  let y = HEAD;
  const held = [];
  for (const r of part) {
    if (r.heading) {
      svg += `<rect x="${GAP}" y="${y + 18}" width="${W - GAP * 2}" height="3" fill="#ffd27a"/>` + text(`${r.heading} (${r.count})`, GAP, y + 84, 46, 600, '#ffd27a');
      y += GROUP;
      held.push(r.heading);
      continue;
    }
    for (const [c, file] of r.tiles.entries()) {
      const meta = await sharp(file).metadata();
      // (never brought up: a picture narrower than the tile is laid at its own size)
      const w = Math.min(TILE, meta.width);
      const h = Math.round((meta.height * w) / meta.width);
      const x = GAP + c * (TILE + GAP);
      layers.push({ input: await sharp(file).resize(w, h, { kernel: 'lanczos3' }).toBuffer(), left: x, top: y + Math.max(0, TILE_H - h) });
      svg += text(`${basename(file, extname(file))}  ·  ${meta.width} × ${meta.height}${w < meta.width ? ', shown smaller' : ', its own size'}`, x, y + TILE_H + 40, 30, 400, '#c9c5bb');
    }
    y += TILE_H + CAP + GAP;
  }
  const sheet = await sharp({ create: { width: W, height, channels: 3, background: '#0d0e10' } })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}">${svg}</svg>`), left: 0, top: 0 }, ...layers])
    .png()
    .toBuffer();
  const { data, quality } = await jpegUnder(sharp, sheet);
  const file = `${out}-${n + 1}.jpg`;
  writeFileSync(file, data);
  console.log(`${file}: ${W} x ${height}, JPEG ${quality}, ${data.length} bytes; ${held.join('; ') || 'continued'}`);
}
