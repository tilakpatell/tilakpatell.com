// node scripts/astra-bark.mjs
// The woodland's bark, past its colour and normal: each scan's packed
// occlusion, roughness and metalness map (Poly Haven's `arm`, CC0), and the
// lighter cuts Mid and Low wear. Fetched ahead of time and committed: the
// site never asks Poly Haven for anything.
//
// For each of the four scans (bark_brown_01, pine_bark, bark_willow,
// metasequoia_bark): the 4K `arm` JPG named by https://api.polyhaven.com/files/<slug>,
// its length and MD5 checked, written as WebP at its own 4096 × 4096; then
// colour, normal and arm at 2048 and 1024 from the committed 4K files
// (Lanczos, never enlarged). docs/assets/astra-woodland.md has the credits.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = (name) => fileURLToPath(new URL(`../public/astra/bark/${name}`, import.meta.url));
const wood = (name) => fileURLToPath(new URL(`../public/astra/woodland/${name}`, import.meta.url));
const SETS = {
  bark_brown_01: { diff: wood('bark.webp'), nor_gl: wood('barknormal.webp') },
  pine_bark: {}, bark_willow: {}, metasequoia_bark: {},
};
const webp = (quality) => ({ quality, effort: 5, smartSubsample: true });

for (const [slug, own] of Object.entries(SETS)) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${slug}`)).json();
  const { url, size, md5 } = files.arm['4k'].jpg;
  const jpg = Buffer.from(await (await fetch(url)).arrayBuffer());
  if (jpg.length !== size || createHash('md5').update(jpg).digest('hex') !== md5) throw new Error(`${slug}: the arm map is not the file the API names`);
  const arm = out(`${slug}_arm.webp`);
  await sharp(jpg).webp(webp(88)).toFile(arm);
  const maps = { diff: own.diff ?? out(`${slug}_diff.webp`), nor_gl: own.nor_gl ?? out(`${slug}_nor_gl.webp`), arm };
  for (const [map, file] of Object.entries(maps)) {
    const data = await readFile(file);
    const { width, height } = await sharp(data).metadata();
    if (width !== 4096 || height !== 4096) throw new Error(`${file}: not the 4096 master`);
    for (const [cut, side] of [['2k', 2048], ['1k', 1024]]) {
      const small = await sharp(data).resize(side, side, { kernel: 'lanczos3' }).webp(webp(map === 'nor_gl' ? 94 : 88)).toBuffer();
      await writeFile(out(`${slug}_${map}.${cut}.webp`), small);
      console.log(`${slug}_${map}.${cut}.webp`, side, small.length);
    }
  }
  console.log(`${slug}_arm.webp`, 4096, (await readFile(arm)).length);
}
