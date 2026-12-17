// Rick's portal's swirl, as the site streams it: each atlas the Houdini bake
// wrote (scripts/houdini/ships/portal_swirl.py) made a WebP, with its scales
// beside it, into public/portal-swirl-v1/ for scripts/assets-publish.mjs to
// put on the bucket (lib/three/portalSwirl.js reads them).
//
// The goo (swirl-<n>) keeps its size: its relief is what the light runs along.
// The flow (flow-<n>) is a smooth field, so it goes at half the size, and the
// shader reads it the same (the atlas's layout is the same at any size). Both
// are near-lossless: RGB kept as RGB (a lossy WebP's YUV would bleed one data
// channel into another), only the lowest bits rounded where nothing changes.
// Their alpha is always 255, so no browser premultiplies a channel.
//
//   node scripts/ships/portal-pack.mjs <bake dir> [--out public/portal-swirl-v1] [--quality 60]

import sharp from 'sharp';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const dir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const out = opt('out', 'public/portal-swirl-v1');
const quality = Number(opt('quality', 60));
if (!dir || !existsSync(join(dir, 'swirl.json'))) {
  console.error('usage: node scripts/ships/portal-pack.mjs <bake dir> [--out public/portal-swirl-v1] [--quality 60]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const webp = { nearLossless: true, quality, effort: 6, alphaQuality: 100 };
for (const f of readdirSync(dir).filter((f) => /^(swirl|flow)-\d+\.png$/.test(f))) {
  const [, kind, n] = f.match(/^(swirl|flow)-(\d+)\.png$/);
  const to = join(out, `${kind}-${n}.webp`);
  let img = sharp(join(dir, f), { limitInputPixels: false });
  if (kind === 'flow') {
    const { width, height } = await img.metadata();
    img = img.resize(width / 2, height / 2, { kernel: 'linear' });
  }
  await img.webp(webp).toFile(to);
  console.log(`${to}: ${(statSync(to).size / 1e6).toFixed(2)} MB`);
}
copyFileSync(join(dir, 'swirl.json'), join(out, 'swirl.json'));
console.log(`${join(out, 'swirl.json')}`);
