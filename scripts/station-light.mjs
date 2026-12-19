// The luminance of every picture in a folder (or the files named), a row each:
// mean and median linear luminance, the share under 0.02 linear and the share
// clipped (scripts/lib/luminance.mjs), so a before and an after of a station's
// light are held by number as well as by eye.
//
//   node scripts/station-light.mjs <folder or files…> [--match <regexp>] [--json <file>]
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { luminanceStats } from './lib/luminance.mjs';

const argv = process.argv.slice(2);
const opt = (k) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv.splice(i, 2)[1] : null;
};
const match = new RegExp(opt('match') ?? '\\.(png|jpe?g|webp)$', 'i');
const json = opt('json');
const files = [];
for (const a of argv) {
  if (!(await stat(a)).isDirectory()) {
    files.push(a);
    continue;
  }
  for (const f of (await readdir(a)).sort()) if (match.test(f) && /\.(png|jpe?g|webp)$/i.test(f)) files.push(join(a, f));
}
const rows = [];
for (const f of files) {
  const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const row = { file: f.replace(/\\/g, '/'), ...luminanceStats(data, info.channels) };
  rows.push(row);
  console.log(`${row.file.padEnd(60)} mean ${row.mean.toFixed(3)}  median ${row.median.toFixed(3)}  dark ${(100 * row.dark).toFixed(1)}%  clipped ${(100 * row.clipped).toFixed(2)}%`);
}
if (json) await writeFile(json, `${JSON.stringify(rows, null, 2)}\n`);
