/* global window, document, requestAnimationFrame */
// The Star Destroyer's bridge glass from the universe map's lift, in a browser: the Destroyer
// flown on the map, gone below (L's decks), the hangar lift taken (aboard/ShipLift.jsx), the
// tour's bridge opened and the eye put at the glass over the bow, so the world and the sun her
// windows show are where she was on the map (src/components/universe/ships/whereSheIs.js). It
// also writes what the windows were told (outsideState.js's outsideNow) beside each picture, and
// fails on a page error or on the tour's standing orbit in place of her place.
//
//   node scripts/capital-below-shot.mjs [--quality ultra] [--size 3840x2160] [--out lab/capital-below] [--port 5313]
//     [--heading 1.2] [--pitch 0.15]   her pose on the map before going below
//
// On the owner's desktop (scripts/desktop/proof.mjs script --script capital-below-shot): pictures
// under process.env.OUT, the browser from process.env.CHROME.

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const quality = String(args.quality ?? 'high');
const out = resolve(ROOT, String(process.env.OUT ?? args.out ?? 'lab/capital-below'));
const port = Number(args.port ?? 5313);
const [sw, sh] = String(args.size ?? '1280x720').split('x').map(Number);
const heading = Number(args.heading ?? 1.2);
const pitch = Number(args.pitch ?? 0.15);
// (the bridge's glass over the bow, imperial-tour-check.mjs's 'at-the-glass-the-bow', and the port windows)
const ANGLES = [
  ['glass-bow', [0, 1.7, -7.82], [0, -0.35, -16]],
  ['port-windows', [-4.9, 1.68, -5.4], [-12, -1.6, -11.5]],
];
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const screen = { width: sw || 1280, height: sh || 720 };
const ctx = await browser.newContext({ viewport: screen, screen });
ctx.setDefaultNavigationTimeout(600000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-start', '"universe"');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-tour', 'skipped');
  set('tp-map3d', 'force');
  set('tp-universe-ship', JSON.stringify('destroyer'));
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const rows = [];
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};
const outsideNow = () =>
  page.evaluate(async () => {
    const m = await import('/src/runtime/imperial/outsideState.js');
    return { outside: m.outsideNow(), standing: m.outsideNow() === m.STANDING };
  });

try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(3000);
  await page.evaluate(([h, p]) => {
    const d = window.__universeDebug;
    d.teleport(d.state.ship.x, d.state.ship.y, d.state.ship.z, h, p);
  }, [heading, pitch]);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `map-before-${quality}.jpg`), type: 'jpeg', quality: 92, timeout: 120000 });
  const ship = await page.evaluate(() => {
    const s = window.__universeDebug.state.ship;
    return { x: s.x, y: s.y, z: s.z, heading: s.heading, pitch: s.pitch };
  });
  // below: her own decks, then to the hangar lift's stop (the spur), facing it, and E
  await page.evaluate(async () => {
    const d = window.__universeDebug;
    await d.dock.want();
    d.dock.aboard('destroyer');
  });
  await page.waitForFunction(() => window.__universeDebug.dock.now()?.phase === 'inside', null, { timeout: 600000, polling: 500 });
  const lift = await page.evaluate(() => (window.__universeDebug.dock.now().me?.spots ?? []).find((s) => s.kind === 'shipLift') ?? null);
  if (!lift) throw new Error('no hangar lift on her decks');
  await page.evaluate((l) => window.__universeDebug.dock.put(l.x, l.z + 0.4, 0), lift);
  await page.waitForTimeout(1500);
  await page.locator('canvas').first().click({ position: { x: screen.width / 2, y: screen.height / 2 } }).catch(() => {});
  await page.keyboard.press('e');
  await page.waitForSelector('dialog.imperial-lift[open]', { timeout: 120000 });
  await page.waitForFunction(() => typeof window.__imperialTour?.change === 'function', null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__imperialTour.change('bridge'));
  await page.waitForFunction(() => window.__imperialTour.room?.()?.id === 'bridge' || window.__imperialTour.built?.().includes('bridge'), null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(4000);
  const told = await outsideNow();
  if (told.standing) fail('the windows show the tour’s standing orbit, not where she is');
  // the picture is the room alone
  await page.evaluate(() => {
    const canvas = document.querySelector('.imperial-tour canvas');
    for (const el of document.body.querySelectorAll('*')) if (el !== canvas && !el.contains(canvas)) el.style.setProperty('visibility', 'hidden', 'important');
  });
  for (const [name, eye, look] of ANGLES) {
    await page.evaluate(async ([eye, look]) => {
      const cam = window.__imperialTour.camera();
      cam.position.set(...eye);
      cam.lookAt(...look);
      const next = () => new Promise((r) => requestAnimationFrame(() => r()));
      for (let i = 0; i < 6; i++) await next();
    }, [eye, look]);
    await page.waitForTimeout(1500);
    const shot = `bridge-${name}-${quality}.jpg`;
    await page.locator('.imperial-tour canvas').first().screenshot({ path: join(out, shot), type: 'jpeg', quality: 92, timeout: 120000 });
    rows.push({ view: name, quality, shot, ship, ...told });
    console.log(JSON.stringify({ view: name, shot, world: told.outside.world?.id ?? null, radius: told.outside.world?.radius ?? null, sun: told.outside.sun }));
  }
} catch (e) {
  fail(e.message);
  await page.screenshot({ path: join(out, `failed-${quality}.jpg`), type: 'jpeg', quality: 80 }).catch(() => {});
}
if (errors.length) fail(`page errors: ${errors.slice(0, 3).join(' | ')}`);
await writeFile(join(out, `report-${quality}.json`), JSON.stringify({ quality, rows, errors }, null, 2));
await browser.close();
await server.close();
console.log(failed ? 'FAILED' : 'ALL OK');
process.exit(failed ? 1 : 0);
