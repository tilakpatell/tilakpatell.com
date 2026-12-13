/* global window, document, requestAnimationFrame */
// Pictures of a planet's sky from its flight (/fly/<planet>), for judging the
// dome by eye: toward the sun along the horizon, away from it, and up. Through
// the dev server (npx vite --port 5188), the ship put where each view wants it
// by the flight's dev hook (__FLIGHT__).
//
//   OUT=lab/sky node scripts/flight-sky-shot.mjs <planet>[@lat,lon] … [--views sun,anti,up,side]
//   QUALITY=low|mid|high …   (the device tier; high by default)
//   WIDTH=1024 HEIGHT=768 TOUCH=1 …   (a tablet's screen, by touch)
//   LABEL=<word> …            (in the file's name, after the planet: day, night)
//   FREEZE=<ms> …             (the page's clock pinned there: the flight's events go by the wall clock, so every run meets the same weather)
//   WIDTH=390 HEIGHT=844 …    (a narrow desktop window)
//
// <planet>@lat,lon comes down at that spot (degrees), as a dive from orbit
// does; `@noon`, `@day`, `@dusk` and `@midnight` stand in for the spot under the
// planet's sun, one where it is a third of the way down, one where it is a few
// degrees up, and the one opposite it
// (asked of the page's own ./skyLook.js; a generated planet only).
// Each shot waits first for the ground to settle (none of its leaves flying or
// waiting to be made, at most two minutes, said if not), so no square is shot
// before its leaf is in.
// Each shot prints the frame's draw calls and triangles, and the median and
// the worst of sixty frames after it.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : argv.splice(i, 2)[1];
};
const views = String(flag('views', 'sun,anti,up')).split(',');
const out = process.env.OUT ?? 'lab/sky';
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
mkdirSync(out, { recursive: true });
// the longest a shot waits for the ground to settle
const SETTLE_MS = 120000;

// each view: the ship's nose from the sun's bearing (radians) and its pitch
// (`north` and `over` are the same whatever the sun: for the numbers, before against after)
const VIEWS = { sun: [0, 0.06], anti: [Math.PI, 0.06], side: [Math.PI / 2, 0.1], up: [0.5, 0.75], north: [0, 0.06, true], over: [0, 0.75, true] };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const arg of argv) {
  const [id, spot] = arg.split('@');
  // (TOUCH=1: a tablet, by touch; with WIDTH and HEIGHT its screen)
  const ctx = await browser.newContext({ viewport: size, ...(process.env.TOUCH ? { hasTouch: true, isMobile: false } : {}) });
  await ctx.addInitScript((q) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-quality', q);
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-worlds', JSON.stringify('load'));
  }, quality);
  if (process.env.FREEZE) {
    await ctx.addInitScript((t0) => {
      const p0 = window.performance.now();
      Date.now = () => t0 + (window.performance.now() - p0);
    }, Number(process.env.FREEZE));
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  const open = async (at) => {
    await page.goto(`${base}/?quality=${quality}#/fly/${id}${at ? `?at=${at}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
  };
  try {
    const HOURS = { noon: 1, day: 0.55, dusk: 0.07, midnight: -1 };
    let at = spot && !(spot in HOURS) ? `${spot},0` : null;
    if (spot in HOURS) {
      await page.goto(`${base}/?quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      // (the spot whose sun is that high: noon turned a part of the way to the far side)
      const ll = await page.evaluate(async ([id, h]) => {
        const { noonOf } = await import('/src/components/expanse/flight/skyLook.js');
        const { planetSpecOf } = await import('/src/components/expanse/flight/planets.js');
        const { latLonOfDir } = await import('/src/lib/land/flight/sphere.js');
        const noon = noonOf(planetSpecOf(id));
        const side = Math.abs(noon[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const k = side[0] * noon[0] + side[1] * noon[1] + side[2] * noon[2];
        const across = side.map((v, i) => v - k * noon[i]);
        const n = Math.hypot(...across);
        const c = Math.sqrt(1 - h * h);
        return latLonOfDir(noon.map((v, i) => v * h + (across[i] / n) * c));
      }, [id, HOURS[spot]]);
      at = `${ll[0].toFixed(4)},${ll[1].toFixed(4)},0`;
    }
    await open(at);
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    // (the arrival's card gone: a shot through it is of the card)
    await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(3000);
    for (const v of views) {
      const [turn, pitch, fixed = false] = VIEWS[v];
      await page.evaluate(([turn, pitch, fixed]) => {
        const f = window.__FLIGHT__;
        // (the sun's bearing as the flight's yaw: forwardOf's nose is −z at yaw 0)
        const d = f.scene.getObjectByName('flight-sky')?.material.uniforms.uSunDir.value.toArray() ?? [0.55, 0.45, -0.7];
        const yaw = fixed ? turn : Math.atan2(-d[0], -d[2]) + turn;
        const y = Math.max(f.ship.y, (Number.isFinite(f.groundUnder()) ? f.groundUnder() : 0) + 260);
        f.ship = { y, yaw, pitch, roll: 0, speed: 60 };
      }, [turn, pitch, fixed]);
      await page.waitForTimeout(2500);
      // (held where the view wants it: the chase has caught up by now)
      await page.evaluate(([pitch]) => (window.__FLIGHT__.ship = { pitch, roll: 0 }), [pitch]);
      await page.waitForTimeout(600);
      // (the ground settled first: none flying or waiting to be made, so no square is shot before its leaf is in;
      // a leaf given up on never holds a shot past the time-out, which says so)
      const settled = await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).then(() => true, () => false);
      if (!settled) console.log(`note ${arg} ${v}: the ground still streaming after ${SETTLE_MS / 1000} s; shot as it stands`);
      const file = `${out}/${id.replace(/[:,]/g, '_')}${label}-${v}-${quality}${size.width < 600 ? '-narrow' : ''}${process.env.TOUCH ? '-touch' : ''}.png`;
      await page.screenshot({ path: file, timeout: 180000 });
      const frame = await page.evaluate(() => new Promise((done) => {
        const gaps = [];
        let last = 0;
        const tick = (t) => {
          if (last) gaps.push(t - last);
          last = t;
          if (gaps.length < 60) return requestAnimationFrame(tick);
          const i = window.__RUNTIME__?.gfx?.renderer?.info?.render;
          gaps.sort((a, b) => a - b);
          done({ calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, median: Math.round(gaps[30]), worst: Math.round(gaps[59]) });
        };
        requestAnimationFrame(tick);
      }));
      console.log(file, JSON.stringify(frame));
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${arg}: ${String(e.message ?? e).split('\n')[0]}`);
  }
  if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
process.exit(failed);
