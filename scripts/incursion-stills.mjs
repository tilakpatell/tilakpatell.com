/* global window, document */
// The Doomsday masthead's stills: the incursion scene
// (src/components/avengers/incursion/) photographed at the reading for none,
// two, four and six fronts held, and at midnight's break-up, so a visitor
// whose browser can't draw it, who has pinned the graphics to Low, or who
// asks for less motion and then for midnight sees this same scene, never a
// drawing that stands in for it.
//
//   public/images/avengers/incursion-<held>.webp   (0, 2, 4, 6)
//   public/images/avengers/incursion-midnight.webp
//
// Shot at 1920 × 1200 on High with the page's words hidden, through the dev
// hook (`window.__INCURSION__.world.hold(state)`), so it wants the dev
// server up: npx vite --port 5199 --strictPort. Software GL is enough; the
// first frame takes minutes there while the shaders build.
//
// Run:   node scripts/incursion-stills.mjs [--base http://localhost:5199]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { gapOf } from '../src/components/avengers/incursion/rules.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'public/images/avengers');
const at = process.argv.indexOf('--base');
const BASE = at > 0 ? process.argv[at + 1] : 'http://localhost:5199';
const W = 1920;
const H = 1200;
// (the clock's pace of its own: a fixed moment, so every still has the same clouds and the same turn)
const T = 40;

const SHOTS = [
  ...[0, 2, 4, 6].map((held) => ({ name: `incursion-${held}`, state: { gap: gapOf(held / 6), t: T } })),
  { name: 'incursion-midnight', state: { gap: -0.86, burst: 0.55, t: T + 9 } },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.addInitScript(() => {
  for (const [k, v] of [['tp-intro', '1'], ['tp-start', '"universe"'], ['tp-3d', 'on'], ['tp-sound', 'off']]) window.localStorage.setItem(k, v);
});
await page.goto(`${BASE}/?quality=high&calibrate=off#/avengers`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => document.querySelector('.dd-sky-stage')?.dataset.gl === 'on' && window.__INCURSION__, null, { timeout: 900000, polling: 1000 });
// everything but the sky off (the words, their scrims, the site's chrome): the still is the sky alone
await page.addStyleTag({ content: 'body * { visibility: hidden !important; } .dd-sky, .dd-sky * { visibility: visible !important; } .dd-sky::before, .dd-sky::after { display: none !important; }' });
for (const { name, state } of SHOTS) {
  await page.evaluate((s) => window.__INCURSION__.world.hold(s), state);
  await page.waitForTimeout(8000);
  // (the sky fills the masthead, which fills the window at the top of the page: the window's
  // shot, given time, since a frame at this size in software GL takes many seconds)
  const png = await page.screenshot({ timeout: 600000 });
  const file = join(OUT, `${name}.webp`);
  const info = await sharp(png).webp({ quality: 82, effort: 6 }).toFile(file);
  console.log(`${name}.webp ${(info.size / 1024).toFixed(0)} kB`);
}
await browser.close();
