/* global window, requestAnimationFrame */
// A boost on the universe map in software GL, four shots: at cruise, as the
// burn lights, held, and let go. For looking at the boost's look before and
// after a change to lib/flight/speedFeel.js, lib/three/speedFx.js,
// universe/rush.js or engines.js (docs/decisions/2026-12-09-the-boost-look.md).
// It holds W, then Shift.
// Each shot says the ship's speed, the boost's level (`streak`), the chase distance
// and the lens, and one frame's draw calls and triangles, with what hangs on
// the camera (the boost's own draws: super speed's lines; the streaks before).
// With the dev server up (npx vite --port 5173):
//   node scripts/boost-shots.mjs [ship] [out dir] [quality]
//     ship: falcon (the default), xwing, cruiser, rv, destroyer; quality: high (the default), mid or low
//   W, H (1280 × 720), PORT (5173), CHROME
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ship = process.argv[2] ?? 'falcon';
const out = process.argv[3] ?? 'boost-shots';
const quality = process.argv[4] ?? 'high';
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((s) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
  }, ship);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${process.env.PORT ?? 5173}/?quality=${quality}#/universe`, { timeout: 180000 });
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && window.__universeDebug.state.model, null, { timeout: 300000, polling: 500 });
  await page.mouse.click(W / 2, H / 2);
  const st = () =>
    page.evaluate(() => {
      const d = window.__universeDebug;
      const s = d.state;
      return { speed: +s.ship.speed.toFixed(2), streak: +(s.streak ?? 0).toFixed(3), dist: +(s.cam?.dist ?? 0).toFixed(3), fov: +d.camera.fov.toFixed(2) };
    });
  // (one frame's calls: counted from just after the scene's frame to just after the next)
  const frame = () =>
    page.evaluate(
      () =>
        new Promise((done) => {
          const r = window.__universeDebug.renderer;
          requestAnimationFrame(() => {
            r.info.autoReset = false;
            r.info.reset();
            requestAnimationFrame(() => {
              const n = { calls: r.info.render.calls, triangles: r.info.render.triangles, onCamera: 0 };
              window.__universeDebug.camera.traverseVisible((o) => (o.isMesh || o.isPoints || o.isLine) && n.onCamera++);
              r.info.autoReset = true;
              done(n);
            });
          });
        }),
    );
  const until = async (fn, ms, what) => {
    const t = Date.now();
    for (;;) {
      const v = await st();
      if (fn(v)) return v;
      if (Date.now() - t > ms) return console.log('timed out:', what, v), v;
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  const shot = async (name) => {
    await page.screenshot({ path: `${out}/${ship}-${name}.png`, timeout: 180000 });
    console.log(name, JSON.stringify(await st()), JSON.stringify(await frame()));
  };
  const cruise = await page.evaluate(async () => {
    const { cruiseOf, hullFlight } = await import('/src/components/universe/ship.js');
    const { state } = window.__universeDebug;
    return cruiseOf(state.stats, state.build ? null : hullFlight(state.kind));
  });
  await page.keyboard.down('KeyW');
  await until((v) => v.speed > cruise * 0.9, 300000, 'cruise');
  await new Promise((r) => setTimeout(r, 4000));
  await shot('1-cruise');
  await page.keyboard.down('ShiftLeft');
  await until((v) => v.streak > 0.2, 300000, 'lighting');
  await shot('2-lighting');
  await until((v) => v.streak > 0.97, 120000, 'boost');
  await new Promise((r) => setTimeout(r, 1500));
  await shot('3-boost');
  await page.keyboard.up('ShiftLeft');
  await until((v) => v.streak < 0.3, 60000, 'letting go');
  await shot('4-letgo');
  await page.keyboard.up('KeyW');
} finally {
  console.log(errors.length ? `errors: ${errors.slice(0, 6).join('\n')}` : 'no page errors');
  await browser.close();
}
