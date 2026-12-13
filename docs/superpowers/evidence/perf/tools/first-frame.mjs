/* global window, performance, requestAnimationFrame, WebGL2RenderingContext */
// What a world makes after its first frame: the programs linked from the frame the runtime says 'on'
// (the first a visitor sees), by name, and the frames on which a frame guard held a draw back. Written
// for lane E of the 3D side's performance design (2026-12-13), whose "done" is none in the first second.
//
//   BASE=http://localhost:5173 node docs/superpowers/evidence/perf/tools/first-frame.mjs <world ...>
//     worlds: mario64 (then Start, and eight seconds of play), deathstar (then the first bolt), saber
//     (Obi-Wan: then the first swing), fly, shire
//
// BASE is a dev server (`npx vite`): the guards' dev hooks are read. CHROME is the Chromium to drive.
// Software GL, the `low` level: counts, never times.
import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const names = process.argv.slice(2);
const ROUTES = {
  mario64: '/dot-matrix/64',
  deathstar: '/deathstar/inside?side=rebel&station=ds1&mode=roam',
  saber: '/deathstar/inside?side=rebel&station=ds1&mode=roam&hero=obiwan',
  fly: '/fly/hoth',
  shire: '/middle-earth/shire',
};
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = {};
for (const name of names) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  ctx.setDefaultNavigationTimeout(240000);
  await ctx.addInitScript(() => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-start', '"universe"');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-software', '"on"');
    const links = [];
    const was = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (...a) {
      links.push(performance.now());
      return was.apply(this, a);
    };
    const names = [];
    const src = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (sh, text) {
      const n = /#define SHADER_NAME (\S+)/.exec(text)?.[1] ?? text.slice(0, 60).replace(/\s+/g, ' ');
      names.push([performance.now(), n, text.length, (text.match(/#define (USE_\w+|NUM_\w+ \d+|\w+_TONE_MAPPING|OPAQUE|DOUBLE_SIDED|FLIP_SIDED)/g) ?? []).join(' ').replace(/#define /g, '')]);
      return src.call(this, sh, text);
    };
    const m = { links, names, on: null, held: [], frames: 0 };
    window.__ff = m;
    const tick = () => {
      const rt = window.__RUNTIME__;
      if (m.on === null && rt?.status === 'on') m.on = performance.now();
      if (m.on !== null) {
        m.frames++;
        let held = 0;
        try {
          held += window.__tpGuardPending?.() ?? 0;
          const g = rt?.gfx?.renderer?._pipelines?.__guard;
          if (g) held += (g.pending?.() ?? 0) + (g.heldNow?.() ?? 0);
        } catch {
          // no guard
        }
        m.held.push([Math.round(performance.now() - m.on), held]);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const t0 = Date.now();
  await page.goto(`${BASE}/?software=on#${ROUTES[name]}`, { waitUntil: 'domcontentloaded' });
  if (name === 'mario64') await page.getByRole('button', { name: /play the fan tribute/i }).first().click({ timeout: 240000 });
  await page.waitForFunction(() => window.__ff.on !== null, null, { timeout: 600000 });
  const readyS = (Date.now() - t0) / 1000;
  const read = (label) =>
    page.evaluate((label) => {
      const m = window.__ff;
      const after = m.links.filter((t) => t > m.on).map((t) => Math.round(t - m.on));
      return { label, at: Math.round(performance.now() - m.on), before: m.links.length - after.length, after: after.length, first1s: after.filter((t) => t <= 1000).length, when: after.slice(0, 40), names: m.names.filter((n) => n[0] > m.on).map((n) => `${Math.round(n[0] - m.on)} ${n[1]} ${n[2]} ${n[3]}`), heldFrames: m.held.filter((h) => h[1] > 0).length, heldMost: Math.max(0, ...m.held.map((h) => h[1])), frames: m.frames };
    }, label);
  await page.waitForTimeout(12000);
  const rows = [await read('12 s after the first frame')];
  if (name === 'mario64') {
    await page.click('.m64-start', { timeout: 60000 });
    await page.waitForFunction(() => window.__RUNTIME__.current?.world?.game?.mode === 'play', null, { timeout: 60000 });
    await page.waitForTimeout(8000);
    rows.push(await read('8 s after Start'));
  }
  if (name === 'deathstar' || name === 'saber') {
    // the first bolt, then the first saber: links from the press, and the frames the guard held a draw back
    const shot = async (label, fn) => {
      const n0 = await page.evaluate(() => [window.__ff.links.length, window.__ff.held.length]);
      await fn();
      await page.waitForTimeout(6000);
      const r = await page.evaluate(([l0, h0]) => ({ links: window.__ff.links.length - l0, heldFrames: window.__ff.held.slice(h0).filter((h) => h[1] > 0).length, frames: window.__ff.held.length - h0 }), n0);
      rows.push({ label, ...r, info: await page.evaluate(() => ({ gun: window.__deathstar?.g?.you?.gun, blade: window.__deathstar?.g?.you?.blade, hero: window.__deathstar?.g?.you?.hero, bolts: window.__deathstar?.g?.combat?.bolts?.length })) });
    };
    await shot(name === 'saber' ? 'the first saber' : 'the first bolt', async () => {
      await page.evaluate(() => window.__RUNTIME__.current.world.press('fire', true));
      await page.waitForTimeout(600);
      await page.evaluate(() => window.__RUNTIME__.current.world.press('fire', false));
    });
  }
  out[name] = { readyS, rows, errors };
  console.log(name, JSON.stringify(out[name], null, 1));
  await ctx.close();
}
await browser.close();
