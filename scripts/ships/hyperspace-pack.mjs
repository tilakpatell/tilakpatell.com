// The tunnel's cubes, as the site streams them: each tunnel-<n>.png and
// detail-<n>.png the Houdini bakes wrote (scripts/houdini/ships/hyperspace_bake.py,
// hyperspace_detail.py) made a lossless WebP
// (its alpha always 255, so no browser premultiplies a channel), with its
// scales beside it, into public/hyperspace/ for scripts/assets-upload.mjs to
// put on the bucket.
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
for (const f of readdirSync(dir).filter((f) => /^(tunnel|detail)-\d+\.png$/.test(f))) {
  const stem = f.replace(/\.png$/, '');
  const webp = join(out, `${stem}.webp`);
  // (exact: a lossless WebP that keeps every channel's bytes, near-lossless off)
  await sharp(join(dir, f), { limitInputPixels: false }).webp({ lossless: true, effort: 6, exact: true }).toFile(webp);
  copyFileSync(join(dir, `${stem}.json`), join(out, `${stem}.json`));
  console.log(`${webp}: ${(statSync(webp).size / 1e6).toFixed(1)} MB`);
}
