/* global window */
// Hogsmeade’s iron, before and after it wears the street: a lamp post close
// to and the street from its end, by day (13:00) and at night (21:00), the
// village entered at that hour (it takes the grounds’ hour as it is built).
// `window.__tpNoShine`, set before the page is made, is the before.
//
//   node docs/superpowers/evidence/hogsmeade-iron/shots.mjs   (TIER=high OUT=lab/iron PORT=5298 ONLY=before|after)
//
// A page a shot set (the village built once each), Chromium on ANGLE as
// scripts/hogwarts-outside-shots.mjs runs it, the frame held until its draw
// count holds still. Writes <hour>-<before|after>-<view>.png and a sheet,
// sheet-<view>.png: before above after, day left, night right.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { findChromium, launchArgs, angleFor } from '../../../../scripts/lib/chromium.mjs';

const tier = process.env.TIER ?? 'high';
const out = process.env.OUT ?? 'lab/iron';
mkdirSync(out, { recursive: true });
const HOURS = [13, 21];

const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5298);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
// the lamp post nearest the street’s middle, seen from two metres along and a little across (the
// village’s layout, through the server: its imports have no extensions)
const { S, lamps } = await server.ssrLoadModule('/src/components/hogwarts/world/hogsmeade/layout.js');
const lamp = lamps().reduce((a, b) => (Math.abs(b.along) < Math.abs(a.along) ? b : a));
const eyeAt = S(lamp.along - 2.2, lamp.side * 0.6);
const VIEWS = { post: { at: [eyeAt[0], 1.6, eyeAt[1]], look: [lamp.at[0], 1.7, lamp.at[1]] }, street: 'street' };
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
const still = async (page) => {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(1500);
    const c = await page.evaluate(() => window.__HOGWARTS__.state().calls);
    if (c === last) return c;
    last = c;
  }
  return last;
};
try {
  // (ONLY=before or ONLY=after shoots the one)
  const kinds = { before: [true], after: [false] }[process.env.ONLY] ?? [true, false];
  for (const hour of HOURS)
    for (const before of kinds) {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
      ctx.setDefaultNavigationTimeout(240000);
      await ctx.addInitScript(
        ([q, off]) => {
          const set = (k, v) => window.localStorage.setItem(k, v);
          set('tp-intro', '1');
          set('tp-3d', 'on');
          set('tp-sound', 'off');
          set('tp-tour', 'skipped');
          set('tp-worlds', JSON.stringify('load'));
          set('tp-software', JSON.stringify('on'));
          set('tp-quality', JSON.stringify(q));
          set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
          window.__tpNoShaderChecks = true;
          window.__tpNoShine = off;
        },
        [tier, before],
      );
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 200)}`));
      await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
      await page.evaluate(() => window.__RUNTIME__?.quality?.hold?.(36e5));
      const info = await page.evaluate(async (h) => {
        window.__HOGWARTS__.time(h);
        return window.__HOGWARTS__.room('hogsmeade');
      }, hour);
      console.log(JSON.stringify({ hour, before, shine: info?.shine, calls: info?.calls }));
      for (const [name, view] of Object.entries(VIEWS)) {
        await page.evaluate((v) => {
          const H = window.__HOGWARTS__;
          if (typeof v === 'string') return H.view(v);
          // (the village stands at its own origin: the street’s view says where)
          const p = H.view('street');
          const o = ['x', 'y', 'z'].map((k, i) => H.camera.position[k] - p.at[i]);
          H.eye(
            v.at.map((c, i) => c + o[i]),
            v.look.map((c, i) => c + o[i]),
          );
        }, view);
        const calls = await still(page);
        await page.addStyleTag({ content: 'header, nav, .hud, .hw-hud, [class*="hud"], .guide-fab, .tier-chip { visibility: hidden !important; }' });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/${hour}-${before ? 'before' : 'after'}-${name}.png`, timeout: 180000 });
        console.log(`  ${name}: ${calls} draws`);
      }
      await ctx.close();
    }
  // the sheets: before above after, day left, night right
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 1200 } });
  for (const name of Object.keys(VIEWS)) {
    const img = (h, b) => `<img src="${base}/@fs${process.cwd()}/${out}/${h}-${b}-${name}.png">`;
    await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:960px 960px;background:#000}img{width:960px;height:600px;display:block}</style>${['before', 'after'].map((b) => HOURS.map((h) => img(h, b)).join('')).join('')}`);
    await sheet.waitForLoadState('networkidle');
    await sheet.screenshot({ path: `${out}/sheet-${name}.png` });
  }
} finally {
  await browser.close();
  await server.close();
}
