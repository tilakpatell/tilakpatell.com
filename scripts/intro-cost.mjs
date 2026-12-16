/* global window, document, requestAnimationFrame */
// What the intro's launch costs the page: its long tasks and its dropped
// frames from Space (the launch) to five seconds after the cockpit is gone,
// with the Universe being made under the cockpit as on a first visit. The
// owner, 2026-12-16: "while they jump and are in hyperspace (which should be
// smooth no lag it loads the world so when you get out its silky smooth)".
//
// It opens the Universe as a return (the check browser goes straight in), at
// once asks for the cockpit (⌘K's "Back to the cockpit", a 'tp:cockpit'
// event), so the map is made behind it, launches with Space once the cockpit
// is ready, and counts, by phase (`tunnel`: Space till the cockpit is gone;
// `after`: the five seconds after):
//   long: tasks over 50 ms (PerformanceObserver 'longtask'), their count, total and longest
//   dropped: frames past a beat and a half of the run's own median frame, and the longest frame
// With the dev server up (npx vite --port 5199 --strictPort --host 127.0.0.1):
//   node scripts/intro-cost.mjs [vehicle] [quality]     (falcon, low by default)
//   BASE, CHROME, CPU (the processor's throttle, 4 by default: a mid-range machine's, on this one), OUT (every frame, JSON),
//   WAIT=built (launched once the map's construction is done, its prepare still to come: a first visit's usual case),
//   PROFILE (a file: the processor's profile from Space till the cockpit is gone, a .cpuprofile for Chrome's tools)
// In software GL a frame's time is mostly drawing; the counts compare one
// build against another on the same machine, not against a budget.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const vehicle = process.argv[2] ?? 'falcon';
const quality = process.argv[3] ?? 'low';
const BASE = (process.env.BASE ?? 'http://127.0.0.1:5199').replace(/\/$/, '');
const CPU = Number(process.env.CPU ?? 4);

// the numbers from a run's frames and long tasks, by phase (pure, for the test)
export function summarise(frames, longs, marks) {
  const gaps = frames.map((f) => f.ms).filter((v) => v > 0).sort((a, b) => a - b);
  const beat = gaps.length ? gaps[gaps.length >> 1] : 16.7;
  const phase = (t) => (t < marks.launch ? null : t < marks.gone ? 'tunnel' : t < marks.gone + 5000 ? 'after' : null);
  const out = {};
  for (const name of ['tunnel', 'after']) {
    const fs = frames.filter((f) => phase(f.t) === name);
    const ls = longs.filter((l) => phase(l.t) === name);
    out[name] = {
      frames: fs.length,
      dropped: fs.filter((f) => f.ms > beat * 1.5).length,
      worstMs: Math.round(Math.max(0, ...fs.map((f) => f.ms))),
      long: ls.length,
      longMs: Math.round(ls.reduce((a, l) => a + l.ms, 0)),
      longest: Math.round(Math.max(0, ...ls.map((l) => l.ms))),
    };
  }
  return { beat: Math.round(beat * 10) / 10, ...out };
}

if (process.argv[1]?.endsWith('intro-cost.mjs')) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(
      ([q, v]) => {
        window.localStorage.setItem('tp-intro', '1');
        window.localStorage.setItem('tp-start', '"universe"');
        window.localStorage.setItem('tp-tour', '"skipped"');
        window.localStorage.setItem('tp-sound', 'off');
        window.localStorage.setItem('tp-universe-ship', JSON.stringify(v));
        window.localStorage.setItem('tp-software', JSON.stringify('on'));
        window.localStorage.setItem('tp-quality', JSON.stringify(q));
        window.sessionStorage.setItem('tp-gl-anyway', 'true');
        const frames = [];
        const longs = [];
        window.__introCost = { frames, longs, marks: {} };
        let last = 0;
        const tick = (now) => {
          if (last) frames.push({ t: now, ms: now - last });
          last = now;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) longs.push({ t: e.startTime, ms: e.duration });
          }).observe({ type: 'longtask', buffered: true });
        } catch {
          /* no long tasks here */
        }
      },
      [quality, vehicle],
    );
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    await page.goto(`${BASE}/?quality=${quality}&calibrate=off#/universe`, { waitUntil: 'load', timeout: 600000 });
    // (the cockpit asked for as soon as the page can hear it, again each second till it's up: the map is made behind it)
    for (let i = 0; i < 240; i++) {
      const up = await page.evaluate((v) => {
        if (document.querySelector('.cockpit')) return true;
        window.dispatchEvent(new CustomEvent('tp:cockpit', { detail: { vehicle: v } }));
        return false;
      }, vehicle);
      if (up) break;
      await page.waitForTimeout(1000);
    }
    await page.waitForSelector('.cockpit[data-ready]', { timeout: 600000 });
    // (WAIT=built: launched once the map's own construction is done, its prepare still to come, as a first visit
    // through the welcome, the tour and the crawl most often finds it; else at once, the skipper's and the replay's)
    if (process.env.WAIT === 'built') await page.waitForFunction(() => Boolean(window.__universeDebug), null, { timeout: 600000, polling: 500 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window.__introCost.marks.launch = window.performance.now()));
    if (process.env.PROFILE) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
      await cdp.send('Profiler.start');
    }
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.querySelector('.cockpit'), null, { timeout: 600000, polling: 100 });
    await page.evaluate(() => (window.__introCost.marks.gone = window.performance.now()));
    if (process.env.PROFILE) writeFileSync(process.env.PROFILE, JSON.stringify((await cdp.send('Profiler.stop')).profile));
    await page.waitForTimeout(5500);
    const run = await page.evaluate(() => window.__introCost);
    if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(run));
    const made = await page.evaluate(() => Boolean(window.__universeDebug?.state?.ship));
    console.log(JSON.stringify({ vehicle, quality, cpu: CPU, tunnelMs: Math.round(run.marks.gone - run.marks.launch), mapUp: made, ...summarise(run.frames, run.longs, run.marks) }));
  } finally {
    await browser.close();
  }
}
