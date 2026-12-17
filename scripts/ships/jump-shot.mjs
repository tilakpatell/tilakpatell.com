/* global window, document */
// The site's own jump to lightspeed, shot in the page at 3840 × 2160 on this
// machine's GPU at a quality level: the PICTURE rule's frame (the game's own
// light, the RTX 5090, Ultra), taken at set moments after the jump begins.
//
//   node scripts/ships/jump-shot.mjs <site url> <out prefix> [--at 1500,2500,3500]
//     [--level ultra] [--w 3840 --h 2160] [--no-volume]
//
// The page is loaded at the level (localStorage 'tp-quality'), the overlay's
// code fetched ahead as a visitor's page has it, and the jump started as the
// command palette starts it (`tp:hyperspace`). With --no-volume the tunnel's
// Houdini cube is refused, so the walls are the noise walls: today's frame
// from the same camera. Each moment is `<prefix>-<ms>.png`, the page's whole
// viewport at its own size, device pixel ratio 1.

import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);
const VALUED = ['--at', '--level', '--w', '--h'];
const [url, prefix] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !VALUED.includes(all[i - 1]));
if (!url || !prefix) {
  console.error('usage: node scripts/ships/jump-shot.mjs <site url> <out prefix> [--at 1500,2500] [--level ultra] [--w 3840 --h 2160] [--no-volume]');
  process.exit(2);
}
const W = Number(arg('w', 3840));
const H = Number(arg('h', 2160));
const LEVEL = arg('level', 'ultra');
const AT = String(arg('at', '1500,2500,3500')).split(',').map(Number);

const local = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const exe = process.env.CHROME ?? (existsSync(local) ? local : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
  if (flag('no-volume')) await page.route(/\/hyperspace\/tunnel-\d+\.(webp|json)/, (r) => r.abort());
  await page.addInitScript((level) => window.localStorage.setItem('tp-quality', level), LEVEL);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  await page.evaluate(() => import('/src/components/Hyperspace.jsx')).catch(() => {});
  // (a quiet moment for the kept stage to be made and its cube fetched, as a visitor's page has)
  await page.waitForTimeout(8000);
  const t0 = Date.now();
  await page.evaluate(() => window.dispatchEvent(new Event('tp:hyperspace')));
  for (const at of AT) {
    const wait = at - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    const out = `${prefix}-${at}.png`;
    await page.screenshot({ path: out, timeout: 120000 });
    console.log(`${out} (${W}x${H}, ${LEVEL}${flag('no-volume') ? ', no volume' : ''}) at ${Date.now() - t0} ms`);
  }
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const level = await page.evaluate(() => window.localStorage.getItem('tp-quality'));
  console.log(`on ${gpu}, level ${level}`);
} finally {
  await browser.close();
}
