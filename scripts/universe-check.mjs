/* global window, document */
// The universe map measured at fixed poses (src/components/universe/poses.js),
// so a visual change has a before and an after of the same pictures:
//
//   node scripts/universe-check.mjs [--quality high|mid|low|all] [--poses a,b]
//     [--out lab/universe/<tier>] [--baseline] [--url http://127.0.0.1:5173] [--chromium /path]
//     [--frames 20] (how many frames are timed: fewer in a container that draws in software, where a frame takes seconds)
//     [--near off] (without the planets' near maps and finer spheres, nearMaps.js: what they cost, measured on one tree)
//     [--dpr 2] (the screen's device pixels to a CSS one: 1 by default; post.js's finish draws a 2× screen otherwise than a 1×)
//     [--size 1180x820] [--touch] (the page's size, and a touch screen: a tablet played by touch)
//     [--level 3] (the pace's step held at each pose, runtime/quality.js's setLevel: what a weak chip's calibration lands on)
//     [--at 1800000000] (the shared clock's seconds the hand-made worlds are held at, universe/systems.js: a world that
//       goes round its star is drawn where it is then, and the pose is worked out from there; none: where each was laid)
//     [--draws] (every object the counted frame draws, by its path in the scene, with its calls
//       and triangles: the report's `draws`, to say what a change in calls is)
//     (--poses belt-rock,belt-boulder,debris-rock,storm-rock: one rock a third of the frame, scripts/lib/rock-views.mjs)
//     [--lock] (a TIE put ahead and locked by hand at each flying pose, scripts/lib/flight-probes.mjs: the bracket,
//       the lead and the reticle drawn; the overlay's marks in the report and <pose>.hud.webp, the shot with the HUD;
//       the report's `hud`: what the bracket says of the lock's distance, and how far it is in the map's units, which
//       must agree to within one where the lock is held and its bracket drawn; there too, the target's card must name
//       the lock, the speed read SPD n and the radar have 300 pixels drawn)
//
// It starts the dev server (the poses are a DEV hook, `window.__universe().pose`,
// which a production build leaves out) unless --url names one, opens
// /universe at each tier in headless Chromium at 1280 × 720, and at each pose
// reads the renderer's draw calls and triangles for a whole frame, times
// twenty frames, and takes a shot: <out>/<pose>.webp, with the numbers in
// <out>.json, and the canvas inspector's pixel metrics (colour entropy, edge
// density, luminance contrast) of each shot beside them. --baseline writes to
// lab/universe/baseline/<tier> (taken on main before any later change).
// Headless Chromium draws in software, so its frame times compare only with
// each other. Every page starts at the arrival (arrival/firstMinute.js), its
// crossing flying a minute or more before the pose is held; the hold ends it,
// so each pose's `crossing` (the group still flying) is null. Exit 1 if a
// pose throws, a shot is blank or a crossing still flies.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { lockSpot, pageScript } from './lib/flight-probes.mjs';
import { ROCK_VIEWS, rockViewScript } from './lib/rock-views.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const POSES = ['overview', 'falcon-sun', 'middleearth-limb', 'rickmorty', 'gaming', 'caribbean', 'middleearth', 'breakingbad', 'office', 'belt', 'maw', 'landing-middleearth', 'station', 'far-rim'];
// (the endless space's own poses, poses.js's ENDLESS_POSES: taken when named in --poses, never by default,
// so the baseline stays the fourteen)
const ENDLESS = ['old-rim', 'above-core', 'expanse-system', 'expanse-station'];
// (and the nebulae's, lane 1's: inside the Cradle, and 20,000 off the Veil; named only, likewise)
const NEBULA_POSES = ['in-nebula', 'veil-side'];
// (and the first minute's, lane 4c's: the arrival, parked as a desktop's is before its canvas is measured, under the
// site's 76 px bar, not the quiet HUD's 56 (poses.js); named only, likewise)
const FIRST = ['arrival'];
// (and the sky's, poses.js's SKY_POSES: toward the galaxy's heart and at it, and a region's gas from outside, from
// inside and of another kind; out between the galaxies, and four reaches off a spiral; named only, likewise)
const SKY = ['heartward', 'heart', 'region-edge', 'region-in', 'region-other', 'between', 'galaxy-near'];
// (and the light's, poses.js's LIGHT_POSES: a fandom's star's nearest world and its farthest, a generated system's inner
// and outer world, a rogue in the Core's sector and one past the rim, and the Wanderer; named only, likewise)
const LIGHT = ['marvel', 'travel', 'travel-day', 'inner-world', 'outer-world', 'rogue-core', 'rogue-rim', 'wanderer', 'vesper', 'chorus', 'schism'];
// (and the night side's, poses.js's NIGHT_POSES: a fandom's world and a generated one from their dark sides; named only, likewise)
const NIGHT = ['middleearth-night', 'inner-night'];
// (and the home stations', poses.js's HOME_STATION_POSES: each of the other five parked at as `station` is; named only, likewise)
const HOME = ['station-experience', 'station-projects', 'station-resume', 'station-contact', 'station-terminal'];
// (and one rock in the frame, scripts/lib/rock-views.mjs: the `belt` pose held, its field stopped, the eye put by one
// chosen rock; named only, likewise)
const ROCKS = Object.keys(ROCK_VIEWS);
const TIERS = ['high', 'mid', 'low'];

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const key = argv[i].slice(2);
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[key] = true;
  else args[key] = argv[++i];
}
const list = (s) => (typeof s === 'string' ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);
const tiers = !args.quality || args.quality === 'all' ? TIERS : list(args.quality);
const poses = list(args.poses).length ? list(args.poses) : POSES;
const FRAMES = Math.max(3, Number(args.frames) || 20);
const DPR = Number(args.dpr) > 0 ? Number(args.dpr) : 1;
// (--size 1440x900: the page's size in CSS pixels, 1280 × 720 by default)
const [W, H] = String(args.size ?? '1280x720').split('x').map(Number);
// (--touch: the page with a touch screen, as a tablet played by touch is: its touch controls and their open part)
const TOUCH = Boolean(args.touch);
const LEVEL = args.level === undefined ? null : Math.max(0, Math.floor(Number(args.level)));
// (the hand-made worlds' clock a pose is held at, seconds on the shared clock: none, where each world was laid)
const AT = args.at === undefined || args.at === 'none' ? null : Number(args.at);
if (AT !== null && !Number.isFinite(AT)) throw new Error(`--at ${args.at}: seconds on the shared clock, or none`);
for (const t of tiers) if (!TIERS.includes(t)) throw new Error(`no tier ${t} (high, mid, low or all)`);
for (const p of poses) if (![POSES, ENDLESS, NEBULA_POSES, FIRST, SKY, LIGHT, NIGHT, HOME, ROCKS].some((l) => l.includes(p))) throw new Error(`no pose ${p} (${[...POSES, ...ENDLESS, ...NEBULA_POSES, ...FIRST, ...SKY, ...LIGHT, ...NIGHT, ...HOME, ...ROCKS].join(', ')})`);
const outFor = (tier) => (args.baseline ? join(ROOT, 'lab/universe/baseline', tier) : args.out && tiers.length === 1 ? resolve(ROOT, args.out) : join(ROOT, 'lab/universe', tier));

