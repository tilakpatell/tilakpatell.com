/* global window */
// A station's goods and a loader up close (docks lane 4e), for its evidence:
// scripts/preview/loaders-shot.html through the dev server (npx vite --port
// 5188), in headless Chromium, a PNG a view. The family's kit is the site's
// own file (public/models/universe/inside/kit-<family>.glb), its crate cut by
// places/kitCrate.js and the loader drawn by places/haulDraw.js, as a docked
// station draws them; ?old=1 draws the stall's crates as the box they were.
//
//   node scripts/loaders-shot.mjs <out.png> [family=own&good=coaxium&old=1]
// Prints the cut crate's size and the frame's draws and triangles.

import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const [out, query = ''] = process.argv.slice(2);
if (!out) throw new Error('node scripts/loaders-shot.mjs <out.png> [query]');
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/scripts/preview/loaders-shot.html?${query}`);
  await page.waitForFunction(() => window.__done, null, { timeout: 180000 });
  console.log(JSON.stringify({ ...(await page.evaluate(() => window.__done)), errors }));
  await page.screenshot({ path: out });
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
