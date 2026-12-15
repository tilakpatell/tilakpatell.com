/* global window, document */
// The small things in space built from the hull's kit, shot for a sheet: the minefield's mine
// (universe/mineHull.js), a treasure signal's cache and the work sites' buoy and towed engine
// (universe/things/kitProps.js), each as the map draws it now (new) and as main drew it before (old: the
// shapes they replaced, the preview's &old=1), in scripts/preview/station-kit.html, which draws the map's
// own picture in space: one hard key, the sky's light and the key's shadow, no fill.
//
//   node scripts/structure-prop-shots.mjs [--props mine,cache,buoy,engine] [--levels ultra,low]
//     [--out docs/superpowers/evidence/space-exteriors] [--port 5335]
//
// Every frame is drawn at 3,840 × 2,160 and the capture fails when the scene's target or the canvas is
// smaller. A frame is the canvas's own pixels, saved as a JPEG whose quality (never its size) comes down
// until the file is under the megabyte a file under docs/ may be. Old is shot at the first level only.
// Headless Chromium draws in software where there is no graphics chip: no time read here says anything
// of a chip, and the software renderer's maps are what it uploads, not what a chip would sample.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const props = String(args.props ?? 'mine,cache,buoy,engine').split(',');
const levels = String(args.levels ?? 'ultra,low').split(',');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const port = Number(args.port ?? 5335);

export const SIZE = [3840, 2160];
export const LIMIT = 1_000_000;
// (the prop's longest side is a station's size in the preview: dist is in that size)
export const VIEWS = [
  { id: 'whole', view: { az: 35, el: 16, dist: 1.25, sun: [150, 40] } },
  { id: 'close', view: { az: 20, el: 24, dist: 0.42, sun: [80, 30], look: [0.1, 0.1, 0.1] }, only: 'ultra' },
];

async function saveUnder(png, file) {
  for (const quality of [92, 88, 84, 80, 76, 72, 68, 64, 60]) {
    const jpg = await sharp(png).jpeg({ quality, chromaSubsampling: quality >= 88 ? '4:4:4' : '4:2:0', mozjpeg: true }).toBuffer();
    if (jpg.length < LIMIT) {
      await writeFile(file, jpg);
      return { quality, bytes: jpg.length };
    }
  }
  throw new Error(`${file}: over ${LIMIT} bytes at quality 60`);
}

const canvasPng = async (page) => Buffer.from((await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))).split(',')[1], 'base64');

async function open(browser, query) {
  const page = await browser.newPage({ viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 600)));
  await page.goto(`http://127.0.0.1:${port}/scripts/preview/station-kit.html?${query}&w=${SIZE[0]}&h=${SIZE[1]}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 1500000 });
  await page.waitForTimeout(3000); // (the maps' last uploads)
  return page;
}

async function shoot(browser, numbers) {
  for (const prop of props)
    for (const [li, level] of levels.entries())
      for (const tag of li === 0 ? ['old', 'new'] : ['new']) {
        const page = await open(browser, `prop=${prop}&level=${level}${tag === 'old' ? '&old=1' : ''}`);
        for (const v of VIEWS) {
          if (v.only && v.only !== level) continue;
          if (tag === 'old' && v.id !== 'whole') continue;
          const t0 = Date.now();
          const info = await page.evaluate((view) => (window.__kit.view(view), window.__kit.view(view), window.__kit.info()), v.view);
          for (const key of ['target', 'buffer']) if (info[key][0] < SIZE[0] || info[key][1] < SIZE[1]) throw new Error(`the ${key} is ${info[key].join(' × ')}, under ${SIZE.join(' × ')}`);
          const file = `props-${prop}-${v.id}-${level}-${tag}.jpg`;
          const saved = await saveUnder(await canvasPng(page), join(out, file));
          numbers[file] = { kind: tag, prop, level, view: v.view, size: SIZE, calls: info.calls, triangles: info.triangles, textures: info.textures, shadow: info.shadow, ...saved };
          console.log(file, `${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(numbers[file]));
        }
        await page.close();
      }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(out, { recursive: true });
  const numbers = {};
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  try {
    await shoot(browser, numbers);
  } finally {
    await browser.close();
    await server.close();
  }
  await writeFile(join(out, 'props-numbers.json'), `${JSON.stringify(numbers, null, 2)}\n`);
}