// ── the server: the dev server, as autopilot-check.mjs starts its preview ──
const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let down = null;
  server.on('exit', (code) => (down ??= `vite exited with ${code}`));
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (down || Date.now() - up > 60000) {
      server.kill();
      throw new Error(down ?? 'the dev server never answered');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

// The canvas inspector's pixel metrics (.claude/skills/threejs-qa-release/
// scripts/inspect-threejs-canvas.mjs, computePixelMetrics: it measures a live
// page and doesn't export them, so the same sums are here, on the shot's
// pixels): a coarse luminance grid, colour buckets of 4 bits a channel.
function pixelMetrics({ data, width, height }) {
  const stepX = Math.max(1, Math.floor(width / 160));
  const stepY = Math.max(1, Math.floor(height / 90));
  const cols = Math.floor(width / stepX);
  const rows = Math.floor(height / stepY);
  const lum = new Float64Array(cols * rows);
  const buckets = new Map();
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const o = (gy * stepY * width + gx * stepX) * 4;
      const [r, g, b] = [data[o], data[o + 1], data[o + 2]];
      lum[gy * cols + gx] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
  }
  const n = cols * rows;
  const sorted = Array.from(lum).sort((a, b) => a - b);
  const r1 = (v, d) => Number(v.toFixed(d));
  let entropy = 0;
  let dominant = 0;
  for (const c of buckets.values()) {
    entropy -= (c / n) * Math.log2(c / n);
    dominant = Math.max(dominant, c);
  }
  let edges = 0;
  let checked = 0;
  for (let gy = 0; gy < rows - 1; gy++) {
    for (let gx = 0; gx < cols - 1; gx++) {
      const i = gy * cols + gx;
      if (Math.max(Math.abs(lum[i] - lum[i + 1]), Math.abs(lum[i] - lum[i + cols])) > 12) edges++;
      checked++;
    }
  }
  const p5 = sorted[Math.floor(n * 0.05)];
  const p95 = sorted[Math.floor(n * 0.95)];
  return {
    colorBuckets: buckets.size,
    colorEntropyBits: r1(entropy, 2),
    edgeDensity: r1(edges / checked, 3),
    luminance: { mean: r1(sorted.reduce((s, v) => s + v, 0) / n, 1), p5: r1(p5, 1), p95: r1(p95, 1), contrast: r1(p95 - p5, 1) },
    dominantColorShare: r1(dominant / n, 3),
  };
}

