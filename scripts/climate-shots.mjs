/* global window */
// The life on a world's land, drawn: this lane's fields (src/astra/climate/) placing the
// site's own scanned trees (public/astra/plants/) and grass on the world's own ground,
// shot from 2 km, 200 m and standing, so the forest, its edges and its meadows are
// judged by eye. The page is scripts/climate-shots/ (scene.js says what it draws).
// Runs anywhere; in software GL a frame's time says nothing of a real chip.
//   node scripts/climate-shots.mjs [SIZE=1920x1080] [OUT=lab/climate-shots]
//   on the desktop: scripts/desktop/proof.mjs script --script climate-shots --serve none
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) ?? `${k}=${d}`).split('=')[1];
const [w, h] = arg('SIZE', '1920x1080').split('x').map(Number);
const OUT = process.env.OUT || arg('OUT', join(ROOT, 'lab/climate-shots'));
// Pelara (u1:mw:0:2) at 43.5° N 123° W: temperate forest, 66 % crown cover, 744 mm a year (the fields).
const SITE = 'seed=614&r=6625.84&kelvin=285.76&tilt=21.4&g=10.08&k=1&eq=285.76&lon=-123&lat=43.5';
export const SHOTS = {
  'forest-from-2km': { km: 2, look: -0.42, heading: 0.6 },
  'edge-and-meadow-from-200m': { km: 0.2, look: -0.28, heading: 0.6 },
  'standing-in-grass': { km: 0.0017, look: -0.06, heading: 0.6, grass: 34 },
};

async function main() {
  mkdirSync(OUT, { recursive: true });
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[shots]')) console.error('page:', m.text()); });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${url}scripts/climate-shots/index.html?${SITE}`, { timeout: 600000 });
  page.setDefaultTimeout(1800000);
  const built = await page.evaluate(() => window.shots.ready);
  console.log('built', built);
  // the meadow at a forest's edge, found on the fields: stood in, and seen from 200 m back and up
  const edge = await page.evaluate(() => window.shots.findEdge());
  console.log('edge', edge);
  const back = (m) => ({ x: edge.x + Math.sin(edge.heading) * m, z: edge.z + Math.cos(edge.heading) * m, heading: edge.heading });
  SHOTS['edge-and-meadow-from-200m'] = { ...SHOTS['edge-and-meadow-from-200m'], ...back(420) };
  SHOTS['standing-in-grass'] = { ...SHOTS['standing-in-grass'], ...back(0) };
  SHOTS['forest-from-2km'] = { ...SHOTS['forest-from-2km'], ...back(1300) };
  const result = { site: SITE, built, edge, shots: {} };
  for (const [name, at] of Object.entries(SHOTS)) {
    const s = await page.evaluate((a) => window.shots.place(a), at);
    await page.waitForTimeout(200);
    const s2 = await page.evaluate((a) => window.shots.place(a), at); // textures settled
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    result.shots[name] = { ...at, ...s2, first: s };
    console.log(name, s2);
  }
  writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 1));
  await browser.close();
  await server.close();
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
