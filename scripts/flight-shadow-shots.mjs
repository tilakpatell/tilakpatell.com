/* global window, requestAnimationFrame */
// The sun's shadow on a generated planet at each quality level, from the same cameras: from the
// landed ship and out on foot with the walker's own shadow, at a high sun and at a low one. For the
// sheet scripts/flight-shadow-sheet.mjs lays out. Through the dev server (npx vite --port 5188).
//
//   OUT=lab/shadow node scripts/flight-shadow-shots.mjs <planet> [--levels ultra,high,mid,low]
//       [--suns high,low] [--views landed,foot] [--tag new]
//   WIDTH, HEIGHT (3840 × 2160 by default: a picture handed in is native 4K; a smaller frame is a
//   working measurement, and its name says `-w<width>`)
//
// Each shot is refused (exit 1) when the canvas's drawing buffer or the scene's own target is
// smaller than the frame asked: the runtime's pace is held at its sharpest first, since software GL
// would soften Low and Mid. The frame is developed and shadowed though the renderer is software
// (?develop, pinLight). Each sun is the spot of the planet where it stands that high (the day held
// still there), the same spot on every level; the weather's clock is held at one moment for all.
//
// Beside each picture a .json: the level's shadow plan (map, samples a pixel, and each square's
// end, texel and edge in metres), the frame's draw calls and triangles with the shadow map drawn and without
// (the difference is the map's own pass), the buffers' sizes, the sun's height.
// There is no graphics chip here: the counts are work, never a frame time.

import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : argv.splice(i, 2)[1];
};
const levels = String(flag('levels', 'ultra,high,mid,low')).split(',');
const suns = String(flag('suns', 'high,low')).split(',');
const views = String(flag('views', 'landed,foot')).split(',');
const tag = flag('tag', 'new');
const planet = argv[0] ?? 'e:1,0:0:6';
const out = process.env.OUT ?? 'lab/shadow';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const size = { width: Number(process.env.WIDTH ?? 3840), height: Number(process.env.HEIGHT ?? 2160) };
const working = size.width < 3840 || size.height < 2160;
const SETUP = { width: 960, height: 540 };
mkdirSync(out, { recursive: true });

// the sun's height (the sine of its elevation) at each sun's spot: 55° up, and 11.5°
const SUN = { high: 0.82, low: 0.2 };
// the weather's moment (s), the same on every level
const WEATHER_T = 40;
// m: how far from where they got out the walker stands for the shot on foot
const AWAY = 34;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;

const frames = (page, n) => page.evaluate((n) => new Promise((done) => {
  let i = 0;
  const tick = () => (++i >= n ? done() : requestAnimationFrame(tick));
  requestAnimationFrame(tick);
}), n);

