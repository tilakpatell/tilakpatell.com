// Manual check, not in npm test (needs Chromium): node scripts/atmosphere-shots/shadow-check.mjs
// createSunShadow (src/astra/atmosphere/sunshadow.js) end to end on three.js: a mesh of hills drawn from
// above into its heightfield and marched toward the sun, read back, against heightfieldShadow on the same
// hills sampled at the field's texels. Exits 1 when more than 2 % of texels differ by over 0.1 (the mesh's
// triangles and the field's cells differ a little at crests), or nothing is in shadow.
/* global window */
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from '../lib/chromium.mjs';
import { heightfieldShadow } from '../../src/astra/atmosphere/terrainshadow.js';
import { HILLS } from './hills.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SPAN = 32000;
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/atmosphere-shots/shadow.html`);
await page.waitForFunction(() => window.ready || false, null, { timeout: 120000 });
let failed = 0;
for (const [el, az] of [[8, 10], [3, 200], [15, 95]]) {
  const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
  const sun = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
  const { n, out } = await page.evaluate((s) => window.check(s), sun);
  const cell = SPAN / n;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = HILLS((i + 0.5) * cell - SPAN / 2, (j + 0.5) * cell - SPAN / 2);
  const cpu = heightfieldShadow({ heights, n, cellM: cell, sun, reachM: SPAN / 2 });
  let bad = 0, shaded = 0;
  for (let i = 0; i < n * n; i++) { if (Math.abs(cpu[i] - out[i]) > 0.1) bad++; if (cpu[i] < 0.5) shaded++; }
  const ok = bad <= 0.02 * n * n && shaded > 0;
  if (!ok) failed++;
  console.log(`sun ${el}° at ${az}°: ${n * n - bad}/${n * n} texels within 0.1 (${shaded} shaded on the CPU) ${ok ? 'ok' : 'OFF'}`);
}
if (errors.length) { console.error(errors.join('; ')); failed++; }
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
