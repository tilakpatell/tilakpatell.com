/* global window, requestAnimationFrame */
// Pictures of a planet's sky from its flight (/fly/<planet>), for judging the
// dome by eye: toward the sun along the horizon, away from it, and up. Through
// the dev server (npx vite --port 5188), the ship put where each view wants it
// by the flight's dev hook (__FLIGHT__).
//
//   OUT=lab/sky node scripts/flight-sky-shot.mjs <planet>[@lat,lon] … [--views sun,anti,up,side]
//   QUALITY=low|mid|high …   (the device tier; high by default)
//   LABEL=<word> …            (in the file's name, after the planet: day, night)
//   WIDTH=390 HEIGHT=844 …    (a phone's width)
//
// <planet>@lat,lon comes down at that spot (degrees), as a dive from orbit
// does; `@noon` and `@midnight` stand in for the spot under the planet's sun
// and the one opposite it (the flight says where its sun is: __FLIGHT__.air).
// Each shot prints the frame's draw calls and triangles, and the worst of
// sixty frames after it.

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

// each view: the ship's nose from the sun's bearing (radians) and its pitch
const VIEWS = { sun: [0, 0.06], anti: [Math.PI, 0.06], side: [Math.PI / 2, 0.1], up: [0.5, 0.75] };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const arg of argv) {
  const [id, spot] = arg.split('@');
  const ctx = await browser.newContext({ viewport: size });
  await ctx.addInitScript((q) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-quality', q);
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-worlds', JSON.stringify('load'));
  }, quality);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  const open = async (at) => {
    await page.goto(`${base}/?universe=on&quality=${quality}#/fly/${id}${at ? `?at=${at}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    if (at) await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
  };
  try {
    let at = spot && !['noon', 'midnight'].includes(spot) ? `${spot},0` : null;
    await open(at);
    if (spot === 'noon' || spot === 'midnight') {
      // (the flight says where on the planet its sun stands overhead)
      const under = await page.evaluate(() => window.__FLIGHT__.air?.noon ?? null);
      if (under) {
        at = spot === 'noon' ? `${under[0].toFixed(3)},${under[1].toFixed(3)},0` : `${(-under[0]).toFixed(3)},${(((under[1] + 360) % 360) - 180).toFixed(3)},0`;
        await open(at);
      }
    }
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(3000);
    for (const v of views) {
      const [turn, pitch] = VIEWS[v];
      await page.evaluate(([turn, pitch]) => {
        const f = window.__FLIGHT__;
        // (the sun's bearing as the flight's yaw: forwardOf's nose is −z at yaw 0)
        const d = f.air?.sunDir ?? f.sunDir ?? [0.55, 0.45, -0.7];
        const yaw = Math.atan2(-d[0], -d[2]) + turn;
        const y = Math.max(f.ship.y, (Number.isFinite(f.groundUnder()) ? f.groundUnder() : 0) + 260);
        f.ship = { y, yaw, pitch, roll: 0, speed: 60 };
      }, [turn, pitch]);
      await page.waitForTimeout(2500);
      // (held where the view wants it: the chase has caught up by now)
      await page.evaluate(([pitch]) => (window.__FLIGHT__.ship = { pitch, roll: 0 }), [pitch]);
      await page.waitForTimeout(600);
      const file = `${out}/${id.replace(/[:,]/g, '_')}${label}-${v}-${quality}${size.width < 600 ? '-phone' : ''}.png`;
      await page.screenshot({ path: file, timeout: 180000 });
      const frame = await page.evaluate(() => new Promise((done) => {
        let worst = 0;
        let last = 0;
        let n = 0;
        const tick = (t) => {
          if (last) worst = Math.max(worst, t - last);
          last = t;
          if (++n < 60) return requestAnimationFrame(tick);
          const i = window.__RUNTIME__?.gfx?.renderer?.info?.render;
          done({ calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, worst: Math.round(worst) });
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
