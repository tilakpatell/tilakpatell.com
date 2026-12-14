/* global window, document, requestAnimationFrame */
// Pictures of a generated planet's ground from its flight (/fly/<planet>), for
// judging the ground by eye before a change and after it: from high flight
// (the horizon and the far leaves), from 600 m (`mid`, when asked: the land's own
// shapes), from low flight (the land a ship skims),
// and on foot (the ground at a walker's feet, looking along it and down at
// it). Through the dev server (npx vite --port 5188), the ship put where each
// view wants it by the flight's dev hook (__FLIGHT__), as
// scripts/flight-sky-shot.mjs does.
//
//   OUT=lab/ground node scripts/flight-ground-shots.mjs <planet>[@lat,lon|@day|@noon|@dusk] … [--views high,mid,low,foot,feet]
//   QUALITY=low|mid|high|ultra …   (the level drawn; high by default)
//   LABEL=<word> …                  (in the file's name: before, after)
//   WIDTH=1280 HEIGHT=720 TOUCH=1 … (a tablet's screen, by touch)
//   FREEZE=<ms> …                   (the page's clock pinned there, so every run meets the same weather)
//   --without asErode.w            (each view shot twice from the one frame: first with that part of a
//                                   ground uniform held at nought, the file named -without, then as it
//                                   is: `asErode.w` the erosion field, `asDeep.x` the relief per pixel)
//
// Each shot waits for the ground to settle (none of its leaves flying or
// waiting to be made, two minutes at most, said if not), then prints the
// frame's draw calls, triangles, textures and geometries, the ground's own
// count of leaves, and the median and the worst of sixty frames after it.
// The frame times are this machine's: in a container they are software GL's
// and say nothing of a real graphics chip.

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : argv.splice(i, 2)[1];
};
const without = flag('without', null);
const views = String(flag('views', 'high,low,foot,feet')).split(',');
const out = process.env.OUT ?? 'lab/ground';
const quality = process.env.QUALITY ?? 'high';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
mkdirSync(out, { recursive: true });
const SETTLE_MS = 120000;

