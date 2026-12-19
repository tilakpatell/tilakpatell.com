/* global window, document */
// The first Death Star, old beside new: the station whole and three close passes (down the trench, in it where the
// ship flies, over the dish, low over the plain hull), each as main draws it (&old=1) and as this branch does, side by side in one
// picture, at each level asked (Ultra then Low by default), from scripts/preview/deathstar-look.html.
//
//   node scripts/deathstar-look-shots.mjs [--levels ultra,low] [--views whole,trench,dive,dish,hull]
//     [--size 3840x2160] [--out docs/superpowers/evidence/deathstar-look, or $OUT on the desktop] [--port 5336]
//
// Each half is the canvas's own pixels at --size; the pair is saved as one JPEG, <level>-<view>.jpg, old on
// the left, with each frame's numbers (the file, triangles, draws) in <out>/numbers.json. Software GL where
// there is no graphics chip: no time read here says anything of one.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const levels = String(args.levels ?? 'ultra,low').split(',');
const views = String(args.views ?? 'whole,trench,dive,dish,hull').split(',');
const [W, H] = String(args.size ?? '3840x2160').split('x').map(Number);
// (OUT: where the desktop's proof runner gathers a script's pictures, scripts/desktop/proof-run.mjs)
const out = resolve(ROOT, String(args.out ?? process.env.OUT ?? 'docs/superpowers/evidence/deathstar-look'));
const port = Number(args.port ?? 5336);

async function frame(browser, query) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.warn('page:', e.message));
  await page.goto(`http://127.0.0.1:${port}/scripts/preview/deathstar-look.html?${query}&quality=${query.match(/level=(\w+)/)[1]}&w=${W}&h=${H}`);
  await page.waitForFunction(() => window.__done === true, null, { timeout: 600_000 });
  const numbers = JSON.parse(await page.evaluate(() => document.title));
  const png = await page.locator('canvas').screenshot({ type: 'png' });
  await page.close();
  return { png, numbers };
}

await mkdir(out, { recursive: true });
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const numbers = {};
try {
  for (const level of levels) {
    for (const view of views) {
      const old = await frame(browser, `level=${level}&view=${view}&old=1`);
      const now = await frame(browser, `level=${level}&view=${view}`);
      const pair = await sharp({ create: { width: W * 2, height: H, channels: 3, background: '#000' } })
        .composite([
          { input: old.png, left: 0, top: 0 },
          { input: now.png, left: W, top: 0 },
        ])
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
      const file = `${level}-${view}.jpg`;
      await writeFile(join(out, file), pair);
      numbers[file] = { old: old.numbers, new: now.numbers };
      console.log(file, JSON.stringify(numbers[file]));
    }
  }
  await writeFile(join(out, 'numbers.json'), `${JSON.stringify(numbers, null, 2)}\n`);
} finally {
  await browser.close();
  await server.close();
}
