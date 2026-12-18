/* global window, document */
// A preview page's canvas, drawn on this machine's GPU and saved: for the
// made-ahead effects (scripts/preview/hyperspace-tunnel.html and the like),
// judged beside their references and Karma twins.
//
//   node scripts/ships/page-shot.mjs <url> <out.png> [--w 3840 --h 2160] [--wait 6000]
//
// The page draws once and sets window.__ready; its canvas is read as PNG.
// CHROME names the browser (default: Playwright's Chromium on Windows), drawn
// through ANGLE on Direct3D 11, the RTX's.

import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const [url, out] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
if (!url || !out) {
  console.error('usage: node scripts/ships/page-shot.mjs <url> <out.png> [--w 3840 --h 2160] [--wait 6000]');
  process.exit(2);
}
const W = Number(arg('w', 3840));
const H = Number(arg('h', 2160));
const WAIT = Number(arg('wait', 60000));

const local = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const exe = process.env.CHROME ?? (existsSync(local) ? local : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
try {
  const page = await browser.newPage({ viewport: { width: Math.min(W, 1920), height: Math.min(H, 1080) } });
  page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
  const sep = url.includes('?') ? '&' : '?';
  await page.goto(`${url}${sep}w=${W}&h=${H}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: WAIT });
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const data = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  console.log(`${out} (${W}x${H}) on ${gpu}`);
} finally {
  await browser.close();
}