for (const level of levels) for (const sun of suns) {
  // (set up on a small frame, software GL being slow; the frame asked is put on for the shot alone)
  const ctx = await browser.newContext({ viewport: SETUP, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-quality', q);
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-worlds', JSON.stringify('load'));
  }, level);
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  try {
    // the spot whose sun stands that high (scripts/flight-survey-shot.mjs's way: noon turned a part of
    // the way to the far side), the same spot on every level
    await page.goto(`${base}/?quality=${level}&develop`, { waitUntil: 'domcontentloaded', timeout: 180000 });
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
    }, [planet, SUN[sun]]);
    await page.goto(`${base}/?quality=${level}&develop#/fly/${planet}?at=${ll[0].toFixed(4)},${ll[1].toFixed(4)},0`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 900000 });
    // (the pace held at its sharpest, the shadows held on, the day and the weather held still)
    const sharp = () => page.evaluate(() => {
      const q = window.__RUNTIME__.quality;
      // (no run of frames counts as slow, and the level back at its sharpest step)
      q.tune({ missed: 1e9, strikes: 1e9 });
      q.reset();
      q.setLevel(0);
      window.__RUNTIME__.gfx.setRatio(q.ratio);
      window.__RUNTIME__.resize(window.innerWidth, window.innerHeight);
      window.__FLIGHT__.pinLight(true);
    });
    await sharp();
    await page.evaluate((t) => {
      const f = window.__FLIGHT__;
      f.day.hold(true);
      f.weather.hold(true);
      f.weather.at(t);
    }, WEATHER_T);
    // (the frame alone: the HUD, the map and every other canvas hidden)
    await page.evaluate(() => (window.__RUNTIME__.gfx.renderer.domElement.dataset.shot = '1'));
    await page.addStyleTag({ content: 'body *:not([data-shot]):not(:has([data-shot])) { visibility: hidden !important; }' });
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 600000 }).catch(() => {});
    // the ship set down, nose across the sun's bearing, so its shadow falls to the side
    await page.evaluate(() => {
      const f = window.__FLIGHT__;
      const d = f.day.sun().dir;
      const g = f.groundUnder();
      f.ship = { y: g + 12, yaw: Math.atan2(-d[0], -d[2]) + 1.05, pitch: 0, roll: 0, speed: 0, vy: 0 };
    });
    await frames(page, 4);
    await page.evaluate(() => window.__FLIGHT__.landing.land());
    await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'down', null, { timeout: 300000 });
    for (const view of views) {
      if (view === 'foot') {
        await page.evaluate(() => window.__FLIGHT__.landing.out());
        await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'walk', null, { timeout: 120000 });
        // (walked clear of the hull, AWAY metres out across the sun's way, so their own shadow lies on open ground)
        await page.evaluate((away) => {
          const f = window.__FLIGHT__;
          const d = f.day.sun().dir;
          const n = Math.hypot(d[0], d[2]) || 1;
          const [x, , z] = f.landing.walker.at();
          f.landing.walker.teleport(x + (d[2] / n) * away, z - (d[0] / n) * away);
        }, AWAY);
        await frames(page, 4);
      }
      {
        if (view === 'foot') {
          // (the walker turned by the look pad's own way until the sun is behind the camera's left
          // shoulder: their shadow falls ahead and to the right, across the frame)
          const azimuth = () => page.evaluate(() => {
            const f = window.__FLIGHT__;
            const cam = f.post().composer.passes[0].camera;
            const e = cam.matrixWorld.elements;
            const d = f.day.sun().dir;
            const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
            return wrap(Math.atan2(-d[0], -d[2]) + 0.6 - Math.atan2(-e[8], -e[10]));
          });
          let gain = null;
          for (let i = 0; i < 10; i++) {
            const err = await azimuth();
            if (Math.abs(err) < 0.03) break;
            const px = gain ? Math.max(-1.5, Math.min(1.5, err / gain)) : 0.3;
            await page.evaluate((px) => window.__FLIGHT__.look(px, 0), px);
            await page.waitForTimeout(2500);
            await frames(page, 3);
            const moved = err - (await azimuth());
            if (!gain && Math.abs(moved) > 1e-3) gain = Math.atan2(Math.sin(moved), Math.cos(moved)) / px;
          }
        }
        await page.waitForTimeout(view === 'foot' ? 6000 : 3000);
        await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: 180000, polling: 500 }).catch(() => console.log(`note ${level} ${view} ${sun}: the ground still streaming; shot as it stands`));
        await page.setViewportSize(size);
        await page.waitForFunction((w) => window.innerWidth === w, size.width);
        await sharp();
        await frames(page, 5);
        const facts = await page.evaluate(async () => {
          const f = window.__FLIGHT__;
          const r = window.__RUNTIME__.gfx.renderer;
          const post = f.post();
          const t = post?.composer?.renderTarget1;
          const info = r.info;
          const auto = info.autoReset;
          const count = () => new Promise((done) => {
            let n = 0;
            const tick = () => {
              n++;
              if (n === 2) info.reset();
              if (n === 3) return done({ calls: info.render.calls, tris: info.render.triangles });
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
          info.autoReset = false;
          const withMap = await count();
          f.pinLight(false);
          r.shadowMap.autoUpdate = false;
          const without = await count();
          r.shadowMap.autoUpdate = true;
          f.pinLight(true);
          await count();
          info.autoReset = auto;
          const sunLight = f.scene.getObjectByProperty('isSunLight', true) ?? f.scene.getObjectByProperty('isDirectionalLight', true);
          return {
            canvas: [r.domElement.width, r.domElement.height],
            target: t ? [t.width, t.height] : null,
            samples: t?.samples ?? 0,
            ratio: r.getPixelRatio(),
            light: f.light(),
            shadow: sunLight ? { radius: sunLight.shadow.radius, bias: sunLight.shadow.bias, normalBias: sunLight.shadow.normalBias, near: sunLight.shadow.camera.near, far: sunLight.shadow.camera.far } : null,
            sun: f.day.sun().h,
            phase: f.landing.phase,
            withMap,
            without,
          };
        });
        const name = `${tag}-${view}-${sun}-${level}${working ? `-w${size.width}` : ''}`;
        const small = (s) => !s || s[0] < size.width || s[1] < size.height;
        if (small(facts.canvas) || (facts.light.developed && small(facts.target))) {
          failed++;
          console.log(`FAIL ${name}: the frame is smaller than ${size.width} × ${size.height}: canvas ${facts.canvas}, scene target ${facts.target}`);
          continue;
        }
        if (!facts.light.shadows) {
          console.log(`note ${name}: no shadow map on this level`);
        }
        await frames(page, 3);
        await page.screenshot({ path: `${out}/${name}.png`, timeout: 600000 });
        // (the squares as the light says them; a single square, the lane before this, by its span)
        const squares = facts.light.squares ?? (facts.light.span ? [{ end: facts.light.span, texel: (2 * facts.light.span) / facts.light.map, edge: (facts.shadow?.radius ?? 0) * ((2 * facts.light.span) / facts.light.map) }] : []);
        const row = { tag, view, sun, level, size: [size.width, size.height], ...facts, squares, taps: facts.light.shadows ? (facts.light.taps ?? 5) : 0, mapCalls: facts.withMap.calls - facts.without.calls, mapTris: facts.withMap.tris - facts.without.tris };
        writeFileSync(`${out}/${name}.json`, JSON.stringify(row, null, 1));
        console.log(`${out}/${name}.png`, JSON.stringify({ canvas: row.canvas, target: row.target, sun: +row.sun.toFixed(3), map: row.light.map, taps: row.taps, squares: squares.map((q) => [q.end, +(q.texel * 100).toFixed(2), +(q.edge * 100).toFixed(1)]), calls: row.withMap.calls, tris: row.withMap.tris, mapCalls: row.mapCalls, mapTris: row.mapTris }));
        await page.setViewportSize(SETUP);
      }
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${level}: ${String(e.message ?? e).split('\n')[0]}`);
  }
  if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
