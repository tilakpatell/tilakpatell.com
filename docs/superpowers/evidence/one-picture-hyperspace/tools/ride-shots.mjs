// The one-picture lane's hyperspace pictures (./ride-page.js): a ship
// riding hyperspace's tunnel, each kind at a few moments of the jump's own
// clock, on a quality level, in software WebGL at 1280 × 720.
//
//   node ride-shots.mjs <suffix> [--out <dir>] [--kinds falcon,cruiser] [--at 1700,2600,3400] [--quality high,low] [--turn]
//
// The files are <kind>-<at>[-front][-low]-<suffix>.jpg (High has no level in its
// name; `--turn`, `-front`: the ship turned about, the side the heart ahead lights to the camera), in --out (this lane's evidence folder unless given). The clock is
// the page's own: each moment is reached by stepping it 50 ms a frame from
// the start, so the ride is where the jump puts it then, and the frame kept
// is the third drawn at that reading.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const HERE = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const suffix = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'before';
const out = resolve(arg('out', HERE));
const kinds = String(arg('kinds', 'falcon,cruiser')).split(',');
const moments = String(arg('at', '1700,2600,3400')).split(',').map(Number);
const tiers = String(arg('quality', 'high,low')).split(',');
const turn = argv.includes('--turn');
mkdirSync(out, { recursive: true });

const sharp = (await import('sharp')).default;
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.js'), cacheDir: join(ROOT, 'node_modules/.vite-one-picture-ride'), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const { chromium } = await import('playwright-core');
const { findChromium, angleFor, launchArgs } = await import(join(ROOT, 'scripts/lib/chromium.mjs'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false }) });
let failures = 0;
try {
  for (const tier of tiers) {
    for (const kind of kinds) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      await ctx.addInitScript((q) => {
        window.localStorage.setItem('tp-quality', JSON.stringify(q));
        window.localStorage.setItem('tp-software', JSON.stringify('on'));
      }, tier);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
      page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url().replace(base, '')}`));
      await page.goto(`${base}/docs/superpowers/evidence/one-picture-hyperspace/tools/ride.html?kind=${kind}&quality=${tier}${turn ? '&turn=1' : ''}`, { timeout: 300000 });
      await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 300000 });
      let clock = 0;
      for (const at of moments) {
        while (clock < at) {
          clock = Math.min(at, clock + 50);
          const before = await page.evaluate((c) => ((window.__clock = c), window.frames), clock);
          await page.waitForFunction((n) => window.frames > n || window.failed || window.done, before, { timeout: 120000 });
        }
        const seen = await page.evaluate(() => window.frames);
        await page.waitForFunction((n) => window.frames >= n + 3 || window.failed || window.done, seen, { timeout: 120000 });
        const name = `${kind}-${at}${turn ? '-front' : ''}${tier === 'high' ? '' : `-${tier}`}-${suffix}.jpg`;
        const png = await page.screenshot({ timeout: 300000 });
        await sharp(png).jpeg({ quality: 86 }).toFile(join(out, name));
        console.log(name, (await page.evaluate(() => (window.failed ? 'FAILED' : window.done ? 'done' : 'riding'))));
      }
      if (errors.length) {
        failures += 1;
        console.log(`${kind} ${tier}: page errors`, errors.slice(0, 3));
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failures ? 1 : 0);
