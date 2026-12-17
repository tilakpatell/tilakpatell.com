// Manual check, not in npm test (needs Chromium): node src/astra/atmosphere/nodes-check.mjs [--gl]
// ./nodes.js's applyAir, drawn by three's node renderer (WebGPU where Chromium has it, else --gl: its WebGL 2
// backend), against ./sky.js's march at 48 random eyes, directions, suns and distances, the same steps.
// Exits 1 when a case's light is off by more than 3 % (at least 1e-5) or what is let through by over 0.01.
/* global window */
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from '../../../scripts/lib/chromium.mjs';
import { EARTH } from './medium.js';
import { march, multiScatterLUT, transmittanceLUT } from './sky.js';
import { AIR_LEVELS } from './nodes.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const air = EARTH, lut = transmittanceLUT(air), ms = multiScatterLUT(air, lut);
let seed = 20261216;
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const unit = () => { const y = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), h = Math.sqrt(1 - y * y); return [h * Math.cos(a), y, h * Math.sin(a)]; };
const cases = [];
for (let i = 0; i < 48; i++) {
  const km = [0.002, 0.3, 2, 10, 40, 400][i % 6];
  const up = unit(), view = unit(), sun = unit();
  const maxKm = i % 3 ? 1e9 : 1 + 60 * rnd();
  const { glow, through } = march(air, { eye: up.map((v) => v * (air.bottom + km)), view, sun, lut, ms, maxKm, steps: AIR_LEVELS.ultra.steps });
  cases.push({ up, km, view, sun, maxKm, glow, through });
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: [...launchArgs({ angle: angleFor() }), '--enable-unsafe-webgpu'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 400)));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/atmosphere-shots/nodes.html${process.argv.includes('--gl') ? '?gl=1' : ''}`);
await page.waitForFunction(() => window.ready || false, null, { timeout: 180000 }).catch(() => errors.push('the page did not come up'));
let failed = errors.length;
if (!failed) {
  const backend = await page.evaluate(() => window.backend());
  const out = await page.evaluate((c) => window.run(c), cases.map(({ up, km, view, sun, maxKm }) => ({ up, km, view, sun, maxKm })));
  let worst = 0;
  cases.forEach((k, i) => {
    const e = Math.abs(lum(out[i].glow) - lum(k.glow)) / Math.max(lum(k.glow), 1e-5);
    const t = Math.max(...[0, 1, 2].map((c) => Math.abs(out[i].through[c] - k.through[c])));
    worst = Math.max(worst, e);
    if (e > 0.03 || t > 0.01) { failed++; console.log('off', i, `${(e * 100).toFixed(2)} %`, 'through', t.toFixed(4)); }
  });
  console.log(`applyAir (${backend}) against march: ${cases.length - failed}/${cases.length} within 3 %, worst ${(worst * 100).toFixed(2)} %`);
}
if (errors.length) console.error(errors.slice(0, 5).join('\n'));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
