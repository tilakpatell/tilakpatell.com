/* global window */
// The universe map's star field and Milky Way from the home system, shot at
// fixed poses: the pictures the sky's stars, catalogue and survey are judged
// by, before and after (docs/superpowers/evidence/astra-star-field/).
//
//   node scripts/star-sky-shots.mjs <out dir> [--quality high] [--set sky|far] [--root <a checkout to serve: main's, for the before>]
//
// The ship is put at one place above the home system and turned five ways:
// `home` (the sun and a planet in the frame), `core` and `anti` (toward the
// galactic heart, sky/place.js's HOME_BEARING, and away), `side` (a quarter
// turn off that line) and `pole` (up out of the plane). `--set far` shoots the far worlds instead: from home toward Marvel
// and toward Middle-earth, and from beside Marvel toward Invincible (the
// places from universe/layout.js). Each is the canvas itself, read after a drawn frame (a page
// screenshot of a software-drawn canvas can catch half a frame), written as
// <view>.jpg at quality 88. It prints each view's time a frame over ten
// frames and which survey and catalogue files the page asked for. Headless Chromium draws in software here: the pictures
// show what is drawn, and say nothing of a real chip's frame time.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { parseArgs } from './lib/args.mjs';
import { findChromium } from './lib/chromium.mjs';

const args = parseArgs(process.argv.slice(2));
const OUT = resolve(args._[0] ?? 'lab/universe/star-sky');
const QUALITY = args.quality ?? 'high';
const ROOT = resolve(args.root ?? fileURLToPath(new URL('..', import.meta.url)));
// (one place, so two runs frame the same sky; the map's own units)
const AT = [1110, 380, 531];
// (the heart lies along sky/place.js's HOME_BEARING from home: `core` faces it, `anti` away, `side` across the plane's
// line; `home` has the sun and a planet in the frame)
const VIEWS = { home: [-0.9, -0.43, 0], core: [-0.9374, 0.3482, 0], anti: [0.9374, -0.3482, 0], side: [0.5, 0.86, 0], pole: [0, -1, 1.2] };

const FAR = args.set === 'far';

mkdirSync(OUT, { recursive: true });
const { createServer } = await import('vite');
// (its own dev server, deaf to the files: a save made while it shoots would reload the page under it)
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-quality', q);
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
}, QUALITY);
const page = await ctx.newPage();
const errors = [];
const asked = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('response', (r) => /astra\/(sky\/|galactic)/.test(r.url()) && asked.push(`${r.status()} ${r.url().replace(base, '')}`));
await page.goto(`${base}/?quality=${QUALITY}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => Boolean(window.__universeDebug?.state?.ship && window.__universe), null, { timeout: 600000, polling: 500 });
await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
// (the survey and the catalogue stream in after the first sky, and fade up over a second)
await page.waitForTimeout(15000);
await page.evaluate(() => window.__universe().frames(8));
// (the far set: stood at `from`, facing `to`)
const facing = (from, to) => {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  return [from, dx, dz, Math.atan2(dy, Math.hypot(dx, dz))];
};
let shots = Object.entries(VIEWS).map(([name, [bx, bz, pitch]]) => [name, [AT, bx, bz, pitch]]);
if (FAR) {
  const { POSITIONS: at } = await server.ssrLoadModule('/src/components/universe/layout.js');
  const off = [0, 1, 2].map((i) => at.invincible[i] - at.marvel[i]);
  const len = Math.hypot(...off);
  // (beside Marvel on Invincible's side, so Marvel itself is behind the camera)
  const beside = at.marvel.map((v, i) => v + (off[i] / len) * 900);
  shots = [
    ['home-marvel', facing(AT, at.marvel)],
    ['home-middleearth', facing(AT, at.middleearth)],
    ['marvel-invincible', facing(beside, at.invincible)],
  ];
}
for (const [name, [from, bx, bz, pitch]] of shots) {
  await page.evaluate(([at, bx, bz, pitch]) => window.__universeDebug.teleport(...at, Math.atan2(-bx, -bz), pitch), [from, bx, bz, pitch]);
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__universe().frames(8));
  const [w, h, url] = await page.evaluate(async () => {
    await window.__universe().frames(1);
    const c = window.__universeDebug.renderer.domElement;
    return [c.width, c.height, c.toDataURL('image/jpeg', 0.88)];
  });
  writeFileSync(join(OUT, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  // (ten drawn frames, timed: software GL here, so the number compares two runs and says nothing of a real chip)
  const ms = await page.evaluate(async () => {
    const t = performance.now();
    await window.__universe().frames(10);
    return (performance.now() - t) / 10;
  });
  console.log(`${name}: ${w} × ${h}, ${ms.toFixed(0)} ms a frame`);
}
console.log(`asked for:\n${asked.join('\n')}`);
if (errors.length) console.log(`errors:\n${errors.slice(0, 8).join('\n')}`);
await browser.close();
await server.close();
process.exit(errors.length ? 1 : 0);
