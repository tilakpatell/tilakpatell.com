/* global window */
// Each station model straight on from five sides under a grid in the frame
// the map draws it in (scripts/preview/station-views.html), one picture a
// model, for reading where its hangar mouth is and which way it faces
// (universe/places/stationKit.js's MOUTHS), with the mouth that gives it
// drawn over it in magenta, to check it.
//
//   node scripts/station-views.mjs [own-mining,rm-farming,…] [--out lab/meshy/stations/views] [--s 320]
//
// With no names, all twenty (scripts/meshy-stations.mjs). Starts its own dev
// server; headless Chromium from scripts/lib/chromium.mjs.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { STATION_MODELS } from './meshy-stations.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const named = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const names = named ? named.split(',') : Object.keys(STATION_MODELS).map((n) => n.replace(/^st-/, ''));
const out = resolve(ROOT, opt('out', 'lab/meshy/stations/views'));
const S = Number(opt('s', 320));
const port = Number(opt('port', 5298));
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
// (through the dev server: stationKit.js's own imports name no extension, which plain node will not read)
const { MOUTHS } = await server.ssrLoadModule('/src/components/universe/places/stationKit.js');
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
try {
  const page = await browser.newPage({ viewport: { width: S * 5, height: S } });
  for (const n of names) {
    // (with the mouth stationKit.js gives it drawn over it, to check one read by eye)
    const m = MOUTHS[`st-${n}`];
    const mouth = m ? `&mouth=${[...m.at, ...m.face, m.r].join(',')}` : '';
    await page.goto(`http://127.0.0.1:${port}/scripts/preview/station-views.html?url=${encodeURIComponent(`/models/universe/stations/${n}.glb`)}&s=${S}${mouth}`);
    await page.waitForFunction(() => window.__done, null, { timeout: 300000 });
    const file = join(out, `${n}.png`);
    await page.screenshot({ path: file });
    console.log(n, await page.title(), file);
  }
} finally {
  await browser.close();
  await server.close();
}
