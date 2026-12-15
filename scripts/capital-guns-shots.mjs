/* global window */
// The flown Star Destroyer's batteries (src/components/universe/capitalGuns.js) against a Rebellion
// pack on the universe map: from the lit side and the unlit, at a quality, the frame with the most
// bolts in flight shot, and what the batteries did (fired, hits, bolts flying, draw calls) written
// beside it. Needs a dev server (BASE, default http://localhost:5180) and a Chromium (CHROME).
//   node scripts/capital-guns-shots.mjs <out dir> [high|low]
// Not yet run: the gunnery wiring stopped before its first browser check
// (docs/superpowers/left/universe/capital-ship-gunnery-wired-to-a-scene.md).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const out = process.argv[2];
const quality = process.argv[3] ?? 'high';
mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5180';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-sound', 'off');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('destroyer'));
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 240000 });
await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 300000 });
await page.waitForTimeout(3000);
await page.addStyleTag({ content: '.universe-panel { display: none !important; }' });
const dbg = (fn, arg) => page.evaluate(fn, arg);
const report = { quality, kind: await dbg(() => window.__universeDebug.state.kind) };
for (const [side, heading] of [['lit', 0], ['unlit', Math.PI]]) {
  await dbg((h) => {
    const d = window.__universeDebug;
    d.hunters.clear();
    d.state.auto = null;
    d.state.shield = 100;
    d.state.ship = { ...d.state.ship, x: 0, y: 40, z: 320, heading: h, pitch: 0, bank: 0, speed: 2, vy: 0 };
    d.hunters.pack('rebellion', d.state.ship, { size: 5, ace: false });
  }, heading);
  const t0 = await dbg(() => window.__universeDebug.state.clock);
  let best = null;
  for (let i = 0; i < 400; i++) {
    await page.waitForTimeout(300);
    const r = await dbg(() => {
      const d = window.__universeDebug;
      d.state.shield = Math.max(d.state.shield, 80);
      const g = d.guns();
      return { clock: d.state.clock, fired: g.fired, hits: g.hits, flying: g.flying, hunters: d.hunters.targets.length, calls: d.renderer.info.render.calls };
    });
    if (!best || r.flying > best.flying) {
      best = r;
      await page.screenshot({ path: `${out}/guns-${quality}-${side}.png`, timeout: 90000 });
    }
    if (r.clock - t0 > 20) {
      report[side] = { ...r, simSeconds: Math.round(r.clock - t0), mostFlying: best.flying };
      break;
    }
  }
}
report.errors = errors;
writeFileSync(`${out}/report-${quality}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
await browser.close();
