/* global window, document, requestAnimationFrame */
// Pictures of the weather on a generated planet's flight (/fly/<planet>):
// the same camera under each weather the forecast makes (rain, heavy rain,
// snow, sleet, a thunderstorm's stroke, fog, blowing dust), its climate
// pinned through the flight's dev hook (__FLIGHT__.weather.force: the
// forecast still works out what falls, how far one sees and the lightning).
// Each shot prints what was drawn (__FLIGHT__.weather.drawn), the frame's
// draw calls and triangles, and the median and worst of FRAMES frames.
// Through the dev server (npx vite --port 5188).
//
//   OUT=lab/weather node scripts/flight-weather-shot.mjs [<planet>] [--scenes clear,rain,...] [--views low,anti]
//   QUALITY=low|mid|high|ultra …  WIDTH=1280 HEIGHT=720 TOUCH=1 …  FREEZE=<ms> (the page's clock)
//   LABEL=<word> (in the file's name: before, after)
// Without a planet it takes the first generated wet world with air it finds.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : argv.splice(i, 2)[1];
};
const SCENES = {
  clear: { temp: 18, precipitation: 0, humidity: 0.4, cloud: 0.2, wind: 4 },
  rain: { temp: 14, precipitation: 0.9, humidity: 0.95, cloud: 0.9, wind: 7 },
  downpour: { temp: 22, precipitation: 1, humidity: 1, cloud: 1, wind: 11 },
  snow: { temp: -6, precipitation: 0.92, humidity: 0.95, cloud: 0.95, wind: 5 },
  sleet: { temp: 1.4, precipitation: 0.95, humidity: 0.97, cloud: 1, wind: 8 },
  storm: { temp: 24, precipitation: 1, humidity: 1, cloud: 1, wind: 12, strike: true },
  fog: { temp: 9, precipitation: 0, humidity: 1, cloud: 0.6, wind: 0.5 },
  dust: { temp: 31, precipitation: 0, humidity: 0.1, cloud: 0.1, wind: 30 },
  haboob: { temp: 34, precipitation: 0, humidity: 0.15, cloud: 0.3, wind: 9, haboob: true },
};
const scenes = String(flag('scenes', Object.keys(SCENES).join(','))).split(',');
// low: 40 m over the ground looking along it; anti: away from the sun; up: into the fall
const VIEWS = { low: [0.6, -0.02, 40], anti: [Math.PI, 0.02, 40], high: [0.6, -0.12, 400] };
const views = String(flag('views', 'low,anti')).split(',');
const out = process.env.OUT ?? 'lab/weather';
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
// the frames timed after each shot (FRAMES=60 on a real chip; a software renderer takes seconds a frame)
const FRAMES = Number(process.env.FRAMES ?? 8);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: size, ...(process.env.TOUCH ? { hasTouch: true, isMobile: false } : {}) });
await ctx.addInitScript((q) => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-quality', q);
  set('tp-sound', 'off');
  set('tp-tour', 'skipped');
  set('tp-worlds', JSON.stringify('load'));
}, quality);
await ctx.addInitScript((t0) => {
  const p0 = window.performance.now();
  Date.now = () => t0 + (window.performance.now() - p0);
}, Number(process.env.FREEZE ?? Date.UTC(2026, 11, 15, 12)));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
let id = argv[0];
if (!id) {
  await page.goto(`${base}/?quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  id = await page.evaluate(async () => {
    const { planetSpecOf } = await import('/src/components/expanse/flight/planets.js');
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) for (let i = 0; i < 8; i++) {
      const id = `e:${a},${b}:${i}:1`;
      try {
        const s = planetSpecOf(id);
        if (s?.astra?.air && s.astra.k === 1 && s.round) return id;
      } catch {
        /* not a world */
      }
    }
    return null;
  });
  console.log('planet', id);
}
await page.goto(`${base}/?quality=${quality}#/fly/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
await page.evaluate(() => window.__FLIGHT__.weather.hold(false));
for (const v of views) {
  const [turn, pitch, over] = VIEWS[v];
  await page.evaluate(([turn, pitch, over]) => {
    const f = window.__FLIGHT__;
    const d = f.scene.getObjectByName('flight-sky')?.material.uniforms.uSunDir.value.toArray() ?? [0.55, 0.45, -0.7];
    const yaw = Math.atan2(-d[0], -d[2]) + turn;
    f.ship = { y: (Number.isFinite(f.groundUnder()) ? f.groundUnder() : 0) + over, yaw, pitch, roll: 0, speed: 0 };
  }, [turn, pitch, over]);
  await page.waitForTimeout(2500);
  await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: 120000, polling: 250 }).catch(() => {});
  for (const name of scenes) {
    const sc = SCENES[name];
    await page.evaluate((c) => window.__FLIGHT__.weather.force?.(c), sc);
    // (the sky and the fog ease to the weather over a few seconds of the flight's clock, which a
    // software renderer runs far slower than the wall's)
    const from = await page.evaluate(() => window.__FLIGHT__.weather.t);
    await page.waitForFunction((t0) => window.__FLIGHT__.weather.t > t0 + 12, from, { timeout: 600000, polling: 500 });
    if (sc.haboob) await page.evaluate(() => window.__FLIGHT__.weather.haboob?.(-600, 4200, 2600));
    if (sc.strike) {
      await page.evaluate(() => window.__FLIGHT__.weather.strike?.(1400, 900));
      await page.waitForTimeout(80);
    }
    const file = `${out}/${id.replace(/[:,]/g, '_')}${label}-${name}-${v}-${quality}${process.env.TOUCH ? '-touch' : ''}.png`;
    await page.screenshot({ path: file, timeout: 180000 });
    const frame = await page.evaluate((FRAMES) => new Promise((done) => {
      const gaps = [];
      let last = 0;
      const tick = (t) => {
        if (last) gaps.push(t - last);
        last = t;
        if (gaps.length < FRAMES) return requestAnimationFrame(tick);
        const i = window.__RUNTIME__?.gfx?.renderer?.info?.render;
        gaps.sort((a, b) => a - b);
        done({ calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, median: Math.round(gaps[gaps.length >> 1]), worst: Math.round(gaps[gaps.length - 1]), drawn: window.__FLIGHT__.weather.drawn?.() ?? null });
      };
      requestAnimationFrame(tick);
    }), FRAMES);
    console.log(file, JSON.stringify(frame));
  }
}
await page.evaluate(() => window.__FLIGHT__.weather.force?.(null));
if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
await browser.close();
