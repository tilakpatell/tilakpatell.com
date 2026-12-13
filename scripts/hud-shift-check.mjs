/* global window, document, requestAnimationFrame, MutationObserver, getComputedStyle */
// A browser check of the HUD's shift to a new skin (universe/HudShift.jsx,
// decisions/2026-12-07-the-shift-is-a-dissolve.md): a dissolve, the new skin
// put on only while the HUD is faint. With the dev server up (npx vite --port 5188 --strictPort --host 127.0.0.1),
//   OUT=/tmp/shots node scripts/hud-shift-check.mjs [world…]     (default: potter music)
// it flies the X-wing to each world in turn (__universeDebug.teleport), and
// every frame of the shift reads the phase (data-hud-glitch), the skin on
// <html> and the flight cluster's fade (its filter's opacity). It says each
// shift's frames, and fails if the skin changed while the cluster was more
// than faint, if a region's entry ran more than one shift, if a shift didn't
// end in the world's skin, or on a page error. Headless Chromium draws in
// software, so a frame can take half a second: the order is what's checked,
// not the speed.
import { chromium } from 'playwright-core';

const worlds = process.argv.slice(2).length ? process.argv.slice(2) : ['potter', 'music'];
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const FAINT = 0.15; // (the most of the cluster that may show as the skin changes; SHIFT.faint is 0.06)

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', JSON.stringify('universe'));
  window.localStorage.setItem('tp-tour', JSON.stringify('done'));
  window.localStorage.setItem('tp-tour-offer', JSON.stringify('done'));
  window.localStorage.setItem('tp-quality', JSON.stringify('low'));
  window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
  window.localStorage.setItem('tp-software', JSON.stringify('on'));
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
});
const page = await ctx.newPage();
const errors = [];
const failed = [];
page.on('pageerror', (e) => errors.push(String(e)));
const say = (label, what) => console.log(JSON.stringify({ label, ...what }));

await page.goto(`${base}/#/universe`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__universeDebug?.state?.ship && document.querySelector('.universe-cluster'), null, { timeout: 240000 });
await page.waitForTimeout(4000); // (past the first look, put on with no shift)

for (const world of worlds) {
  // (every frame from the shift's start: the phase, the skin, the cluster's opacity)
  await page.evaluate(() => {
    const root = document.documentElement;
    const log = (window.__shiftLog = []);
    let from = null;
    const read = () => {
      const c = document.querySelector('.universe-cluster');
      const f = c ? getComputedStyle(c).filter : 'none';
      const m = /opacity\(([\d.]+)\)/.exec(f);
      log.push({ ms: Math.round(performance.now() - from), phase: root.dataset.hudGlitch ?? 'idle', skin: root.dataset.hudSkin ?? 'house', shown: m ? Number(m[1]) : 1 });
    };
    new MutationObserver(() => {
      if (from === null && root.dataset.hudGlitch) from = performance.now();
      if (from !== null) read(); // (the swap itself, as it lands)
    }).observe(root, { attributes: true, attributeFilter: ['data-hud-glitch', 'data-hud-skin'] });
    const tick = () => {
      if (from !== null) read();
      if (from === null || performance.now() - from < 6000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const at = await page.evaluate(async (id) => {
    const L = await import('/src/components/universe/layout.js');
    const [x, y, z] = L.POSITIONS[id];
    window.__universeDebug.teleport(x, y, z + L.REACH[id] + 900);
    const H = await import('/src/components/universe/hudSkin.js');
    return H.WORLD_SKIN[id];
  }, world);
  await page.waitForFunction(() => window.__shiftLog.length && window.__shiftLog.at(-1).phase === 'idle' && window.__shiftLog.at(-1).ms > 1300, null, { timeout: 60000 }).catch(() => {});
  const log = await page.evaluate(() => window.__shiftLog);
  const frames = log.map((f) => `${f.ms}ms ${f.phase} ${f.skin} ${f.shown.toFixed(2)}`);
  let swapShown = null;
  for (let i = 1; i < log.length; i++) if (log[i].skin !== log[i - 1].skin) swapShown = Math.max(log[i].shown, log[i - 1].shown);
  const shifts = log.filter((f, i) => f.phase === 'out' && (i === 0 || log[i - 1].phase !== 'out')).length;
  const end = log.at(-1);
  say(world, { skin: at, frames: frames.length, swapShown, shifts, end, log: frames.slice(0, 40) });
  if (!log.length) failed.push(`${world}: no shift`);
  else {
    if (swapShown === null || swapShown > FAINT) failed.push(`${world}: the skin changed with the cluster at ${swapShown}`);
    if (shifts !== 1) failed.push(`${world}: ${shifts} shifts`);
    if (end.phase !== 'idle' || end.skin !== at) failed.push(`${world}: ended ${end.phase} in ${end.skin}, not ${at}`);
  }
  await page.screenshot({ path: `${out}/hud-shift-${world}.png` }).catch(() => {});
}

say('errors', { errors });
await browser.close();
if (errors.length || failed.length) {
  console.error(['hud-shift-check: failed', ...failed, ...errors].join('\n  '));
  process.exit(1);
}
console.log('hud-shift-check: ok');
