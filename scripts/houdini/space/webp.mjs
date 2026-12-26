// A bake's atlases as the site reads them: each atlas-<n>.png (and a sparse tier's sparse-<n>-tiles.png and -index.png, and the carried gas's rest-<n>.png) in the folders
// given, written beside itself as lossless WebP and read back, byte for byte.
//
//   node scripts/houdini/space/webp.mjs <bake dir>/<member> [...]
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

for (const dir of process.argv.slice(2)) {
  for (const name of (await readdir(dir)).filter((n) => /^(atlas|sparse|rest)-\d+(-tiles|-index)?\.png$/.test(n))) {
    const png = join(dir, name);
    const webp = png.replace(/\.png$/, '.webp');
    const open = (f) => sharp(f, { limitInputPixels: false });
    await open(png).webp({ lossless: true, effort: 4 }).toFile(webp);
    const [a, b] = await Promise.all([png, webp].map((f) => open(f).ensureAlpha().raw().toBuffer()));
    if (!a.equals(b)) throw new Error(`${webp} does not read back as ${png}`);
    console.log(`${webp} ${((await stat(webp)).size / 1e6).toFixed(1)} MB`);
  }
}
