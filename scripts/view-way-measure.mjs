/* global window, document, location, getComputedStyle, requestAnimationFrame */
// How long the switch between the two views takes, pressed in a browser: from the press to the first frame the
// next view is seen drawn (the map drawing with no loading page over it, or the classic page laid out, and the
// veil less than half there), both ways, twice over: a first switch and a second. It also says whether the
// map’s loading page was ever seen through the veil, and how long the veil was up.
//   BASE=http://127.0.0.1:4173 node scripts/view-way-measure.mjs [--runs 3] [--quality low] [--idle 6000] [--json out.json]
// `--idle`: ms the classic page is left alone before the first press (the map’s code is fetched at idle).
// In the cloud the map is drawn in software (SwiftShader): the numbers say so, and a real chip’s are owed.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const base = process.env.BASE ?? 'http://127.0.0.1:4173';
const runs = Number(arg('runs', 3));
const quality = arg('quality', 'low');
const idle = Number(arg('idle', 6000));
const out = arg('json', null);
const angle = angleFor();
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle }) });

const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null;
};

// one press, watched frame by frame until the next view is seen
async function press(page, to) {
  await page.evaluate((view) => {
    const m = (window.__m = { view, at: null, answered: null, seen: null, gone: null, loadingSeen: false, frames: 0, longest: 0, last: null });
    window.addEventListener('click', (e) => { m.at ??= e.timeStamp; }, { capture: true, once: true });
    const tick = (t) => {
      if (m.at != null) {
        if (m.last != null) m.longest = Math.max(m.longest, t - m.last);
        m.last = t;
        m.frames += 1;
        const v = document.querySelector('.view-veil');
        const o = v ? +getComputedStyle(v).opacity : 0;
        if (m.answered == null && v && o > 0) m.answered = t - m.at;
        const loading = Boolean(document.querySelector('.universe-loading:not(.is-done)'));
        if (loading && o < 0.9 && t - m.at > 50) m.loadingSeen = true;
        const there = view === 'universe' ? Boolean(document.querySelector('.universe-page [data-gl="on"]')) && !loading : !location.hash.startsWith('#/universe') && Boolean(document.querySelector('main h1, main h2'));
        if (m.seen == null && there && o < 0.5) m.seen = t - m.at;
        if (m.gone == null && m.seen != null && !v && !document.documentElement.dataset.way) m.gone = t - m.at;
      }
      if (m.gone == null && (m.at == null || t - m.at < 120000)) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, to);
  const sel = to === 'universe' ? '.site-nav .view-switch button' : '.view-switch[data-size="hud"] button';
  await page.locator(sel, { hasText: to === 'universe' ? 'Universe' : 'Classic' }).first().click();
  await page.waitForFunction(() => window.__m.gone != null, null, { timeout: 150000, polling: 100 });
  const m = await page.evaluate(() => window.__m);
  await page.waitForTimeout(2500); // (the page settles before the next press)
  return { answered: Math.round(m.answered ?? -1), seen: Math.round(m.seen), gone: Math.round(m.gone), loadingSeen: m.loadingSeen, longest: Math.round(m.longest) };
}

const all = [];
for (let i = 0; i < runs; i += 1) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((q) => {
    if (sessionStorage.getItem('view-way-measure')) return;
    sessionStorage.setItem('view-way-measure', '1');
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"home"');
    localStorage.setItem('tp-tour', JSON.stringify({ offered: true, dismissed: true }));
    localStorage.setItem('tp-quality', JSON.stringify(q));
    localStorage.setItem('tp-ask-download', 'off'); // (a device that is not asked first: the map's code is fetched at idle)
  }, quality);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/#/experience`, { waitUntil: 'load', timeout: 120000 });
  await page.locator('.site-nav .view-switch button', { hasText: 'Universe' }).waitFor();
  await page.waitForTimeout(idle);
  const run = {};
  run.toMap1 = await press(page, 'universe');
  run.toClassic1 = await press(page, 'classic');
  run.toMap2 = await press(page, 'universe');
  run.toClassic2 = await press(page, 'classic');
  run.errors = errors;
  all.push(run);
  console.log(`run ${i + 1}: ${JSON.stringify(run)}`);
  await ctx.close();
}
await browser.close();

const legs = ['toMap1', 'toClassic1', 'toMap2', 'toClassic2'];
const summary = Object.fromEntries(legs.map((k) => [k, { answered: median(all.map((r) => r[k].answered)), seen: median(all.map((r) => r[k].seen)), gone: median(all.map((r) => r[k].gone)), loadingSeen: all.some((r) => r[k].loadingSeen), longestFrame: median(all.map((r) => r[k].longest)) }]));
const report = { base, angle, software: angle === 'swiftshader', quality, idle, runs, summary, all };
console.log(JSON.stringify(summary, null, 2));
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
