/* global window */
// A station's plating from close by, old and new, for a sheet: the hull's maps read once (old: the preview's
// &fine=0) and read again finer, in colour, roughness and normal (new: places/stationMeshes.js's FINE_READ),
// from the same cameras under the same sun, at Ultra and at Low, in scripts/preview/station-kit.html.
//
//   node scripts/station-plating-shots.mjs [--levels ultra,low] [--model st-sw-mining]
//     [--out docs/superpowers/evidence/space-exteriors] [--port 5336]
//
// Every frame is the canvas's own 3,840 × 2,160 pixels, held to that size and saved under a megabyte as
// scripts/station-grime-shots.mjs does (its draw and saveUnder), with the same numbers of what is hull in
// <out>/plating-numbers.json. `whole` is there to show the finer read changes nothing far off, where it is
// faded out. Software GL where there is no graphics chip: no time read here says anything of one.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { draw, numbersOf, open, rgbOf, saveUnder } from './station-grime-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const levels = String(args.levels ?? 'ultra,low').split(',');
const model = String(args.model ?? 'st-sw-mining');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const port = Number(args.port ?? 5336);

export const VIEWS = [
  { id: 'panel', title: 'a roof panel close', view: { az: 20, el: 38, dist: 0.07, sun: [75, 30], look: [0.1, 0.045, 0.3] } },
  { id: 'rivets', title: 'the same roof closer still, the sun low across it', view: { az: 40, el: 24, dist: 0.035, sun: [200, 14], look: [0.1, 0.045, 0.3] } },
  { id: 'wall', title: 'the ring’s outer wall close', view: { az: 150, el: 4, dist: 0.6, sun: [120, 28], look: [0.2, 0, 0.25] } },
  { id: 'whole', title: 'the whole station, where the finer read is faded out', view: { az: 200, el: 18, dist: 1.3, sun: [150, 50] } },
];

await mkdir(out, { recursive: true });
const numbersFile = join(out, 'plating-numbers.json');
const numbers = await readFile(numbersFile, 'utf8').then(JSON.parse, () => ({}));
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
try {
  for (const level of levels) {
    for (const tag of ['old', 'new']) {
      const page = await open(browser, `model=${model}&level=${level}${tag === 'old' ? '&fine=0' : ''}`, port);
      for (const v of VIEWS) {
        const { png, info } = await draw(page, v.view);
        await page.evaluate(() => window.__kit.sky(false));
        const hull = await rgbOf((await draw(page, v.view)).png);
        await page.evaluate(() => window.__kit.sky(true));
        const { px, w, h } = await rgbOf(png);
        const file = `plating-${v.id}-${level}-${tag}.jpg`;
        const saved = await saveUnder(png, join(out, file), { w, h });
        numbers[file] = { kind: tag, title: v.title, model, level, view: v.view, size: [w, h], target: info.target, buffer: info.buffer, ...saved, ...numbersOf(px, w, h, hull.px) };
        console.log(file, saved.bytes, 'bytes, quality', saved.quality, JSON.stringify(numbersOf(px, w, h, hull.px)));
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(numbersFile, `${JSON.stringify(Object.fromEntries(Object.entries(numbers).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
