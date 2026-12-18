// The engine plumes' bakes (scripts/houdini/ships/plume_bake.py) made into what the site streams: each
// <kind>-<medium>-mean.png and -detail.png as a lossless WebP (every byte as the bake wrote it: the mean
// keeps the plume's half-width in its alpha), and its JSON beside them, into public/plumes/. The WebPs go to
// the bucket under plumes/ (scripts/assets-publish.mjs); the JSON stays in git.
//   node scripts/ships/plume-pack.mjs <bake dir> [kind-medium ...]   (every bake in the folder by default)
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/ships/plume-pack.mjs <bake dir> [kind-medium ...]');
const out = 'public/plumes';
mkdirSync(out, { recursive: true });
const asked = process.argv.slice(3);
const bakes = asked.length ? asked : readdirSync(dir).filter((f) => /^[a-z]+-(vacuum|air)\.json$/.test(f)).map((f) => f.replace(/\.json$/, ''));
for (const name of bakes) {
  for (const part of ['mean', 'detail']) {
    const from = join(dir, `${name}-${part}.png`);
    if (!existsSync(from)) throw new Error(`no ${from}`);
    const to = join(out, `${name}-${part}.webp`);
    await sharp(from).webp({ lossless: true, effort: 6, exact: true }).toFile(to);
    // (read back: every pixel the same as the bake's)
    const [a, b] = await Promise.all([sharp(from).ensureAlpha().raw().toBuffer(), sharp(to).ensureAlpha().raw().toBuffer()]);
    if (!a.equals(b)) throw new Error(`${to} is not the bake's pixels`);
    console.log(`${to}: ${(statSync(to).size / 1024).toFixed(0)} KB`);
  }
  copyFileSync(join(dir, `${name}.json`), join(out, `${name}.json`));
}
