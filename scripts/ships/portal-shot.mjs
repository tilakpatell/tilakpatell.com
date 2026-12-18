/* global window, document, requestAnimationFrame */
// Rick's portals, shot in the game at 3840 × 2160 on this machine's GPU at a
// quality level: the before and after pictures of the portal lane (the
// PICTURE rule's frame: the game's own light, Ultra, 100%).
//
//   npx vite --port 5199 --strictPort --host 127.0.0.1      (the DEV hooks)
//   node scripts/ships/portal-shot.mjs <scene> <out prefix> [--url http://127.0.0.1:5199]
//     [--level ultra] [--w 3840 --h 2160] [--at 150,400,900,2000] [--ship cruiser]
//
// <scene>:
//   gun      Rick's gun fired from a ship held still by the C-137 planet: the
//            bolt, the splat, the portal standing, the ship drawn into it
//            (gunPull.js) and the page's portal jump taking it to the Curve
//   jump     the cruiser's own jump: its door opened ahead and flown into,
//            the page's portal jump over the map
//   rift     the map's Curve Rift flown into: the crossing's two mouths and
//            the flume between them
//   home     Rick's portal home out of the Curve
//
// Each moment is `<prefix>-<scene>-<level>-<ms>.png`, the page's whole
// viewport at device pixel ratio 1, `ms` of the game's time after the
// scene's start: the page's clock is paused and run on a frame at a time, so
// the seconds a 4K screenshot takes never move the game on. With --timed it
// takes no pictures and runs on the real clock instead, writing every
// frame's time from the scene's start to `<prefix>-<scene>-<level>.json`.
// A frame is refused (and said so) when the page shows anything but the map
// or the Curve: the site's start page, a loading veil.

import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);
const VALUED = ['--at', '--level', '--w', '--h', '--url', '--ship', '--settle'];
const [scene, prefix] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !VALUED.includes(all[i - 1]));
const SCENES = ['gun', 'jump', 'rift', 'home'];
if (!SCENES.includes(scene) || !prefix) {
  console.error(`usage: node scripts/ships/portal-shot.mjs <${SCENES.join('|')}> <out prefix> [--url …] [--level ultra] [--at 150,400] [--fly]`);
  process.exit(2);
}
const BASE = String(arg('url', 'http://127.0.0.1:5199')).replace(/\/$/, '');
const W = Number(arg('w', 3840));
const H = Number(arg('h', 2160));
const LEVEL = arg('level', 'ultra');
const SHIP = arg('ship', 'cruiser');
const SETTLE = Number(arg('settle', 20000)); // (ms for the map's near maps and models to come in before the scene starts)
const AT = String(arg('at', '150,350,700,1200,2000,2600,3200,3800,4400,5000,6000,7500,9000')).split(',').map(Number);

