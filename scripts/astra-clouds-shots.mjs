/* global window, document */
// The cloud lane's proof shots: Astra's clouds, air and weather (src/astra)
// from the same named cameras, first as main draws them (every switch off:
// old.*), then with the lane's switches on (new.*): from orbit, from 60 km
// over a deck, from flight height over broken cloud, from the ground looking
// up and along the horizon, from inside a cloud, toward and away from a low
// sun, and three of the weather (rain under a deck, snow, distant showers). Ultra, then Low once for the views every level must draw alike.
// The plan is scripts/lib/cloud-shots.mjs (tested); the page is
// scripts/astra-clouds/ (no interface over the picture).
//
//   node scripts/astra-clouds-shots.mjs                       # every view, old and new, at 1280x720
//   SIZE=3840x2160 node scripts/astra-clouds-shots.mjs        # the owner's proof size
//   VIEWS=orbit-noon,low-sun-away SETS=new LOW=0 FRAMES=24 node scripts/astra-clouds-shots.mjs
//   on the owner's GPU: node scripts/desktop/proof.mjs script --ref <branch> --script astra-clouds-shots --serve none --args "SIZE=3840x2160"
//
//   SIZE    WxH, default 1280x720          OUT     where the pictures go, default lab/astra-clouds/shots
//   VIEWS   names from the plan            SETS    old,new
//   LOW     0 leaves Low's round out       FRAMES  frames drawn after a camera is placed (default 24:
//           the cloud pass marches one pixel in sixteen a frame, so under 16 it has not filled)
// Writes <OUT>/<set>.<view>.<level>.png and <OUT>/shots.json (each picture's camera, sun and time, and
// whether its ground was ready). Software GL where there is no chip: minutes a picture, and a frame's
// time there says nothing of a real one.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { parseFrames, parseSize, settleExpression, settleLimitMs } from './lib/judge-run.mjs';
import { SETS, VIEWS, headingOf, pages, pick, plan } from './lib/cloud-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = process.env;
const OUT = env.OUT ? (isAbsolute(env.OUT) ? env.OUT : join(process.cwd(), env.OUT)) : join(ROOT, 'lab/astra-clouds/shots');
const SIZE = parseSize(env.SIZE ?? '1280x720');
const FRAMES = parseFrames(env.FRAMES ?? '24');
const rows = plan({ sets: pick(env.SETS, Object.keys(SETS), 'SETS'), views: pick(env.VIEWS, VIEWS.map((v) => v.name), 'VIEWS'), low: env.LOW !== '0' });
mkdirSync(OUT, { recursive: true });

// the page and its copy of Astra, a folder a set (the switches are read as Astra's modules load)
const HOST_AT = `lab/astra-clouds/host/${process.pid}`;
const HOST = join(ROOT, HOST_AT);
rmSync(HOST, { recursive: true, force: true });
for (const [set, switches] of Object.entries(SETS)) {
  mkdirSync(join(HOST, set), { recursive: true });
  cpSync(join(ROOT, 'src/astra'), join(HOST, set, 'src'), { recursive: true, filter: (f) => !/[\\/]tests([\\/]|$)/.test(f) });
  cpSync(join(ROOT, 'scripts/astra-clouds/host.js'), join(HOST, set, 'host.js'));
  writeFileSync(join(HOST, set, 'index.html'), readFileSync(join(ROOT, 'scripts/astra-clouds/index.html'), 'utf8').replace('globalThis.__ASTRA_ELEVATE__ = [];', `globalThis.__ASTRA_ELEVATE__ = ${JSON.stringify(switches)};`));
}

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const LIMIT = settleLimitMs(SIZE);
const record = { size: [SIZE.width, SIZE.height], frames: FRAMES, switches: SETS, pictures: [] };
let failed = 0;

for (const p of pages(rows)) {
  const page = await (await browser.newContext({ viewport: SIZE })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  page.on('console', (m) => m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 600))); // a shader that did not compile says so here
  await page.goto(`${base}/${HOST_AT}/${p.set}/index.html?${new URLSearchParams({ at: p.at, site: p.site.join(',') })}`);
  const up = await page.waitForFunction(() => window.shots?.ready || window.shots?.errors?.length, null, { timeout: 1200000, polling: 1000 }).then(() => true).catch(() => false);
  const broke = await page.evaluate(() => window.shots.errors).catch(() => ['the page did not answer']);
  if (!up || broke.length) {
    console.error(p.set, p.at, 'did not come up:', broke.join('; ') || 'timed out', errors.join('; '));
    failed += p.rows.length;
    await page.context().close();
    continue;
  }
  for (const row of p.rows) {
    const v = row.view;
    const t = Date.now();
    const shot = { h: v.h, look: v.look, sun: v.sun, sunUp: v.sunUp, level: row.level, heading: 0, precip: v.precip, fog: v.fog, squall: v.squall, lightning: v.lightning };
    // placed once to learn where the sun stands over the site, then again facing as the view asks
    const first = await page.evaluate((s) => window.shots.place(s), shot);
    const spot = await page.evaluate((s) => window.shots.place(s), { ...shot, heading: headingOf(v.face, first.sunAzimuth) });
    const start = await page.evaluate(() => window.shots.frames);
    const settled = await page.waitForFunction(settleExpression(start, v.h !== 'orbit', FRAMES).replaceAll('window.judge', 'window.shots'), null, { timeout: LIMIT, polling: 500 }).then(() => true).catch(() => false);
    const url = await page.evaluate(() => document.getElementById('host').toDataURL('image/png')).catch(() => null);
    const ok = !!url && url.length > 1000;
    if (ok) writeFileSync(join(OUT, row.file), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    else failed++;
    record.pictures.push({ file: row.file, set: row.set, level: row.level, view: v.name, shows: v.shows, at: v.at, site: v.site, spot, settled, ok, frameMs: await page.evaluate(() => window.shots.frameMs).catch(() => null) });
    console.log(row.file, ok ? 'ok' : 'NOT CAPTURED', settled ? 'settled' : 'NOT SETTLED', Date.now() - t, 'ms');
  }
  if (errors.length) console.error(p.set, 'page errors:', [...new Set(errors)].slice(0, 5).join('; '));
  await page.context().close();
}
writeFileSync(join(OUT, 'shots.json'), `${JSON.stringify(record, null, 1)}\n`);
await browser.close();
await server.close();
rmSync(HOST, { recursive: true, force: true });
if (failed) {
  console.error(`${failed} of ${rows.length} pictures were not taken`);
  process.exit(1);
}
