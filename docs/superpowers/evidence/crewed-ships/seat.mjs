/* global window, requestAnimationFrame, performance */
// The seat in flight, the cover on and off: a frame's time and draws.
//
//   node docs/superpowers/evidence/crewed-ships/seat.mjs <kind> [quality]
//
// With the dev server up (`npx vite --port 5173`; BASE= for another), the
// map opens in the pilot's seat of <kind> (falcon, xwing, cruiser, rv) in
// software GL at 960×540, warms for WARM ms (25,000 by default: SwiftShader
// compiles late), then measures three seconds a mode, three rounds of each:
// the cover on (`post.cover.on`, the default), off, and the cockpit not drawn
// at all. Each line: the middle frame's milliseconds of each round, the draws
// a frame (`renderer.info`) and the parts the cover drew. NOLIVE=1 keeps the
// seat's painted sphere in place of its live reflections (`window.__tpNoLive`),
// for the probe's cost. MAP=galaxy takes the galaxy's seat in its first system
// instead (`__galaxyDebug`), where there's no cover to turn off: its `on` and
// `off` lines are both as it flies.
import { chromium } from 'playwright-core';

const kind = process.argv[2] ?? 'falcon';
const quality = process.argv[3] ?? 'high';
const base = process.env.BASE ?? 'http://localhost:5173';
const galaxy = process.env.MAP === 'galaxy';
const hook = galaxy ? '__galaxyDebug' : '__universeDebug';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([k, painted]) => {
    for (const [a, b] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': JSON.stringify(k), 'tp:universe-seat': '"cockpit"', 'tp-worlds': '"load"', 'tp-software': '"on"' })) window.localStorage.setItem(a, b);
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    if (painted) window.__tpNoLive = true;
  }, [kind, Boolean(process.env.NOLIVE)]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // (a cold dev server can take minutes over the first page)
  await page.goto(`${base}/?quality=${quality}#/${galaxy ? 'galaxy' : 'universe'}`, { timeout: 300000, waitUntil: 'commit' });
  await page.waitForFunction((h) => window[h]?.state?.ship && (h === '__galaxyDebug' || window[h].state.model) && window[h].state.cabK >= 1, hook, { timeout: 300000, polling: 500 });
  // (the frame guard's sharpness held, so a slow frame doesn't change what's measured; the overlay switchable)
  await page.evaluate((h) => {
    const d = window[h];
    Object.defineProperty(d.post, 'sharpness', { get: () => 1, set: () => {}, configurable: true });
    const overlay = d.post.overlay.bind(d.post);
    window.__seatOff = false;
    d.post.overlay = (s, c) => overlay(window.__seatOff ? null : s, c);
  }, hook);
  await page.waitForTimeout(Number(process.env.WARM ?? 25000));
  const measure = (mode) =>
    page.evaluate(
      ([mode, h]) =>
        new Promise((done) => {
          const d = window[h];
          if (d.post.cover) d.post.cover.on = mode !== 'off';
          window.__seatOff = mode === 'none';
          setTimeout(() => {
            const dts = [];
            let calls = 0;
            let n = 0;
            let last = performance.now();
            const end = last + 3000;
            const tick = () => {
              const now = performance.now();
              dts.push(now - last);
              calls += d.renderer.info.render.calls;
              n++;
              last = now;
              if (now < end) requestAnimationFrame(tick);
              else done({ p50: dts.sort((a, b) => a - b)[Math.floor(dts.length / 2)], calls: Math.round(calls / n), size: d.post.cover?.size ?? '-' });
            };
            requestAnimationFrame(tick);
          }, 1200);
        }),
      [mode, hook],
    );
  const modes = { on: 'cover on', off: 'cover off', none: 'cockpit not drawn' };
  const res = { on: [], off: [], none: [] };
  for (let i = 0; i < 3; i++) for (const m of Object.keys(modes)) res[m].push(await measure(m));
  for (const m of Object.keys(modes)) console.log(`${kind} ${modes[m].padEnd(18)} p50 ${res[m].map((x) => x.p50.toFixed(1)).join(' ')} ms  draws ${res[m][0].calls}  parts ${res[m][0].size}`);
} finally {
  if (errors.length) console.log('errors:', errors.slice(0, 5));
  await browser.close();
}
