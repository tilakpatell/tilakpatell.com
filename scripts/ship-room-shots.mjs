/* global window */
// A walked ship's rooms shot alone (scripts/preview/ship-room.html), against a dev server already up.
//
//   node scripts/ship-room-shots.mjs [--kind rv] [--url http://127.0.0.1:5188] [--out dir] [--quality high] [--bare]
//
// Writes <out>/<kind>-<view>.png for each of the kind's VIEWS; each line `ok …` or `FAIL …`, exit code the FAILs.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const kind = String(flag('kind', 'rv'));
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const out = resolve(String(flag('out', 'ship-rooms')));
const quality = String(flag('quality', 'high'));
const bare = argv.includes('--bare');

// where each view stands: x, eye height, z, yaw (0 toward the nose, −z), pitch
export const VIEWS = {
  rv: [
    { name: 'from-cab', at: [-0.3, 1.6, -0.3, Math.PI, -0.12] },
    { name: 'galley', at: [-0.4, 1.6, 0.9, Math.PI + 0.75, -0.25] },
    { name: 'dinette', at: [0.6, 1.55, 2.6, 0.55, -0.22] },
    { name: 'to-bedroom', at: [-0.4, 1.6, 2.8, Math.PI, -0.1] },
    { name: 'bedroom', at: [-0.45, 1.6, 4.3, Math.PI - 0.15, -0.3] },
  ],
};

await mkdir(out, { recursive: true });
let fails = 0;
const exe = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const browser = await chromium.launch({ executablePath: existsSync(exe) ? exe : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log(`FAIL page error: ${e.message}`));
await page.goto(`${url}/scripts/preview/ship-room.html?kind=${kind}&quality=${quality}${bare ? '&bare=1' : ''}`);
await page.waitForFunction(() => window.__shipRoom?.ready || window.__shipRoom?.error, null, { timeout: 240000 });
const error = await page.evaluate(() => window.__shipRoom.error);
if (error) {
  console.log(`FAIL ${error}`);
  process.exit(1);
}
for (const v of VIEWS[kind] ?? []) {
  await page.evaluate((a) => window.__shipRoom.shot(...a), v.at);
  const file = join(out, `${kind}-${v.name}${bare ? '-bare' : ''}.png`);
  await page.locator('canvas').screenshot({ path: file, timeout: 120000 });
  console.log(`ok   ${v.name}: ${file}`);
}
await browser.close();
process.exit(fails);
