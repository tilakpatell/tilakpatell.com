/* global window, document */
// The new planet engine's air in pictures (src/astra/atmosphere/, through
// scripts/atmosphere-shots/'s page: the air alone over a smooth grey world):
// from orbit, 10 km, 1 km and 2 m, at noon (60°), low sun (4°), the sun on
// the horizon and night (−12°), looking toward the sun and across it, at
// Ultra and Low. Every picture is measured by the bar's numbers
// (scripts/lib/film-measure.mjs) into <OUT>/measures.json.
//
//   node scripts/atmosphere-shots.mjs                  # 1280x720 (software GL: seconds a picture)
//   SIZE=3840x2160 node scripts/atmosphere-shots.mjs   # the owner's proof size
//   on the owner's GPU: node scripts/desktop/proof.mjs script --ref <branch> --script atmosphere-shots --serve none --args "SIZE=3840x2160"
//   OUT (default lab/atmosphere-shots)   VIEWS (names below)   LEVELS (ultra,low)
import { mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { parseSize } from './lib/judge-run.mjs';
import { BAR, filmMeasure } from './lib/film-measure.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = process.env;
const OUT = env.OUT ? (isAbsolute(env.OUT) ? env.OUT : join(process.cwd(), env.OUT)) : join(ROOT, 'lab/atmosphere-shots');
const SIZE = parseSize(env.SIZE ?? '1280x720');
const LEVELS = (env.LEVELS ?? 'ultra,low').split(',');
export const VIEWS = [
  { name: 'orbit-noon', altKm: 400, sunDeg: 60, look: -50, heading: 30 },
  { name: 'orbit-dusk', altKm: 400, sunDeg: 2, look: -15, heading: 20 },
  { name: '10km-noon', altKm: 10, sunDeg: 60, look: -4, heading: 90 },
  { name: '10km-low-toward', altKm: 10, sunDeg: 4, look: -2, heading: 10 },
  { name: '1km-noon', altKm: 1, sunDeg: 60, look: 2, heading: 90 },
  { name: '1km-low-away', altKm: 1, sunDeg: 4, look: 2, heading: 180 },
  { name: '2m-noon', altKm: 0.002, sunDeg: 60, look: 15, heading: 90 },
  { name: '2m-low-toward', altKm: 0.002, sunDeg: 4, look: 5, heading: 0 },
  { name: '2m-sunset', altKm: 0.002, sunDeg: 0, look: 5, heading: 15 },
  { name: '2m-night', altKm: 0.002, sunDeg: -12, look: 10, heading: 0 },
];
const views = env.VIEWS ? VIEWS.filter((v) => env.VIEWS.split(',').includes(v.name)) : VIEWS;
mkdirSync(OUT, { recursive: true });

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const page = await (await browser.newContext({ viewport: SIZE })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 600)));
await page.goto(`${base}/scripts/atmosphere-shots/index.html`);
const up = await page.waitForFunction(() => window.shots?.ready || window.shots?.errors?.length, null, { timeout: 300000, polling: 500 }).then(() => true).catch(() => false);
if (!up || errors.length) {
  console.error('the page did not come up:', errors.join('; '));
  process.exit(1);
}
const rows = [];
let failed = 0;
for (const level of LEVELS) {
  for (const v of views) {
    const placed = await page.evaluate((s) => window.shots.place(s), { ...v, level });
    const start = await page.evaluate(() => window.shots.frames);
    await page.waitForFunction((n) => window.shots.frames >= n + 3, start, { timeout: 300000, polling: 100 });
    const url = await page.evaluate(() => document.getElementById('host').toDataURL('image/png'));
    const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    const file = `${v.name}.${level}.png`;
    writeFileSync(join(OUT, file), png);
    const { data, info } = await sharp(png).removeAlpha().resize({ width: BAR.width }).raw().toBuffer({ resolveWithObject: true });
    const m = filmMeasure({ data, width: info.width, height: info.height, channels: info.channels });
    const frameMs = await page.evaluate(() => window.shots.frameMs);
    rows.push({ file, level, ...v, ...placed, ...m, frameMs });
    console.log(file, `dark ${m.dark.toFixed(2)} median ${m.median.toFixed(2)} bright ${m.bright.toFixed(2)} spread ${m.spread.toFixed(2)} sat ${m.saturation.toFixed(2)}`, `${frameMs} ms`);
  }
}
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 5).join('; ')); failed++; }
writeFileSync(join(OUT, 'measures.json'), `${JSON.stringify({ size: [SIZE.width, SIZE.height], rows }, null, 1)}\n`);
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
