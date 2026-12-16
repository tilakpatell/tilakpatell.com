/* global window, document, requestAnimationFrame */
// A planet's surface as the flight draws it, from the same cameras each run,
// for a before and an after: from altitude, low over the ground and landed,
// at each hour asked. Through the dev server (npx vite --port 5188), the ship
// put by the flight's dev hook (__FLIGHT__).
//
//   OUT=lab/survey node scripts/flight-survey-shot.mjs <planet> … [--hours noon,dusk] [--views high,low,landed]
//   QUALITY=low|mid|high|ultra …   (the device tier; high by default)
//   LABEL=<word> …                 (in the file's name: before, after)
//   FREEZE=<ms> …                  (the page's clock pinned there, so every run meets the same weather)
//   DEVELOP=1 …                    (the frame developed and shadowed though the renderer is software: ?develop)
//   PIN=1 …                        (the sun's shadows held on whatever the frames: software GL would shed them)
//   ELEVATE=plants,air …           (Astra's switches for this run, in place of the site's list; `none` for
//                                  Astra's baseline. The page's alone: the terrain worker keeps the site's, so
//                                  a switch that moves the ground is not tried this way)
//
//   <planet>@t:noon | t:day | t:dusk | t:midnight   (one spot, where the planet spawns you, its
//                                  day turned to that hour by __FLIGHT__.day: a planet that turns)
//
// An hour is the spot whose sun is that high (./flight-sky-shot.mjs's:
// noon, day, dusk, midnight; a generated planet only; an authored planet is
// shot where it spawns, whatever hours are asked). Each shot waits for the
// ground to settle and prints the frame's draw calls and triangles from
// renderer.info, the light's own account (__FLIGHT__.light()) and the median
// of twenty frames (software GL here: a count of work, never a frame time).

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : argv.splice(i, 2)[1];
};
const views = String(flag('views', 'high,low,landed')).split(',');
const hours = String(flag('hours', 'noon,dusk')).split(',');
const out = process.env.OUT ?? 'lab/survey';
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const dev = `${process.env.DEVELOP ? '&develop' : ''}${process.env.HOSTED_SHADE ? '&hostedShade' : ''}`;
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
mkdirSync(out, { recursive: true });
// the longest a shot waits for the ground to settle
const SETTLE_MS = 120000;