const exe = args.chromium ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};

for (const tier of tiers) {
  const out = outFor(tier);
  await mkdir(out, { recursive: true });
  const report = { tier, viewport: [W, H], dpr: DPR, level: LEVEL, poses: {} };
  // a landing can't be flown back from in a script (the take-off is a
  // scene of its own): each pose gets a fresh page, the same start
  for (const name of poses) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: TOUCH });
    await ctx.addInitScript(([q, near]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-ship', '"falcon"');
      window.__tpKeepFrames = true;
      if (near === 'off') window.localStorage.setItem('tp-near', 'off');
    }, [tier, args.near]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    const t0 = Date.now();
    try {
      await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
      // and its box drawn: the hook (runtime/useWorld) marks it data-gl="on"
      // at its own first frame, and until then the runtime holds the canvas at
      // opacity 0 behind the loading veil (runtime.css's data-fresh). The scene is made (and the pose
      // draws) a minute or more before that in software, so the shot taken
      // then was a clear canvas over a white page: one colour, at every pose.
      await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(2000);
      await page.evaluate(([n, t]) => window.__universe().pose(n, t === null ? undefined : { t }), [ROCK_VIEWS[name] ? 'belt' : name, AT]);
      if (ROCK_VIEWS[name]) {
        await page.addScriptTag({ content: rockViewScript() });
        await page.evaluate((v) => window.__rockView(v), ROCK_VIEWS[name]);
      }
      // (a planet pose: its near maps given a moment to land, unless they're off)
      if (args.near !== 'off') await page.waitForFunction(() => (window.__universe().near ?? []).length > 0, null, { timeout: 15000, polling: 250 }).catch(() => {});
      // (a generated planet's or moon's map from orbit, baked in a worker: every one asked for
      // in, and worn whole, not halfway through its fade; a tree without them has nothing to wait on)
      await page
        .waitForFunction(() => (window.__universeDebug?.landing?.pending?.() ?? 0) === 0 && (window.__universeDebug?.landing?.settled?.() ?? true), null, { timeout: 120000, polling: 250 })
        .catch(() => console.warn(`warn ${tier} ${name}: the orbit maps were still coming after 120 s; measured as they were`));
      // (the pace held at a step, twice: it may step on while the first frames are drawn)
      if (LEVEL !== null) {
        for (let i = 0; i < 2; i++) {
          await page.evaluate((l) => {
            window.__RUNTIME__?.quality?.setLevel?.(l);
            window.__RUNTIME__?.current?.world?.lowerQuality?.(l);
          }, LEVEL);
          await page.evaluate(() => window.__universe().frames(2));
        }
      }
      // the grain moves frame to frame; the shots and their metrics shouldn't (post.js: checkpoint 1)
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      // (a hunter held in the guns' lock, so the bracket is in the picture: a pose clears the lock)
      let lock = null;
      if (args.lock) {
        await page.addScriptTag({ content: pageScript() });
        const ship = await page.evaluate(() => window.__universeDebug.state.ship);
        lock = await page.evaluate((at) => window.__fp.forceLock(at), lockSpot(ship));
        await page.evaluate(() => window.__universe().frames(2));
      }
      const numbers = await page.evaluate(async ([n, wantDraws]) => {
        const { renderer } = window.__universeDebug;
        // (--draws: each draw of the counted frame, by its object's path, so two trees' lists can be set side by side)
        const draws = wantDraws ? new Map() : null;
        const plain = renderer.renderBufferDirect;
        if (draws)
          renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
            const path = [];
            for (let o = object; o && path.length < 6; o = o.parent) path.unshift(o.name || o.type);
            const key = `${path.join(' / ')} · ${material.type}`;
            const index = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
            const had = draws.get(key) ?? { calls: 0, triangles: 0 };
            had.calls += 1;
            had.triangles += Math.round((index / 3) * (object.isInstancedMesh ? object.count : 1));
            draws.set(key, had);
            return plain.apply(this, arguments);
          };
        const u = window.__universe();
        // one whole frame's count, every pass in it (the renderer otherwise resets at each render())
        // (a frame the scene didn't draw, resting or between passes, counts nothing: up to eight
        // frames, till one draws, so a pose's 0 is never a measure)
        const auto = renderer.info.autoReset;
        renderer.info.autoReset = false;
        let calls = 0;
        let triangles = 0;
        for (let i = 0; i < 8 && calls === 0; i++) {
          renderer.info.reset();
          draws?.clear();
          await u.frames(1);
          ({ calls, triangles } = renderer.info.render);
        }
        renderer.info.autoReset = auto;
        if (draws) renderer.renderBufferDirect = plain;
        // twenty frames (or --frames), each one drawn (held still, the scene would otherwise rest)
        const times = [];
        for (let i = 0; i < n; i++) {
          const t = performance.now();
          await u.frames(1);
          times.push(performance.now() - t);
        }
        const sorted = [...times].sort((a, b) => a - b);
        const r1 = (v) => Number(v.toFixed(1));
        // (the arrival's crossing, arrival/firstMinute.js: a held pose ends it, so none should be flying now)
        const crossing = window.__universeDebug.first?.lane?.() ?? null;
        // the ship's box on screen (scene.js's DEV hook, where it has one)
        const shipPx = u.shipPx?.() ?? null;
        // (how sharp the scene was drawn, and post.js's finish: brought up or not, its samples)
        const post = window.__universeDebug.post;
        const drawn = { canvas: renderer.getPixelRatio(), scene: post ? Number(post.ratio.toFixed(3)) : null, finish: post?.finish ?? null };
        return { calls, triangles, ...(draws ? { draws: Object.fromEntries([...draws].sort()) } : {}), shipPx, drawn, crossing, frameMs: r1(times.reduce((s, v) => s + v, 0) / times.length), frameMsMedian: r1(sorted[Math.floor(n / 2)]), memory: { ...renderer.info.memory } };
      }, [FRAMES, Boolean(args.draws)]);
      // the picture alone: the page's bar, panel and HUD hidden (they'd be
      // half the shot, and in its metrics), the map's own canvas (the
      // renderer's, not the biggest on the page)
      const seen = await page.evaluate(() => {
        const canvas = window.__universeDebug.renderer.domElement;
        canvas.setAttribute('data-measured', '');
        const style = document.createElement('style');
        style.textContent = 'body * { visibility: hidden !important; } canvas[data-measured] { visibility: visible !important; }';
        document.head.append(style);
        let opacity = 1;
        for (let e = canvas; e; e = e.parentElement) opacity *= Number(window.getComputedStyle(e).opacity);
        return { inPage: canvas.isConnected, drawn: canvas.matches("[data-gl='on'] > canvas"), opacity };
      });
      // (loudly, so a change to how the map mounts can't blank the shots unseen again)
      if (!seen.inPage || !seen.drawn || seen.opacity < 0.99) throw new Error(`the map's canvas isn't the one on screen (${JSON.stringify(seen)})`);
      await page.evaluate(() => window.__universe().frames(2));
      if (lock?.id !== undefined) {
        if (!(await page.evaluate((id) => window.__fp.lockHeld(id), lock.id))) throw new Error(`the lock on ${lock.id} wasn't held`);
        lock.held = true;
      }
      const png = await page.screenshot({ type: 'png', timeout: 180000 });
      let marks = null;
      let hud = null;
      if (args.lock) {
        marks = await page.evaluate(() => window.__fp.overlay());
        hud = await page.evaluate(() => {
          const s = window.__universeDebug.state;
          const at = s.lockTarget?.at;
          const said = (c) => document.querySelector(c)?.textContent ?? null;
          // (the radar's picture: its pixels drawn at all)
          const cv = document.querySelector('.fc-radar');
          let radarPx = 0;
          if (cv) {
            const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
            for (let i = 3; i < data.length; i += 4) if (data[i] >= 8) radarPx++;
          }
          return { lockDist: said('.universe-lock-dist'), lockUnits: at && s.ship ? Math.hypot(at.x - s.ship.x, at.y - s.ship.y, at.z - s.ship.z) : null, lockName: said('.universe-lock-name'), cardName: said('.fc-target-name'), speed: said('.fc-speed-n'), clusterOn: Boolean(document.querySelector('.fc')?.hasAttribute('data-on')), radarPx };
        });
        await page.evaluate(() => {
          const style = document.createElement('style');
          style.textContent = '.universe-hud, .universe-hud * { visibility: visible !important; }';
          document.head.append(style);
        });
        const hudPng = await page.screenshot({ type: 'png', timeout: 180000 });
        await writeFile(join(out, `${name}.hud.webp`), await sharp(hudPng).webp({ quality: 88 }).toBuffer());
      }
      const raw = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const metrics = pixelMetrics({ data: raw.data, width: raw.info.width, height: raw.info.height });
      await writeFile(join(out, `${name}.webp`), await sharp(png).webp({ quality: 88 }).toBuffer());
      // (the home stations' occlusion bakes done by now, stationFinish.js's: how many corners, how long each took)
      const stationAO = await page.evaluate(() => globalThis.__stationAO ?? []);
      report.poses[name] = { ...numbers, metrics, stationAO, ...(args.lock ? { lock, overlay: marks, hud } : {}), errors: [...new Set(errors)].slice(0, 5) };
      if (metrics.dominantColorShare > 0.98) fail(`${tier} ${name}: the canvas is blank (${metrics.dominantColorShare} one colour)`);
      // (what a pose measures mustn't hang on how long the page took to draw: the arrival's crossing ends as it's held)
      if (numbers.crossing !== null) fail(`${tier} ${name}: the arrival's crossing (group ${numbers.crossing}) still flies at the held pose`);
      // (the bracket's distance in the map's units: only where the lock's held and its bracket is drawn)
      if (lock?.held && marks?.some((m) => m.c === 'universe-lock' && m.on) && hud.lockUnits !== null) {
        if (!/^\d+(\.\d)?$/.test(hud.lockDist ?? '') || Math.abs(Number(hud.lockDist) - hud.lockUnits) > 1) fail(`${tier} ${name}: the lock says ${hud.lockDist}, ${hud.lockUnits.toFixed(1)} units off`);
        // (and the cluster's parts, on the universe map too: the target's card names the lock, the speed reads, the radar's drawn)
        if (hud.cardName !== hud.lockName) fail(`${tier} ${name}: the target's card says ${hud.cardName}, the lock ${hud.lockName}`);
        // (written, not the markup's own SPD 0: the cluster's on only once the writer has been at it)
        if (!hud.clusterOn || !/^SPD \d+$/.test(hud.speed ?? '')) fail(`${tier} ${name}: the speed reads ${hud.speed}${hud.clusterOn ? '' : ', the cluster off'}`);
        if (hud.radarPx < 300) fail(`${tier} ${name}: the radar has ${hud.radarPx} pixels drawn`);
      }
      console.log(`ok   ${tier.padEnd(4)} ${name.padEnd(20)} calls ${String(numbers.calls).padStart(4)}  tris ${String(numbers.triangles).padStart(8)}  ${String(numbers.frameMs).padStart(6)} ms  entropy ${metrics.colorEntropyBits}  edges ${metrics.edgeDensity}  contrast ${metrics.luminance.contrast}${numbers.shipPx ? `  ship ${numbers.shipPx.w} × ${numbers.shipPx.h} px` : ''}${args.lock ? `  lock ${lock?.held ? 'held' : lock?.skipped ?? 'none'}` : ''}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    } catch (e) {
      report.poses[name] = { error: String(e.message ?? e).split('\n')[0], errors: [...new Set(errors)].slice(0, 5) };
      fail(`${tier} ${name}: ${report.poses[name].error}`);
    }
    await ctx.close();
  }
  await writeFile(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`wrote ${out}.json`);
}

await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
