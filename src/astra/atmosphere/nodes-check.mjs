// Manual check, not in npm test (needs Chromium): node src/astra/atmosphere/nodes-check.mjs [--gl]
// ./nodes.js's applyAir, drawn by three's node renderer (WebGPU where Chromium has it, else --gl: its WebGL 2
// backend), against ./sky.js's march at 48 random eyes, directions, suns and distances, both its paths:
// the per-pixel march against the same steps (light within 3 %, at least 1e-5; let through within 0.01),
// and the tables (from inside the air) with their light within 12 % of the same march and what they let
// through within 0.015 of 3,000 steps (at 40 km the 32-step march is itself 0.03 off; from above the
// air both paths march, held to the same steps). Exits 1 past that.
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
  const fine = march(air, { eye: up.map((v) => v * (air.bottom + km)), view, sun, lut, ms, maxKm, steps: 3000 }).through;
  cases.push({ up, km, view, sun, maxKm, glow, through, fine });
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
let failed = 0;
const gl = process.argv.includes('--gl') ? '&gl=1' : '';
for (const path of [{ name: 'per pixel', t2: 0, light: 0.03, keep: 0.01, want: 'through' }, { name: 'tables', t2: 1, light: 0.12, keep: 0.015, want: 'fine' }]) {
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/atmosphere-shots/nodes.html?t2=${path.t2}${gl}`);
  await page.waitForFunction(() => window.ready || false, null, { timeout: 180000 }).catch(() => errors.push('the page did not come up'));
  if (errors.length) break;
  const backend = await page.evaluate(() => window.backend());
  const out = await page.evaluate((c) => window.run(c), cases.map(({ up, km, view, sun, maxKm }) => ({ up, km, view, sun, maxKm })));
  let worst = 0, keep = 0, off = 0;
  cases.forEach((k, i) => {
    const e = Math.abs(lum(out[i].glow) - lum(k.glow)) / Math.max(lum(k.glow), 1e-5);
    const t = Math.max(...[0, 1, 2].map((c) => Math.abs(out[i].through[c] - k[k.km > air.top - air.bottom ? 'through' : path.want][c])));
    worst = Math.max(worst, e);
    keep = Math.max(keep, t);
    if (e > path.light || t > path.keep) { off++; console.log('off', i, `${(e * 100).toFixed(2)} %`, 'through', t.toFixed(4)); }
  });
  failed += off;
  console.log(`applyAir, ${path.name} (${backend}): ${cases.length - off}/${cases.length} held, worst light ${(worst * 100).toFixed(2)} %, through ${keep.toFixed(4)}`);
}
if (errors.length) console.error(errors.slice(0, 5).join('\n'));
await browser.close();
await server.close();
process.exit(failed || errors.length ? 1 : 0);
