/* global window, requestAnimationFrame */
// The free roam's ground moving under you, measured (galaxy/surface/roam.js):
// out from the landing in hops of 260 m (a move's worth) to 2 km and past,
// each move left to make itself as it does in play (its own frames, or its
// worker's), and for each: the frames it took, the frame's own time spent on
// it (`work`), the frame it went in on (`swap`), the wall time, and the
// longest frame while it was being made against the frames between moves.
// Through the dev server (npx vite --port 5188).
//
//   node scripts/roam-check.mjs <world> [hops = 8]
//   QUALITY=high …  (the device tier)
//   VIEW=480x270 …  (the window: small, so a software GL's frames are short
//                   enough for the ground's own cost to show)
//   OUT=<dir> …     (roam-<world>-<quality>.json written there)
// Frame times under a software GL are relative, not a GPU's: read `work`,
// `swap` and `frames`, and a move's longest frame beside the idle ones.

import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const [world = 'lothal', hops = '8'] = process.argv.slice(2);
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const chrome = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'; // (CHROME, else the one Playwright keeps here: scripts/lib/chromium.mjs)
const [vw, vh] = (process.env.VIEW ?? '480x270').split('x').map(Number);
const HOP = 260;

const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
await ctx.addInitScript(() => {
  localStorage.setItem('tp-intro', '1');
  localStorage.setItem('tp-start', '"universe"');
  localStorage.setItem('tp-universe-ship', '"xwing"');
  localStorage.setItem('tp-galaxy-panel', '"tucked"');
  sessionStorage.setItem('tp-galaxy-intro', '1');
  localStorage.setItem('tp-worlds', JSON.stringify('load'));
  localStorage.setItem('tp-software', JSON.stringify('on'));
  localStorage.setItem('tp-galaxy-mode-ask', JSON.stringify('never'));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}/?quality=${quality}#/galaxy/${world}/surface`);
const landBy = Date.now() + Number(process.env.PHASE_WAIT ?? 1500000);
while (!(await page.evaluate(() => Boolean(window.__surface?.()?.phase)))) {
  if (Date.now() > landBy) throw new Error('the world never came down (PHASE_WAIT)');
  const go = page.getByText('Go in anyway');
  if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
  await page.waitForTimeout(2000);
}
await page.waitForTimeout(4000);
for (let i = 0; i < 6 && (await page.evaluate(() => window.__surface?.()?.phase)) !== 'walk'; i++) {
  await page.evaluate(() => window.__surfaceDo('advance', 40));
  await page.waitForTimeout(2000);
}
await page.evaluate(() => window.__tpGuardOff?.());
if (!(await page.evaluate(() => Boolean(window.__surfaceScene?.roam?.())))) throw new Error(`${world} has no free roam (a game level, or no ground)`);

// (every frame's length, kept on the page: read between the hops)
await page.evaluate(() => {
  window.__frames = [];
  let last = performance.now();
  const tick = (t) => {
    window.__frames.push(t - last);
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const frames = () => page.evaluate(() => window.__frames.splice(0));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
const round = (v) => Math.round(v * 10) / 10;

const rows = [];
for (let i = 1; i <= Number(hops); i++) {
  // (frames with the ground at rest, for the move's to stand beside)
  await page.waitForTimeout(6000);
  const idle = (await frames()).slice(1);
  const before = await page.evaluate(() => window.__surfaceScene.roam());
  const t0 = Date.now();
  await page.evaluate(([x]) => window.__surfaceDo('teleport', x, 0, Math.PI / 2), [i * HOP]);
  await page.waitForFunction((n) => window.__surfaceScene.roam().moves > n, before.moves, { timeout: Number(process.env.MOVE_WAIT ?? 600000), polling: 100 });
  const wall = Date.now() - t0;
  // (the frame after it went in too: the new mesh and map reach the graphics chip on it)
  await page.waitForTimeout(1500);
  const moving = await frames();
  const after = await page.evaluate(() => {
    const i = window.__surfaceScene.renderer?.info?.render;
    return { roam: window.__surfaceScene.roam(), living: window.__surfaceScene.living?.() ?? null, calls: i?.drawCalls ?? i?.calls, tris: i?.triangles };
  });
  const row = { at: i * HOP, frames: after.roam.frames - before.frames, work: after.roam.work ?? null, swap: after.roam.swap, off: after.roam.off ?? false, wall, idle: round(med(idle)), idleWorst: round(Math.max(0, ...idle)), worst: round(Math.max(0, ...moving)), relaid: after.living?.queued ?? null, calls: after.calls, tris: after.tris };
  rows.push(row);
  console.log(JSON.stringify(row));
}
const sum = { world, quality, view: `${vw}x${vh}`, moves: rows.length, frames: round(med(rows.map((r) => r.frames))), work: round(med(rows.map((r) => r.work ?? 0))), swap: round(med(rows.map((r) => r.swap))), swapWorst: Math.max(...rows.map((r) => r.swap)), wall: med(rows.map((r) => r.wall)), idle: round(med(rows.map((r) => r.idle))), worst: Math.max(...rows.map((r) => r.worst)), idleWorst: Math.max(...rows.map((r) => r.idleWorst)) };
console.log('summary', JSON.stringify(sum));
if (process.env.OUT) {
  mkdirSync(process.env.OUT, { recursive: true });
  writeFileSync(`${process.env.OUT}/roam-${world}-${quality}.json`, JSON.stringify({ ...sum, rows }, null, 2));
}
if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
await browser.close();
