// At the Black Lake boat position, count a bright pixel that goes dark and
// bright again (or the reverse) in three frames. Use software GL so the
// sample positions and depth precision can be reproduced on another machine.
// CHROMIUM=/path/to/chrome node scripts/hogwarts-window-shimmer.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-window-shimmer',
  optimizeDeps: { entries: ['scripts/fixtures/hogwarts-window-shimmer.js'] },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: 'swiftshader' }) });
  const page = await browser.newPage();
  await page.route('**/window-shimmer.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Hogwarts windows</title>' }));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/window-shimmer.html`);
  const { filtered, unfiltered } = await page.evaluate(async () => (await import('/scripts/fixtures/hogwarts-window-shimmer.js')).windowShimmer());
  console.log({ filtered, unfiltered });
  assert.ok(unfiltered.meanLitPixels > 500, 'the moonlit castle and its windows must be in view');
  assert.ok(filtered.meanLitPixels >= unfiltered.meanLitPixels * 0.70, 'windows must remain lit through the camera motion');
  assert.ok(filtered.reversals < unfiltered.reversals * 0.75, 'the window filter must reduce brief brightness reversals');
} finally {
  await browser?.close();
  await server.close();
}
