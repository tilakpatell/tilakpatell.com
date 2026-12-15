/* global window, document, requestAnimationFrame */
// How long the page stops while Astra's programs are built, with its
// 'variants' switch off (one ground program for every world: today's) and on
// (one built for a world's kind and a level's quality: src/astra/render.js's
// variant). Each case opens a flight on Astra's world (/#/fly/<id>?astra=1)
// in a fresh page through the dev server (npx vite --port 5188), counts every
// gap between two frames from the page's opening until Astra has drawn and
// the runtime is on, and says the longest and every gap over 50 ms (the goal
// is none from the build).
//
//   node scripts/astra-compile-times.mjs <id> [--cases off@ultra,on@ultra,off@low,on@low] [--shots <folder>]
//
// With --shots, the canvas is saved once the planet has drawn (<folder>/<id>-<case>.png), to hold the two
// programs to one picture (scripts/astra-compile-same.mjs compares a pair).
//
// The times are this machine's. In a container they are software GL's:
// SwiftShader has no KHR_parallel_shader_compile and builds a shader's code
// in the page's own thread at its first draw, so the build shows as one long
// frame. They say how the cases compare, nothing of a real graphics chip's.

import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const at = argv.indexOf('--cases');
const cases = (at < 0 ? 'off@ultra,on@ultra,off@low,on@low' : argv.splice(at, 2)[1]).split(',');
const sh = argv.indexOf('--shots');
const shots = sh < 0 ? null : argv.splice(sh, 2)[1];
const id = argv[0] ?? 'e:2,1:3:0';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const c of cases) {
  const [variants, level] = c.split('@');
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.addInitScript((q) => {
    for (const [k, v] of [['tp-intro', '1'], ['tp-quality', q], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-worlds', JSON.stringify('load')]]) window.localStorage.setItem(k, v);
    window.__gaps = [];
    let last = performance.now();
    const tick = (t) => {
      window.__gaps.push([Math.round(t), Math.round(t - last)]);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, level);
  const page = await ctx.newPage();
  const extra = variants === 'on' ? '&elevate=variants' : '';
  await page.goto(`${base}/?quality=${level}${extra}#/fly/${id}?astra=1`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const ok = await page
    .waitForFunction(() => window.__FLIGHT__?.hosted?.drawn() && window.__RUNTIME__?.status === 'on', null, { timeout: 1500000, polling: 3000 })
    .then(() => true, () => false);
  const out = await page.evaluate(() => {
    const gaps = window.__gaps;
    const over = gaps.filter(([, g]) => g > 50);
    return { longest: Math.max(...gaps.map(([, g]) => g)), over50: over.length, worst: over.sort((a, b) => b[1] - a[1]).slice(0, 3), parallel: Boolean(document.createElement('canvas').getContext('webgl2')?.getExtension('KHR_parallel_shader_compile')) };
  });
  console.log(c, ok ? '' : '(not up in 25 min)', JSON.stringify(out));
  // (a software frame is seconds long, so the shot is given minutes; a shot that fails loses no timing)
  if (shots && ok) await page.screenshot({ path: `${shots}/${id.replace(/[^\w]+/g, '_')}-${c.replace('@', '-')}.png`, timeout: 300000 }).catch((e) => console.log(c, 'no shot:', e.message.split('\n')[0]));
  await ctx.close();
}
await browser.close();