// each view: the ship's height over the ground (m), its nose from the sun's bearing (radians) and its pitch
// (close: 5 m over the ground looking down at it, toward the sun's side, where snow glints, and across the light)
const VIEWS = { high: [2600, 1.05, -0.28], low: [38, 1.05, -0.03], landed: [0, 1.05, 0], sun: [38, 0, 0.02], anti: [38, Math.PI, 0.02], close: [5, 0.45, -0.3], across: [5, 1.5, -0.28] };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
// (a planet with no hour of its own is shot at each hour asked)
const asks = argv.flatMap((a) => (a.includes('@') || !a.startsWith('e:') ? [a] : hours.map((h) => `${a}@${h}`)));
for (const arg of asks) {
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
  if (process.env.ELEVATE != null) {
    await ctx.addInitScript((list) => {
      globalThis.__ASTRA_ELEVATE__ = list;
    }, process.env.ELEVATE === 'none' ? [] : process.env.ELEVATE.split(','));
  }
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
    await page.goto(`${base}/?quality=${quality}${dev}#/fly/${id}${at ? `?at=${at}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
  };
  try {
    const HOURS = { noon: 1, day: 0.55, dusk: 0.07, midnight: -1 };
    // (`t:<hour>`: the planet's own spawn, its day turned to that hour once it is up)
    const turned = spot?.startsWith('t:') ? spot.slice(2) : null;
    let at = spot && !turned && !(spot in HOURS) ? `${spot},0` : null;
    if (spot in HOURS) {
      await page.goto(`${base}/?quality=${quality}${dev}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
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
    if (process.env.PIN) await page.evaluate(() => window.__FLIGHT__.pinLight?.(true));
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    if (turned) {
      // (the day walked once for the sun's height at each of 96 moments; the hour asked is the nearest,
      // dusk on the setting side; then held there)
      const t = await page.evaluate(([want]) => {
        const f = window.__FLIGHT__;
        if (!Number.isFinite(f.day?.period)) return null;
        f.day.hold(true);
        const hs = Array.from({ length: 96 }, (_, i) => {
          f.day.at((i * f.day.period) / 96);
          return [(i * f.day.period) / 96, f.day.sun().h];
        });
        const top = hs.reduce((a, b) => (b[1] > a[1] ? b : a));
        const low = hs.reduce((a, b) => (b[1] < a[1] ? b : a));
        const after = hs.filter((h) => h[0] > top[0]).concat(hs.filter((h) => h[0] <= top[0]));
        const pick = want >= 1 ? top : want <= -1 ? low : (after.find((h) => h[1] <= want) ?? top);
        f.day.at(pick[0]);
        return pick;
      }, [HOURS[turned] ?? 1]);
      console.log(t ? `day ${arg}: t ${Math.round(t[0])} s, the sun's height ${t[1].toFixed(3)}` : `note ${arg}: this planet's day does not turn; shot at its own hour`);
      await page.waitForTimeout(4000);
    }
    // (the arrival's card gone: a shot through it is of the card)
    await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(3000);
    for (const v of views) {
      const [up, turn, pitch] = VIEWS[v];
      const pose = async () => page.evaluate(([up, turn, pitch]) => {
        const f = window.__FLIGHT__;
        // (the sun's bearing as the flight's yaw: forwardOf's nose is −z at yaw 0)
        const d = f.scene.getObjectByName('flight-sky')?.material.uniforms.uSunDir.value.toArray() ?? [0.55, 0.45, -0.7];
        const g = Number.isFinite(f.groundUnder()) ? f.groundUnder() : 0;
        f.ship = { y: g + (up || 12), yaw: Math.atan2(-d[0], -d[2]) + turn, pitch, roll: 0, speed: up > 12 ? 60 : 0, vy: 0 };
      }, [up, turn, pitch]);
      await pose();
      await page.waitForTimeout(2500);
      await pose();
      if (!up) {
        // (landed: the flight's own way down, then the pilot out on foot where the phase allows it)
        await page.evaluate(() => window.__FLIGHT__.landing.land());
        await page.waitForFunction(() => window.__FLIGHT__.landing.phase !== 'fly', null, { timeout: 60000 }).catch(() => {});
        await page.waitForTimeout(8000);
      }
      await page.waitForTimeout(600);
      // (the ground settled first: none flying or waiting to be made, so no square is shot before its leaf is in;
      // a leaf given up on never holds a shot past the time-out, which says so)
      const settled = await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).then(() => true, () => false);
      if (!settled) console.log(`note ${arg} ${v}: the ground still streaming after ${SETTLE_MS / 1000} s; shot as it stands`);
      const file = `${out}/${id.replace(/[:,]/g, "_")}${spot ? `-${spot.replace(':', '_')}` : ""}${label}-${v}-${quality}${size.width < 600 ? '-narrow' : ''}${process.env.TOUCH ? '-touch' : ''}.png`;
      await page.screenshot({ path: file, timeout: 180000 });
      const frame = await page.evaluate(() => new Promise((done) => {
        const gaps = [];
        let last = 0;
        // (a frame drawn through a chain is several renders, each of which resets the count: the
        // count is kept whole from one tick to the next, every pass of the frame in it)
        const info = window.__RUNTIME__?.gfx?.renderer?.info;
        const auto = info?.autoReset;
        if (info) info.autoReset = false;
        let whole = null;
        const tick = (t) => {
          if (last) gaps.push(t - last);
          last = t;
          if (info && gaps.length === 19) info.reset();
          if (info && gaps.length === 20) whole = { calls: info.render.calls, tris: info.render.triangles };
          if (gaps.length < 20) return requestAnimationFrame(tick);
          if (info) info.autoReset = auto;
          gaps.sort((a, b) => a - b);
          done({ calls: whole?.calls, tris: whole?.tris, median: Math.round(gaps[10]), light: window.__FLIGHT__.light?.(), phase: window.__FLIGHT__.landing.phase });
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
