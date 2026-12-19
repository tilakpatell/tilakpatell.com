// The Home hull's painted surfaces made ahead (the owner's rule of 16 December: made ahead of time at the best
// quality, docs/health/RULES.md). On the map the Home station's hull painted its five surfaces
// (universe/places/home/station/home/exterior.js's SURFACES) on a canvas on the main thread as you came within
// its build distance, and the plating alone held one frame 107 ms at Low and 195 ms at Ultra. Here each is painted
// once, by the same seeded recipe (lib/three/built/surfaces.js), at every size a level gives it
// (lib/three/built/roomRules.js's LEVELS through maps.js's sizeOf), in Chromium on its CPU rasteriser, and written
// as WebP: the colour lossy at quality 92, the normal, the ORM (occlusion, roughness, metal) and any cut-out
// lossless, so compression never ripples the light. universe/hullSurfaces.js fetches them and decodes them off the
// main thread (createImageBitmap); a size with no file is painted as before. The same recipe gives the same
// picture, so run it again whenever a recipe or a level's size changes.
//
//   node scripts/bake-home-hull-surfaces.mjs [--out public/textures/universe/home/hull]
//
// Writes <name>-<size>-<colour|normal|orm|cut>.webp and prints each file's size.

import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const out = resolve(ROOT, argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'public/textures/universe/home/hull');

await mkdir(out, { recursive: true });
const server = await createServer({ root: ROOT, appType: 'custom', logLevel: 'error', server: { port: 0, strictPort: false } });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
// (the CPU rasteriser: the same pixels on any machine)
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: ['--disable-accelerated-2d-canvas', '--disable-gpu'] });
const written = [];
try {
  const page = await browser.newPage();
  // (a blank page on Vite's origin, so its modules import: its own 404 page forbids scripts)
  await page.route(`${base}/__bake`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>bake</title>' }));
  await page.goto(`${base}/__bake`);
  // (a cold Vite optimises three on the first import and answers it "outdated": the page is loaded afresh and
  // asked again)
  for (let i = 0; ; i++) {
    const ok = await page.evaluate(() => import('/src/components/universe/places/home/station/home/exterior.js').then(() => true, () => false));
    if (ok) break;
    if (i === 4) throw new Error('the surfaces did not load in the page');
    await new Promise((r) => setTimeout(r, 3000));
    await page.goto(`${base}/__bake`);
  }
  const painted = await page.evaluate(async () => {
    const { SURFACES, sizeOf } = await import('/src/lib/three/built/maps.js');
    const { SURFACES: names } = await import('/src/components/universe/places/home/station/home/exterior.js');
    const { LEVELS } = await import('/src/lib/three/built/roomRules.js');
    const png = (canvas) => canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
    const all = [];
    for (const name of names) {
      const sizes = [...new Set(Object.values(LEVELS).map((l) => sizeOf(name, { tex: l.tex, deck: l.deck })))];
      for (const size of sizes) {
        const t0 = performance.now();
        const b = SURFACES[name].paint(size);
        const ms = Math.round(performance.now() - t0);
        all.push({ name, size, ms, colour: png(b.colour), normal: png(b.normal), orm: png(b.orm), cut: b.cut ? png(b.cut) : null });
      }
    }
    return all;
  });
  for (const p of painted) {
    for (const kind of ['colour', 'normal', 'orm', 'cut']) {
      if (!p[kind]) continue;
      const img = sharp(Buffer.from(p[kind], 'base64')).removeAlpha();
      const webp = kind === 'colour' ? img.webp({ quality: 92, effort: 6, smartSubsample: true }) : img.webp({ lossless: true, effort: 6 });
      const file = join(out, `${p.name}-${p.size}-${kind}.webp`);
      const bytes = await webp.toBuffer();
      await writeFile(file, bytes);
      written.push({ file: `${p.name}-${p.size}-${kind}.webp`, kb: Math.round(bytes.length / 1024) });
    }
    console.log(`${p.name} ${p.size}: painted in ${p.ms} ms`);
  }
} finally {
  await browser.close();
  await server.close();
}
for (const w of written) console.log(`${w.file}  ${w.kb} KB`);
console.log(`${written.length} files, ${written.reduce((a, w) => a + w.kb, 0)} KB, in ${out}`);
