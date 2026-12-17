// The tunnel's cubes, as the site streams them: each tunnel-<n>.png the Houdini
// bake wrote (scripts/houdini/ships/hyperspace_bake.py) made a lossless WebP
// (its alpha always 255, so no browser premultiplies a channel), with its
// scales beside it, into public/hyperspace/ for scripts/assets-upload.mjs to
// put on the bucket. And the near walls' streak maps, each streaks-<w>.png
// scripts/houdini/ships/hyperspace_streaks.py wrote, a WebP (lossy at a high
// quality: a field of fine grain, which lossless barely shrinks), with
// streaks.json beside them.
//
//   node scripts/ships/hyperspace-pack.mjs <bake dir> [--out public/hyperspace]

import sharp from 'sharp';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [dir] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const i = process.argv.indexOf('--out');
const out = i > 0 ? process.argv[i + 1] : 'public/hyperspace';
if (!dir || !existsSync(dir)) {
  console.error('usage: node scripts/ships/hyperspace-pack.mjs <bake dir> [--out public/hyperspace]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
for (const f of readdirSync(dir).filter((f) => /^tunnel-\d+\.png$/.test(f))) {
  const n = f.match(/\d+/)[0];
  const webp = join(out, `tunnel-${n}.webp`);
  // (exact: a lossless WebP that keeps every channel's bytes, near-lossless off)
  await sharp(join(dir, f), { limitInputPixels: false }).webp({ lossless: true, effort: 6, exact: true }).toFile(webp);
  copyFileSync(join(dir, `tunnel-${n}.json`), join(out, `tunnel-${n}.json`));
  console.log(`${webp}: ${(statSync(webp).size / 1e6).toFixed(1)} MB`);
}
for (const f of readdirSync(dir).filter((f) => /^streaks-\d+\.png$/.test(f))) {
  const webp = join(out, f.replace(/\.png$/, '.webp'));
  await sharp(join(dir, f), { limitInputPixels: false }).webp({ quality: 92, effort: 6, smartSubsample: true }).toFile(webp);
  console.log(`${webp}: ${(statSync(webp).size / 1e6).toFixed(1)} MB`);
}
if (existsSync(join(dir, 'streaks.json'))) copyFileSync(join(dir, 'streaks.json'), join(out, 'streaks.json'));
