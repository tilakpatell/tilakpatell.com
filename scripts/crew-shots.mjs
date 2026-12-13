/* global window, requestAnimationFrame */
// The gun stations from the gunner's seat, in software GL: each ship's station
// (src/components/cockpit/stations/) shown through the dev preview
// (__universeDebug.gunner), the gunner's HUD over it, at a few aims round the
// ship. Each shot says the aim, the heat, and one frame's draw calls and
// triangles, the station's within them (the design's A4:
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md).
// With the dev server up (npx vite --port 5173):
//   node scripts/crew-shots.mjs [out dir] [quality] [kinds, comma-separated]
//     quality: high (the default), mid or low; kinds: falcon,xwing,cruiser,rv
//   W, H (1280 × 720), PORT (5173), CHROME, TAIL=1 (a foe closing from behind: the warning),
//   NOLIVE=1 (the station's painted sphere in place of its live reflections: window.__tpNoLive)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'crew-shots';
const quality = process.argv[3] ?? 'high';
const kinds = (process.argv[4] ?? 'falcon,xwing,cruiser,rv').split(',');
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
mkdirSync(out, { recursive: true });

// where to look from each station: ahead, off to one side and up, and the turret's own best view
const AIMS = {
  falcon: [{ y: 0, p: 0.12 }, { y: 1.1, p: 0.35 }, { y: -2.6, p: 0.05 }],
  xwing: [{ y: 0, p: 0.05 }, { y: 1.3, p: 0.2 }, { y: -0.6, p: 0.6 }],
  cruiser: [{ y: 0, p: -0.5 }, { y: 1.6, p: -0.9 }, { y: -2.4, p: -0.2 }],
  rv: [{ y: 0, p: 0.08 }, { y: 1.5, p: 0.25 }, { y: -2.2, p: 0.1 }],
};

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((painted) => {
    if (painted) window.__tpNoLive = true;
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
  }, Boolean(process.env.NOLIVE));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${process.env.PORT ?? 5173}/?quality=${quality}#/universe`);
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && window.__universeDebug.state.model, null, { timeout: 300000, polling: 500 });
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
              const n = { calls: r.info.render.calls, triangles: r.info.render.triangles };
              r.info.autoReset = true;
              done(n);
            });
          });
        }),
    );
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const summary = [];
  for (const kind of kinds) {
    // (seated in the preview, then the station's built off the next frames)
    const opts = process.env.TAIL ? { tail: true } : null;
    await page.evaluate(([k, o]) => window.__universeDebug.gunner(k, null, o), [kind, opts]);
    for (let t = 0; t < 120; t++) {
      const d = await page.evaluate(() => window.__universeDebug.gunner());
      if (d.built === kind && d.ridden) break;
      await wait(250);
    }
    await wait(1500);
    for (const [i, aim] of AIMS[kind].entries()) {
      const d = await page.evaluate(([k, a, o]) => window.__universeDebug.gunner(k, a, o), [kind, aim, opts]);
      await wait(1500);
      const f = await frame();
      await page.screenshot({ path: `${out}/${kind}-${i}.png` });
      const line = { kind, aim, built: d.built, ridden: d.ridden, calls: f.calls, triangles: f.triangles };
      summary.push(line);
      console.log(JSON.stringify(line));
    }
  }
  await page.evaluate(() => window.__universeDebug.gunner(null));
  console.log(JSON.stringify({ shots: summary.length, errors: errors.length }));
} finally {
  for (const e of errors.slice(0, 10)) console.log('error:', e);
  await browser.close();
}