const local = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const exe = process.env.CHROME ?? (existsSync(local) ? local : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--js-flags=--max-old-space-size=8192'] });
const name = (ms) => `${prefix}-${scene}-${LEVEL}-${ms}.png`;
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([q, ship]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-universe-ship', JSON.stringify(ship));
      window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
      window.localStorage.setItem('tp-quality', JSON.stringify(q));
      // every frame's time, from when the scene says go (window.__portalT0)
      window.__frames = [];
      let last = 0;
      const tick = (t) => {
        if (window.__portalT0 != null && last) window.__frames.push([Math.round(t - window.__portalT0), +(t - last).toFixed(2)]);
        last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    [LEVEL, SHIP],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[page]', String(e.message ?? e).slice(0, 300)));
  const hash = scene === 'home' ? '#/curve?at=citadel' : '#/universe';
  await page.goto(`${BASE}/?quality=${LEVEL}&calibrate=off${hash}`, { waitUntil: 'domcontentloaded', timeout: 900000 });
  const ready = scene === 'home' ? () => Boolean(window.__CURVE__?.state?.ship) : () => Boolean(window.__universeDebug?.state?.ship);
  await page.waitForFunction(ready, null, { timeout: 900000, polling: 500 });
  await page.waitForFunction(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, { timeout: 900000, polling: 500 }).catch(() => {});

  // is the page the game, not the site's start page or a veil? (a frame of the start page fooled a shooter once)
  const inGame = () =>
    page.evaluate(() => {
      const veil = document.querySelector('.loading-veil') && !document.querySelector('.loading-veil.is-done');
      const canvas = [...document.querySelectorAll('canvas')].some((c) => c.width >= window.innerWidth * 0.9);
      return { ok: !veil && canvas && /#\/(universe|curve)/.test(window.location.hash), hash: window.location.hash, veil: Boolean(veil), canvas };
    });

  if (scene === 'gun' || scene === 'jump') {
    // held by the C-137 planet as the check's pose holds it, then let go: the ship still, the chase camera behind
    await page.evaluate(() => window.__universe().pose('rickmorty'));
    await page.waitForTimeout(SETTLE);
    await page.evaluate(() => {
      const d = window.__universeDebug;
      d.state.held = null;
    });
    await page.waitForTimeout(3000);
  } else if (scene === 'rift') {
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const w = d.wonders.find((x) => x.id === 'rmportal');
      d.teleport(w.at[0] + 260, w.at[1] + 10, w.at[2] + 200, 0, 0);
    });
    await page.waitForTimeout(SETTLE);
  } else {
    await page.waitForTimeout(SETTLE);
  }

  const before = await inGame();
  if (!before.ok) throw new Error(`not in the game before the scene: ${JSON.stringify(before)}`);
  // Stepped (the default): the page's clock is Playwright's, paused, and run on a frame at a time to each
  // moment, so a 4K screenshot (seconds each) never moves the game on; the frame times then are the fake
  // clock's and are not written. --timed: the real clock, no pictures, every frame's time.
  const timed = flag('timed');
  if (!timed) {
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 500);
    await page.clock.runFor(100);
  }
  let t0 = Date.now();
  const STEP = 1000 / 60;
  let ran = 0; // (ms the fake clock has run since the start)
  const runTo = async (ms) => {
    while (ran + STEP <= ms) {
      await page.clock.runFor(STEP);
      ran += STEP;
    }
  };
  if (scene === 'gun') {
    await page.evaluate(() => (window.__portalT0 = performance.now()));
    await page.keyboard.press('p');
  } else if (scene === 'jump') {
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const far = d.wonders.map((w) => ({ id: w.id, d: Math.hypot(w.at[0] - s.x, w.at[1] - s.y, w.at[2] - s.z) })).sort((a, b) => b.d - a.d);
      window.__portalT0 = performance.now();
      d.travel((far.find((w) => w.d < 30000) ?? far.at(-1)).id, 'hyper');
    });
  } else if (scene === 'rift') {
    await page.evaluate(() => ((window.__portalT0 = performance.now()), window.__universeDebug.travel('rmportal')));
  } else {
    await page.evaluate(() => ((window.__portalT0 = performance.now()), window.__CURVE__.home()));
  }
  t0 = Date.now();
  if (timed) {
    await page.waitForTimeout(AT.at(-1));
  } else {
    for (const at of AT) {
      await runTo(at);
      await page.screenshot({ path: name(at), timeout: 300000, animations: 'allow' });
      // (beside each picture: every light that is on and how far from the camera, the tone mapping, the HUD's notes:
      // what lit the cruiser white on Low in the before set, "Missile shaken off" on the screen each time)
      const lit = await page
        .evaluate(() => {
          const d = window.__universeDebug ?? window.__CURVE__;
          if (!d?.scene || !d?.camera) return null;
          const lights = [];
          const p = d.camera.position.clone();
          d.scene.traverse((o) => {
            if (!o.isLight || !o.visible || !(o.intensity > 0)) return;
            const w = o.getWorldPosition(p.clone());
            lights.push({ kind: o.type, name: o.name, intensity: +o.intensity.toFixed(3), colour: o.color.getHexString(), reach: o.distance ?? null, fromCamera: +w.distanceTo(d.camera.position).toFixed(4) });
          });
          const hud = [...document.querySelectorAll('[class*=hud] *, [class*=Hud] *')].map((e) => e.childElementCount === 0 && e.textContent.trim()).filter((t) => t && /missile|shaken|hit|shield/i.test(t));
          return { toneMapping: d.renderer?.toneMapping, exposure: d.renderer?.toneMappingExposure, lights: lights.sort((a, b) => b.intensity - a.intensity).slice(0, 16), hud: [...new Set(hud)].slice(0, 8) };
        })
        .catch(() => null);
      if (lit) writeFileSync(name(at).replace(/\.png$/, '.json'), JSON.stringify(lit, null, 1));
      const seen = await inGame().catch(() => ({ ok: false }));
      console.log(`${name(at)} at ${Math.round(ran)} ms of the game's${seen.ok ? '' : ` NOT THE GAME: ${JSON.stringify(seen)}`}`);
    }
    console.log(`(stepped: ${Math.round((Date.now() - t0) / 1000)} s of the wall's for ${Math.round(ran)} ms of the game's)`);
  }
  const frames = timed ? await page.evaluate(() => window.__frames) : [];
  const ms = frames.map((f) => f[1]).sort((a, b) => a - b);
  const pct = (p) => ms[Math.min(ms.length - 1, Math.floor(ms.length * p))] ?? null;
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const summary = { scene, level: LEVEL, ship: SHIP, w: W, h: H, gpu, frames: ms.length, median: pct(0.5), p95: pct(0.95), worst: ms.at(-1) ?? null, over33: ms.filter((x) => x > 33.4).length };
  // (the summary, and only the frames over 33 ms: [ms since the start, the frame's ms])
  if (timed) writeFileSync(`${prefix}-${scene}-${LEVEL}.json`, JSON.stringify({ ...summary, slow: frames.filter((f) => f[1] > 33.4) }, null, 1));
  console.log(JSON.stringify(summary));
} finally {
  await browser.close();
}
