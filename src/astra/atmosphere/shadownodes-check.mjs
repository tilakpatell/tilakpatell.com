// Manual check, not in npm test (needs Chromium): node src/astra/atmosphere/shadownodes-check.mjs [--gl]
// createShadowNodes (./shadownodes.js) end to end on three's node renderer (WebGPU where Chromium has it,
// --gl its WebGL 2 backend): a mesh of hills drawn from above into the field and marched toward the sun,
// and the hills drawn from above with terrainSun(positionWorld) (what the engine's ground reads), read
// back, against heightfieldShadow on the same hills at the field's texels. Exits 1 when more than 2 %
// of texels differ by over 0.1 (the mesh's triangles and the field's cells differ a little at crests), or
// nothing is in shadow. The targets' row order differs by backend: it is read off the heights target (against
// the hills themselves) and the shadow is read in the same order.
/* global window */
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from '../../../scripts/lib/chromium.mjs';
import { heightfieldShadow } from './terrainshadow.js';
import { HILLS } from '../../../scripts/atmosphere-shots/hills.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SPAN = 32000;
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: [...launchArgs({ angle: angleFor() }), '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 400)));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/atmosphere-shots/shadownodes.html${process.argv.includes('--gl') ? '?gl=1' : ''}`);
await page.waitForFunction(() => window.ready || false, null, { timeout: 180000 }).catch(() => errors.push('the page did not come up'));
let failed = errors.length;
if (!failed) {
  const backend = await page.evaluate(() => window.backend());
  // the backend's row order, read off the heights (both targets are written alike): straight or turned over
  const hb = await page.evaluate(() => window.check({ sun: [1, 0, 0.1] }));
  const cellH = SPAN / hb.n, rowErr = (flip) => { let e = 0; for (let j = 0; j < hb.n; j += 4) for (let i = 0; i < hb.n; i += 4) e += Math.abs(HILLS((i + 0.5) * cellH - SPAN / 2, (j + 0.5) * cellH - SPAN / 2) - hb.out[(flip ? hb.n - 1 - j : j) * hb.n + i]); return e; };
  const flip = rowErr(true) < rowErr(false);
  console.log(`${backend}: the targets read back ${flip ? 'last row first' : 'first row first'}; heights within ${(Math.min(rowErr(true), rowErr(false)) / (hb.n / 4) ** 2).toFixed(2)} m on average`);
  for (const [el, az] of [[8, 10], [3, 200], [15, 95]]) {
    const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
    const sun = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
    const { n, out: raw } = await page.evaluate((s) => window.check(s), sun);
    const out = flip ? Array.from({ length: n * n }, (_, k) => raw[(n - 1 - Math.floor(k / n)) * n + (k % n)]) : raw;
    const cell = SPAN / n;
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = HILLS((i + 0.5) * cell - SPAN / 2, (j + 0.5) * cell - SPAN / 2);
    const field = heightfieldShadow({ heights, n, cellM: cell, sun, reachM: SPAN / 2 });
    // terrainSun fades the field's last 4 % to the open sun (so its edge draws no line): the same here
    const ss = (t) => { const x = Math.min(1, Math.max(0, t / 0.04)); return x * x * (3 - 2 * x); };
    const cpu = field.map((v, k) => { const uu = ((k % n) + 0.5) / n, vv = (Math.floor(k / n) + 0.5) / n; return 1 + (v - 1) * ss(Math.min(uu, vv, 1 - uu, 1 - vv)); });
    let bad = 0, shaded = 0;
    for (let i = 0; i < n * n; i++) { if (Math.abs(cpu[i] - out[i]) > 0.1) bad++; if (cpu[i] < 0.5) shaded++; }
    const ok = bad <= 0.02 * n * n && shaded > 0;
    if (!ok) failed++;
    console.log(`${backend}, sun ${el}° at ${az}°: ${n * n - bad}/${n * n} texels within 0.1 (${shaded} shaded on the CPU) ${ok ? 'ok' : 'OFF'}`);
  }
}
if (errors.length) console.error(errors.slice(0, 5).join('\n'));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
