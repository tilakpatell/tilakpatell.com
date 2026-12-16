/* global window, document */
// One of the owner’s stations staged alone and shot (scripts/fixtures/station.html;
// --more "station=home", Projects unless said):
// the site’s conversion of his reference station, from the
// reference’s own stops or any camera, at any level, with each part of the
// picture switchable, and, given a folder of the reference’s own renders of
// the same views, each held against its own: the share of pixels further
// apart than 16 in 255 and the two pictures’ mean light.
//
//   node scripts/station-check.mjs [--out lab/station] [--tier high] [--views hangar,gameboy,deck,…]
//     [--size 3840x2160] [--small] [--more "tone=film&bloom=three"] [--tag name] [--against <folder of <view>.png>]
//
// A picture is drawn at the size asked for, 3840 x 2160 unless --size says larger (the owner, 2026-12-15: 4K
// pictures); --small lets a smaller look of your own through (and a hold --against his 1,000-wide pictures).
// The canvas’s buffer and the picture written are each checked to be that size (scripts/lib/capture.mjs).
// A view is a stop’s id, @x,y,z,yaw,pitch, ^x,y,z,lx,ly,lz (an eye and what it looks at) or %az,el,r; with
// one of those in the list the views are parted by semicolons. --name a,b,c names the pictures in order.
//
// Through a dev server it starts itself (Vite) and Chromium’s software GL: nothing here says what a real
// graphics chip draws or how fast. Writes <out>/<view>-<tier>[-tag].png and a report; lab/ is git-ignored.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { FOUR_K, sizeFaults, sizeOf } from './lib/capture.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? true) : fallback;
};
const OUT = arg('out', 'lab/station');
const TIER = arg('tier', 'high');
// (a view of your own has commas in it, `@x,y,z,yaw,pitch`: with one in the list, the views are parted by semicolons)
const VIEWS = String(arg('views', 'hangar')).split(/[;@%^]/.test(String(arg('views', ''))) ? ';' : ',');
const NAMES = arg('name', '') ? String(arg('name')).split(',') : [];
const MORE = arg('more', '');
const TAG = arg('tag', '');
const AGAINST = arg('against', '');
const [W, H] = sizeOf(arg('size', FOUR_K.join('x')));
if (process.argv.indexOf('--small') < 0 && (W < FOUR_K[0] || H < FOUR_K[1])) throw new Error(`--size ${W}x${H} is under ${FOUR_K.join('x')}: a picture handed in is 4K (pass --small for a look of your own)`);
const PORT = Number(process.env.PORT ?? 5197);

const { createServer } = await import('vite');
process.chdir(ROOT);
const vite = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
let browser;
let bad = 0;
const rows = [];
try {
  mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => {
    bad += 1;
    console.error(`page error: ${String(e).slice(0, 800)}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.error(`[${m.type()}] ${m.text().slice(0, 500)}`);
  });
  for (const [i, view] of VIEWS.entries()) {
    const name = NAMES[i] ?? view.replace(/[^a-z0-9]+/gi, '_');
    await page.goto(`http://127.0.0.1:${PORT}/scripts/fixtures/station.html?view=${encodeURIComponent(view)}&tier=${TIER}&w=${W}&h=${H}${MORE ? `&${MORE}` : ''}`);
    await page.waitForFunction(() => window.__STATION__?.ready, null, { timeout: 900000 });
    const info = await page.evaluate(() => window.__STATION__);
    if (info.failed) throw new Error(`${view}: ${info.failed.slice(0, 1200)}`);
    const file = `${OUT}/${name}-${TIER}${TAG ? `-${TAG}` : ''}.png`;
    const buffer = await page.evaluate(() => [document.getElementById('c').width, document.getElementById('c').height]);
    // (the fixture’s scene target is made the canvas’s size, W by H at a pixel ratio of 1: scripts/fixtures/station.js)
    const faults = sizeFaults({ want: [W, H], buffer, scene: buffer });
    if (faults.length) throw new Error(`${view}: ${faults.join('; ')}`);
    await page.locator('#c').screenshot({ path: file });
    const meta = await sharp(file).metadata();
    if (meta.width !== W || meta.height !== H) throw new Error(`${file} is ${meta.width} x ${meta.height}, not ${W} x ${H}`);
    const row = { view, tier: TIER, more: MORE, calls: info.calls, triangles: info.triangles, textures: info.textures, zone: info.zone, ms: info.ms, heap: info.heap, painted: info.painted, shot: file };
    let said = `${view.padEnd(9)} ${info.calls} calls, ${info.triangles} triangles, ${info.textures} textures, in ${info.zone}; ms ${JSON.stringify(info.ms)}`;
    const ref = AGAINST && `${AGAINST}/${name}.png`;
    if (ref && existsSync(ref)) {
      const [pa, pb] = await Promise.all([file, ref].map((f) => sharp(f).removeAlpha().resize(W, H).raw().toBuffer()));
      let far = 0;
      let sa = 0;
      let sb = 0;
      for (let i = 0; i < pa.length; i += 3) {
        if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > 16) far += 1;
        sa += pa[i] + pa[i + 1] + pa[i + 2];
        sb += pb[i] + pb[i + 1] + pb[i + 2];
      }
      row.apart = Number(((100 * far) / (pa.length / 3)).toFixed(2));
      row.mean = [Number((sa / pa.length).toFixed(2)), Number((sb / pb.length).toFixed(2))];
      said += `; against the reference: ${row.apart}% of pixels over 16 apart, mean ${row.mean[0]} to its ${row.mean[1]}`;
    }
    rows.push(row);
    console.log(said);
  }
} catch (e) {
  bad += 1;
  console.error(String(e?.message ?? e));
} finally {
  await browser?.close();
  await vite.close();
}
writeFileSync(`${OUT}/report-${TIER}${TAG ? `-${TAG}` : ''}.json`, `${JSON.stringify({ size: [W, H], renderer: 'software (SwiftShader): no real graphics chip', rows }, null, 2)}\n`);
process.exit(bad ? 1 : 0);
