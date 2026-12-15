// Darth Vader’s paint for the levels under High: the 1,024 and 512 cuts,
// reduced from the 4,096 one (docs/assets/vader-paint.md). vader.py makes
// the two large cuts from the game’s dump, an enlargement and a Blender
// bake, none of which are in the repository; a small cut holds nothing those
// would add (its weave and grain are under a texel), so it is the 4,096 cut
// averaged down, as vader.py’s own `save` averages a map it shrinks:
// an area mean, and a normal map’s vectors made unit length again after it.
// The lacquered parts’ maps other than their colour are written lossless.
//
//   node scripts/crew-paint/small-cuts.mjs [dir]     (dir: public/models/galaxy/paint/vader)
//
// Writes <part>-<color|normal|orm|coat>.<1k|512>.webp beside every .4k.webp.
// A cut is named by its colour and normal maps’ width; its orm is half that
// and its coat a quarter, as the large cuts’ are.

import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const DIR = process.argv[2] ?? 'public/models/galaxy/paint/vader';
const FROM = 4096;
const CUTS = { 1024: '1k', 512: '512' };
const QUALITY = { color: 92, normal: 92, orm: 95, coat: 90 }; // (vader.py’s, a little over for the colour: a small map shows its blocks sooner)
// The lacquer is a mirror, and a mirror shows every block a lossy map has, each block many pixels wide at this
// size: its normals, its gloss and its coat are kept exactly. Wool and leather are rough and hide them.
const LACQUER = new Set(/vader\/?$/.test(DIR) ? ['helmet', 'body', 'belt'] : []); // (his alone: the other heroes have no lacquer)
const exact = (set, kind) => LACQUER.has(set) && kind !== 'color';

// the mean of each k by k block: what a texel k times the size covers
function mean(data, width, channels, k) {
  const w = width / k;
  const out = new Float32Array(w * w * channels);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < channels; c++) {
        let sum = 0;
        for (let j = 0; j < k; j++) {
          const row = ((y * k + j) * width + x * k) * channels + c;
          for (let i = 0; i < k; i++) sum += data[row + i * channels];
        }
        out[(y * w + x) * channels + c] = sum / (k * k);
      }
  return out;
}

// a mean of unit vectors is shorter than one: made unit again, so the light does not dim where the surface is rough
function unit(px, channels) {
  for (let i = 0; i < px.length; i += channels) {
    const x = px[i] / 127.5 - 1;
    const y = px[i + 1] / 127.5 - 1;
    const z = px[i + 2] / 127.5 - 1;
    const l = Math.hypot(x, y, z) || 1;
    px[i] = (x / l + 1) * 127.5;
    px[i + 1] = (y / l + 1) * 127.5;
    px[i + 2] = (z / l + 1) * 127.5;
  }
  return px;
}

const files = (await readdir(DIR)).filter((f) => f.endsWith('.4k.webp')).sort();
for (const file of files) {
  const [name] = file.split('.');
  const kind = name.slice(name.lastIndexOf('-') + 1);
  const set = name.slice(0, name.lastIndexOf('-'));
  const { data, info } = await sharp(path.join(DIR, file)).raw().toBuffer({ resolveWithObject: true });
  // (a 4k cut’s own orm is 2,048 and its coat 1,024: the same share of the smaller cut)
  const share = info.width / FROM;
  for (const [size, cut] of Object.entries(CUTS)) {
    const k = info.width / (size * share);
    let px = mean(data, info.width, info.channels, k);
    if (kind === 'normal') px = unit(px, info.channels);
    const to = path.join(DIR, `${name}.${cut}.webp`);
    const side = info.width / k;
    await sharp(
      Uint8Array.from(px, (v) => Math.round(Math.min(255, Math.max(0, v)))),
      { raw: { width: side, height: side, channels: info.channels } },
    )
      .webp(exact(set, kind) ? { lossless: true, effort: 6 } : { quality: QUALITY[kind] ?? 92, effort: 6 })
      .toFile(to);
    console.log(`  ${path.basename(to)} ${side} ${((await stat(to)).size / 1024).toFixed(0)} KiB`);
  }
}