// a flown view: metres over the ground, the nose's pitch (the yaw is fixed: before against after)
const FLOWN = { high: [3500, -0.1], mid: [600, -0.3], low: [70, -0.16] };
const HOURS = { noon: 1, day: 0.55, dusk: 0.07, midnight: -1 };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const arg of argv) {
  const [id, spot] = arg.split('@');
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
  // (a shader that does not compile is three's console error, not a page's: a shot of a black ground says why)
  page.on('console', (m) => m.type() === 'error' && /shader|program|WebGL/i.test(m.text()) && errors.push(m.text().slice(0, 600)));
  const settle = async (what) => {
    const ok = await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).then(() => true, () => false);
    if (!ok) console.log(`note ${arg} ${what}: the ground still streaming after ${SETTLE_MS / 1000} s; shot as it stands`);
  };
  // a part of one of the ground's uniforms held at nought as each frame is drawn, or let go
  const hold = (part) => page.evaluate((part) => {
    window.__groundHeld = part;
    if (window.__groundHolds) return;
    window.__groundHolds = true;
    const f = window.__FLIGHT__;
    const r = window.__RUNTIME__.gfx.renderer;
    const draw = r.render.bind(r);
    // (what it held is put back when it lets go: a part the ground sets once would otherwise stay at nought)
    const was = new Map();
    r.render = (scene, camera) => {
      const [name, at] = (window.__groundHeld ?? '').split('.');
      if (scene === f.scene) {
        scene.traverse((o) => {
          const all = o.material?.name === 'flight-ground' && r.properties.get(o.material).uniforms;
          if (!all) return;
          for (const [key, value] of was) {
            const [n, a] = key.split('.');
            if (key !== window.__groundHeld && all[n]) {
              all[n].value[a] = value;
              was.delete(key);
            }
          }
          const u = name && all[name];
          if (!u) return;
          if (!was.has(window.__groundHeld)) was.set(window.__groundHeld, u.value[at]);
          u.value[at] = 0;
        });
      }
      return draw(scene, camera);
    };
  }, part);
  const shoot = async (v) => {
    const file = `${out}/${id.replace(/[:,]/g, '_')}${label}-${v}-${quality}${process.env.TOUCH ? '-touch' : ''}.png`;
    if (without) {
      await hold(without);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: file.replace(/\.png$/, '-without.png'), timeout: 180000 });
      await hold(null);
      await page.waitForTimeout(2500);
    }
    await page.screenshot({ path: file, timeout: 180000 });
    const frame = await page.evaluate(() => new Promise((done) => {
      const gaps = [];
      let last = 0;
      const tick = (t) => {
        if (last) gaps.push(t - last);
        last = t;
        if (gaps.length < 60) return requestAnimationFrame(tick);
        const info = window.__RUNTIME__?.gfx?.renderer?.info;
        const s = window.__FLIGHT__.stats();
        gaps.sort((a, b) => a - b);
        done({ calls: info?.render?.drawCalls ?? info?.render?.calls, tris: info?.render?.triangles, textures: info?.memory?.textures, geometries: info?.memory?.geometries, leaves: s.leaves, holes: s.holes, median: Math.round(gaps[30]), worst: Math.round(gaps[59]) });
      };
      requestAnimationFrame(tick);
    }));
    console.log(file, JSON.stringify(frame));
  };
  try {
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
    await page.goto(`${base}/?quality=${quality}#/fly/${id}${at ? `?at=${at}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    // (the arrival's card gone: a shot through it is of the card)
    await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
    await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'fly', null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(2000);
    // where the ship came in: every view is over this one place
    const home = await page.evaluate(() => { const s = window.__FLIGHT__.ship; return [s.x, s.z]; });
    for (const v of views.filter((v) => FLOWN[v])) {
      const [over, pitch] = FLOWN[v];
      const place = () => page.evaluate(([x, z, over, pitch]) => {
        const f = window.__FLIGHT__;
        const g = f.groundUnder();
        f.ship = { x, z, y: (Number.isFinite(g) ? g : 0) + over, yaw: 0.6, pitch, roll: 0, speed: 0, vy: 0 };
      }, [...home, over, pitch]);
      await place();
      await page.waitForTimeout(2500);
      await settle(v);
      // (put there again: the ship has sunk or run on while the ground came in)
      await place();
      await page.waitForTimeout(900);
      await shoot(v);
    }
    if (views.includes('foot') || views.includes('feet')) {
      await page.evaluate(([x, z]) => {
        const f = window.__FLIGHT__;
        const g = f.groundUnder();
        f.ship = { x, z, y: (Number.isFinite(g) ? g : 0) + 40, yaw: 0.6, pitch: 0, roll: 0, speed: 0, vy: 0 };
      }, home);
      await page.waitForTimeout(1500);
      await settle('landing');
      await page.evaluate(() => window.__FLIGHT__.landing.land());
      await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'down', null, { timeout: 240000 });
      await page.evaluate(() => window.__FLIGHT__.landing.out());
      await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'walk', null, { timeout: 60000 });
      // (a few steps from the hull, so the ground fills the frame, not the ship)
      await page.evaluate(() => {
        const f = window.__FLIGHT__;
        const [x, , z] = f.landing.walker.at();
        f.landing.walker.teleport(x + 26, z + 18);
      });
      await page.waitForTimeout(2500);
      await settle('foot');
      if (views.includes('foot')) await shoot('foot');
      if (views.includes('feet')) {
        // looking down at the ground a pace ahead, out of the walker's own eyes. Nothing on foot tilts the
        // look (./walker.js), so the frame's camera is tipped as it is handed to the renderer: the picture
        // is the page's own, its eye where a visitor's is
        await page.evaluate(async () => {
          const { setFirst } = await import('/src/components/expanse/flight/viewNews.js');
          setFirst(true);
          const f = window.__FLIGHT__;
          const r = window.__RUNTIME__.gfx.renderer;
          const draw = r.render.bind(r);
          r.render = (scene, camera) => {
            if (scene === f.scene) {
              camera.rotateX(-0.95);
              camera.updateMatrixWorld();
            }
            return draw(scene, camera);
          };
        });
        await page.waitForTimeout(2500);
        await shoot('feet');
      }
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
