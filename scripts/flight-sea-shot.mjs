/* global window, document, requestAnimationFrame */
// Pictures of a generated planet's sea from its flight (/fly/<planet>), for
// judging the water by eye and counting what it costs: the open sea and a
// shore, each from a walker's eye and from low flight. Through the dev server
// (npx vite --port 5188), the ship put where each view wants it by the
// flight's dev hook (__FLIGHT__).
//
//   OUT=docs/superpowers/evidence/ocean node scripts/flight-sea-shot.mjs <planet>@<lat,lon | noon | dusk>[@name] …
//   VIEWS=open-eye,open-low,shore-eye,shore-low …
//       open-eye:  1.7 m over open water (the nearest with 15 m under it), looking toward the sun
//       open-low:  35 m over it, flying, looking a little down toward the sun
//       shore-eye: at the nearest shore, 1.7 m over the waterline, looking out to sea
//       shore-low: 12 m up, out over the water, looking along the shore
//   QUALITY=low|mid|high|ultra …  (the device tier; high by default)
//   LABEL=before|after …           (the end of the file's name: <name>-<view>-<quality>-<label>.jpg)
//   FRAMES=<n> …                   (frames timed after each shot, 30 by default)
//   FREEZE=<ms> …                  (the page's clock pinned there, so every run meets the same weather)
//   WEATHER_T=<s> …                (the flight's weather clock put there and held for each shot, so a pair from
//                                   two pages meets one sky and one sea: __FLIGHT__.weather)
//   WIDTH=1024 HEIGHT=768 TOUCH=1 … (a tablet's screen, by touch)
//
// `@noon` and `@dusk` stand in for the spot under the planet's sun and one
// where it is a few degrees up (as scripts/flight-sky-shot.mjs has them). When
// every view asked for is a shore's, the landing spot is first moved to the
// nearest beach, found on the planet's own height field.
// Each shot prints where it stood, the frame's draw calls and triangles, and
// the mean, median and worst of the frames after it. Software GL's frame
// times say which of two pictures costs more, and nothing of a real chip.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const out = process.env.OUT ?? 'lab/sea';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const quality = process.env.QUALITY ?? 'high';
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
const views = (process.env.VIEWS ?? 'open-eye,open-low,shore-eye,shore-low').split(',');
const frames = Number(process.env.FRAMES ?? 30);
const SETTLE_MS = 120000;
const HOURS = { noon: 1, dusk: 0.07 };
mkdirSync(out, { recursive: true });
let failed = 0;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const arg of process.argv.slice(2)) {
  const [id, spot, name = spot] = arg.split('@');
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
  page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
  try {
    let at = `${spot},0`;
    if (spot in HOURS) {
      await page.goto(`${base}/?quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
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
    // (shore views alone: the landing spot moved to the nearest coast, by the planet's own height field, so
    // the ground round a shore is the ground the flight loads first)
    if (views.every((v) => v.startsWith('shore'))) {
      await page.goto(`${base}/?quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
      const coast = await page.evaluate(async ([id, at]) => {
        const { planetSpecOf } = await import('/src/components/expanse/flight/planets.js');
        const { sphereField } = await import('/src/lib/land/flight/sphereField.js');
        const { chartOf, dirOfLatLon, latLonOfDir } = await import('/src/lib/land/flight/sphere.js');
        const spec = planetSpecOf(id);
        const [lat, lon] = at.split(',').map(Number);
        const chart = chartOf(dirOfLatLon(lat, lon), spec.round.radius);
        const field = sphereField(spec);
        const level = spec.water?.level ?? 0;
        const H = (x, z) => field.heightAt(chart.toDir(x, z));
        for (let r = 0; r <= 0.6 * spec.round.radius; r += 150) {
          const n = Math.max(1, Math.round((2 * Math.PI * r) / 150));
          for (let k = 0; k < n; k++) {
            const x = Math.cos((k / n) * 2 * Math.PI) * r, z = Math.sin((k / n) * 2 * Math.PI) * r;
            if (Math.abs(H(x, z) - level) > 2) continue;
            const round = Array.from({ length: 8 }, (_, a) => H(x + Math.cos((a / 8) * 2 * Math.PI) * 120, z + Math.sin((a / 8) * 2 * Math.PI) * 120));
            // (a beach, not a cliff or a bar: land a few metres up one way, the sea deepening the other)
            if (Math.min(...round) < level - 3 && Math.max(...round) > level + 2 && Math.max(...round) < level + 25) return latLonOfDir(chart.toDir(x, z));
          }
        }
        return null;
      }, [id, at]);
      if (!coast) throw new Error('no coast within reach of the spot');
      at = `${coast[0].toFixed(4)},${coast[1].toFixed(4)},0`;
      console.log(`coast ${arg}: at ${at}`);
    }
    await page.goto(`${base}/?quality=${quality}#/fly/${id}?at=${at}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(3000);
    for (const v of views) {
      const plan = await page.evaluate(([v]) => {
        const f = window.__FLIGHT__;
        const s = f.ship;
        const sx = s.x, sz = s.z;
        const level = f.scene.getObjectByName('flight-water')?.position.y ?? 0;
        // (the sun's bearing as the flight's yaw: forwardOf's nose is −z at yaw 0)
        const d = f.scene.getObjectByName('flight-sky')?.material.uniforms.uSunDir.value.toArray() ?? [0.55, 0.45, -0.7];
        const sun = Math.atan2(-d[0], -d[2]);
        const H = (x, z) => {
          f.ship = { x, z };
          return f.groundUnder();
        };
        const ring = (x, z, r) => Array.from({ length: 12 }, (_, a) => H(x + Math.cos((a / 12) * 2 * Math.PI) * r, z + Math.sin((a / 12) * 2 * Math.PI) * r));
        let pick = null;
        // (a shore is a thin line: sought in 40 m steps; open water in 80 m ones)
        const stride = v.startsWith('open') ? 80 : 40;
        for (let r = 0; r <= (v.startsWith('open') ? 4000 : 2500) && !pick; r += stride) {
          const n = Math.max(1, Math.round((2 * Math.PI * r) / stride));
          for (let k = 0; k < n && !pick; k++) {
            const x = sx + Math.cos((k / n) * 2 * Math.PI) * r, z = sz + Math.sin((k / n) * 2 * Math.PI) * r;
            const h = H(x, z);
            if (!Number.isFinite(h)) continue;
            if (v.startsWith('open')) {
              // (open water: 15 m under it here and all round at 150 m)
              if (h < level - 15 && ring(x, z, 150).every((q) => Number.isFinite(q) && q < level - 8)) pick = { x, z };
            } else if (Math.abs(h - level) < 1.5) {
              // (a shore: at the level, water 60 m one way and land the other)
              let lo = null, hi = null;
              ring(x, z, 60).forEach((q, a) => {
                if (!Number.isFinite(q)) return;
                const t = (a / 12) * Math.PI * 2;
                if (!lo || q < lo.h) lo = { h: q, t };
                if (!hi || q > hi.h) hi = { h: q, t };
              });
              if (lo && hi && lo.h < level - 2 && hi.h > level + 2) pick = { x, z, t: lo.t };
            }
          }
        }
        f.ship = { x: sx, z: sz };
        if (!pick) return null;
        if (v === 'open-eye') return { ...pick, y: level + 1.7, yaw: sun, pitch: -0.02, cockpit: true };
        if (v === 'open-low') return { ...pick, y: level + 35, yaw: sun, pitch: -0.16 };
        const dx = Math.cos(pick.t), dz = Math.sin(pick.t);
        if (v === 'shore-eye') return { ...pick, x: pick.x - dx * 6, z: pick.z - dz * 6, y: level + 1.7 + 0.8, yaw: Math.atan2(-dx, -dz), pitch: -0.05, cockpit: true };
        return { ...pick, x: pick.x + dx * 45, z: pick.z + dz * 45, y: level + 12, yaw: Math.atan2(dz, -dx), pitch: -0.08 };
      }, [v]);
      if (!plan) {
        failed++;
        console.log(`FAIL ${arg} ${v}: no such water within 4 km`);
        continue;
      }
      if (plan.cockpit) await page.keyboard.press('v');
      for (let i = 0; i < 10; i++) {
        await page.evaluate((p) => (window.__FLIGHT__.ship = { x: p.x, z: p.z, y: p.y, yaw: p.yaw, pitch: p.pitch, roll: 0, speed: 0 }), plan);
        await page.waitForTimeout(400);
      }
      const settled = await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).then(() => true, () => false);
      if (!settled) console.log(`note ${arg} ${v}: the ground still streaming after ${SETTLE_MS / 1000} s; shot as it stands`);
      await page.evaluate((p) => (window.__FLIGHT__.ship = { x: p.x, z: p.z, y: p.y, yaw: p.yaw, pitch: p.pitch, roll: 0, speed: 0 }), plan);
      if (process.env.WEATHER_T) {
        await page.evaluate((t) => { const w = window.__FLIGHT__.weather; w?.at(t); w?.hold(true); }, Number(process.env.WEATHER_T));
        // (a few frames for the weather to take its sample at that time)
        await page.waitForFunction(() => new Promise((done) => { let n = 3; const tick = () => (--n ? requestAnimationFrame(tick) : done(true)); requestAnimationFrame(tick); }), null, { timeout: 120000 });
      }
      await page.waitForTimeout(800);
      const file = `${out}/${name}-${v}-${quality}${process.env.TOUCH ? '-touch' : ''}${label}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 180000 });
      const frame = await page.evaluate(([n]) => new Promise((done) => {
        const gaps = [];
        let last = 0;
        const tick = (t) => {
          if (last) gaps.push(t - last);
          last = t;
          if (gaps.length < n) return requestAnimationFrame(tick);
          const i = window.__RUNTIME__?.gfx?.renderer?.info?.render;
          const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
          gaps.sort((a, b) => a - b);
          const st = window.__FLIGHT__.scene.getObjectByName('flight-water')?.userData.sea?.state();
          const sea = st ? { hs: Math.round(st.significant * 100) / 100, wind: Math.round(st.speed * 10) / 10, breaking: Math.round(st.breaking * 100) / 100, swell: Math.round(st.swell * 100) / 100 } : undefined;
          done({ sea, calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, mean: Math.round(mean * 10) / 10, median: Math.round(gaps[Math.floor(n / 2)]), worst: Math.round(gaps[n - 1]) });
        };
        requestAnimationFrame(tick);
      }), [frames]);
      if (plan.cockpit) await page.keyboard.press('v');
      if (process.env.WEATHER_T) await page.evaluate(() => window.__FLIGHT__.weather?.hold(false));
      console.log(file, JSON.stringify({ x: Math.round(plan.x), z: Math.round(plan.z), y: Math.round(plan.y * 10) / 10 }), JSON.stringify(frame));
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${arg}: ${String(e.message ?? e).split('\n')[0]}`);
  }
  if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 4).join(' | '));
  await ctx.close();
}
await browser.close();
process.exit(failed);
