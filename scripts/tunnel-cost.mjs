/* global window, document, requestAnimationFrame, WebGLRenderingContext, WebGL2RenderingContext */
// What a frame costs through a jump: the GL draw calls a frame on the page's
// own canvas (the world under the tunnel) and on the jump's overlay
// (hyperspace3d/scene.js's canvas.hyperspace-canvas), counted by wrapping
// WebGL's draw calls, frame by frame, while the overlay is up. In software GL
// the times mean little; the counts are the same on any chip. For the times,
// run it on a real GPU (CHROME, ANGLE).
//
// With the dev server up (npx vite --port 5199 --strictPort --host 127.0.0.1):
//   node scripts/tunnel-cost.mjs [jump|gate] [quality] [ship]
//     jump: the map's own hyperspace jump to the Star Wars sector (__universeDebug.travel)
//     gate: that jump, then flown forward into the gate's crossing to the galaxy
//   BASE (http://127.0.0.1:5199), CHROME, ANGLE (swiftshader), OUT (a JSON of every frame)
// Prints, while the overlay is up (a jump's frames, not its stage parked between jumps): the five
// worst frames (their index, time, the page's address then, and each canvas's draws), then frames,
// the page's frames that drew, the page's draws and the overlay's (each a total and a mean a
// frame), and the frame time's median and worst.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const mode = process.argv[2] ?? 'jump';
const quality = process.argv[3] ?? 'low';
const ship = process.argv[4] ?? 'xwing';
const BASE = (process.env.BASE ?? 'http://127.0.0.1:5199').replace(/\/$/, '');
const ANGLE = process.env.ANGLE ?? 'swiftshader';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: [`--use-angle=${ANGLE}`, '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([q, s]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
      window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
      window.localStorage.setItem('tp-software', JSON.stringify('on'));
      window.localStorage.setItem('tp-quality', JSON.stringify(q));
      // every draw call, counted by the canvas it draws on
      const count = { page: 0, overlay: 0 };
      for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
        if (!C) continue;
        for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
          const f = C.prototype[name];
          if (!f) continue;
          C.prototype[name] = function (...a) {
            if (this.canvas?.classList?.contains('hyperspace-canvas')) count.overlay++;
            else count.page++;
            return f.apply(this, a);
          };
        }
      }
      const frames = [];
      window.__tunnelCost = frames;
      let last = 0;
      const tick = (now) => {
        const up = Boolean(document.querySelector('canvas.hyperspace-canvas'));
        // (the overlay parked between jumps is a 1 × 1 canvas: not a jump's frame)
        const c = document.querySelector('canvas.hyperspace-canvas');
        if (up && c && c.width > 1) frames.push({ ms: last ? now - last : 0, page: count.page, overlay: count.overlay, at: window.location.hash });
        count.page = count.overlay = 0;
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    [quality, ship],
  );
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?quality=${quality}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded', timeout: 600000 });
  await page.waitForFunction(() => Boolean(window.__universeDebug?.state?.ship), null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    window.__tunnelCost.length = 0;
    window.__universeDebug.travel('starwars');
  });
  const up = () => page.evaluate(() => Boolean(document.querySelector('canvas.hyperspace-canvas')));
  const waitOut = async (secs) => {
    let seen = false;
    for (let t = 0; t < secs; t++) {
      const on = await up().catch(() => false);
      if (on) seen = true;
      else if (seen) return true;
      await page.waitForTimeout(1000);
    }
    return false;
  };
  if (mode === 'gate') {
    await waitOut(180);
    await page.waitForTimeout(3000);
    await page.evaluate(() => (window.__tunnelCost.length = 0));
    await page.mouse.click(640, 400).catch(() => {});
    await page.keyboard.down('w');
    await waitOut(900);
    await page.keyboard.up('w').catch(() => {});
  } else await waitOut(180);
  const frames = await page.evaluate(() => window.__tunnelCost.slice());
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(frames));
  const n = frames.length;
  const sum = (k) => frames.reduce((a, f) => a + f[k], 0);
  const drew = frames.filter((f) => f.page > 0).length;
  const ms = frames.map((f) => f.ms).filter((v) => v > 0).sort((a, b) => a - b);
  const worst = frames.map((f, i) => ({ i, ms: Math.round(f.ms), at: f.at, page: f.page, overlay: f.overlay })).sort((a, b) => b.ms - a.ms).slice(0, 5);
  console.log(JSON.stringify({ worst }));
  console.log(JSON.stringify({ mode, quality, ship, frames: n, pageDrew: drew, pageDraws: sum('page'), pagePerFrame: +(sum('page') / Math.max(1, n)).toFixed(1), overlayDraws: sum('overlay'), overlayPerFrame: +(sum('overlay') / Math.max(1, n)).toFixed(1), msMedian: ms[ms.length >> 1] ?? null, msWorst: ms.at(-1) ?? null }));
} finally {
  await browser.close();
}
