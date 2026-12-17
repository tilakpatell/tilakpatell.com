/* global window */
// How the blast shooters open the site: the universe map on this machine's GPU (Playwright's Chromium through
// ANGLE on Direct3D 11, the RTX's), at a quality level and a size, with a clock of the shooter's own.
//
// The clock: once `hold()` is called, the page's time (performance.now and every requestAnimationFrame's stamp)
// stops, and runs again only by `step(n)`, a 60th of a second a frame. So a strip of pictures is at the times it
// says however long a 4K screenshot takes, and the frame on screen while one is taken is the one stepped to.
// Before `hold()` the page runs on the wall's clock, as a visitor's does, so it loads as it always loads.
//
//   import { openBlastPage } from './blast-page.mjs';
//   const p = await openBlastPage({ base, quality: 'ultra', width: 3840, height: 2160 });
//   await p.hold(); await p.step(6); await p.shot('out.png'); await p.close();

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const LOCAL = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--js-flags=--max-old-space-size=8192'];

// the page's own clock, put in before anything of the site runs
function clockScript() {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCancel = window.cancelAnimationFrame.bind(window);
  const vc = { on: false, t: 0, step: 1000 / 60, budget: 0, drawn: 0 };
  window.__blastClock = vc;
  let queue = new Map();
  let id = 1e6;
  performance.now = () => (vc.on ? vc.t : realNow());
  window.requestAnimationFrame = (cb) => {
    if (!vc.on) return realRaf(cb);
    queue.set(++id, cb);
    return id;
  };
  window.cancelAnimationFrame = (n) => (queue.delete(n) ? undefined : realCancel(n));
  const pump = () => {
    if (vc.on && vc.budget > 0 && queue.size) {
      const q = queue;
      queue = new Map();
      vc.t += vc.step;
      vc.budget -= 1;
      for (const cb of q.values()) {
        try {
          cb(vc.t);
        } catch (e) {
          console.error(e);
        }
      }
      vc.drawn += 1;
    }
    realRaf(pump);
  };
  realRaf(pump);
  vc.hold = () => {
    if (vc.on) return;
    vc.t = Math.max(vc.t, realNow());
    vc.on = true;
  };
  // (and let go: what was waiting for a frame gets the wall's next one)
  vc.release = () => {
    vc.on = false;
    const q = queue;
    queue = new Map();
    for (const cb of q.values()) realRaf(cb);
  };
}

export async function openBlastPage({ base, quality = 'ultra', width = 3840, height = 2160, ship = 'xwing', store = {} } = {}) {
  const exe = process.env.CHROME ?? (existsSync(LOCAL) ? LOCAL : undefined);
  const browser = await chromium.launch({ executablePath: exe, args: ARGS });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await ctx.addInitScript(clockScript);
  await ctx.addInitScript(
    ({ q, s, more }) => {
      const put = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-universe-ship': `"${s}"`, 'tp-sound': 'off', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-quality': q, ...more };
      for (const [k, v] of Object.entries(put)) window.localStorage.setItem(k, v);
      window.__tpKeepFrames = true;
    },
    { q: quality, s: ship, more: store },
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  const gpu = await page.evaluate(() => {
    const r = window.__universeDebug.renderer;
    const gl = r.getContext?.();
    const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (r.isWebGPURenderer ? 'webgpu' : 'unknown');
  });
  return {
    browser,
    page,
    errors,
    gpu,
    // stop the page's clock where it is
    hold: () => page.evaluate(() => window.__blastClock.hold()),
    release: () => page.evaluate(() => window.__blastClock.release()),
    // run it `n` frames on, a 60th of a second each, and wait for them to be drawn
    step: (n = 1) =>
      page.evaluate(() => window.__blastClock.hold()).then(() => page.evaluate(
        (k) =>
          new Promise((done) => {
            const vc = window.__blastClock;
            const want = vc.drawn + k;
            vc.budget += k;
            const wait = () => (vc.drawn >= want ? done(vc.t) : setTimeout(wait, 2));
            wait();
          }),
        n,
      )),
    shot: (path, clip) => page.screenshot({ path, ...(clip ? { clip } : null) }),
    close: () => browser.close(),
  };
}
