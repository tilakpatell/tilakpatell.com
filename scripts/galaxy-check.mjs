/* global window, requestAnimationFrame */
// A browser check of the galaxy (/galaxy) and its worlds (/galaxy/:id/surface):
// for each system or world it loads the page fresh, waits for the scene, lets
// it run, and reports one frame's renderer counts (draw calls, triangles,
// geometries, textures, programs) and the frame times over a few seconds,
// with a screenshot. With the dev server up (npx vite --port 5188) and
// Chromium where Playwright keeps it:
//   OUT=/tmp/shots node scripts/galaxy-check.mjs space endor,coruscant
//   OUT=/tmp/shots node scripts/galaxy-check.mjs surface tatooine,hoth
//   OUT=/tmp/shots node scripts/galaxy-check.mjs surface tatooine@jabba (a district: ?district=jabba)
//   QUALITY=mid … (the device tier: ?quality=), SHIP=falcon …, SEAT=cockpit … (the
//     cockpit view, the game's cockpit for the X-wing and the Falcon: galaxy/cabs.js), JSON=1 …
//   VIEW=640x360 … (the page's size)
//   OATH='{"since":1,"war":"gcw","oaths":{"gcw":{"side":"rebel","sworn":1}}}' … (sworn, at the held clock's campaign)
//   ANGLE=d3d11 … (draw on the graphics chip, not in software)
//   GPU=webgpu … (or webgl: the runtime's ?gpu= override, for a 'nodes' world; each
//     result says the backend that drew it: webgl, nodes-webgl or webgpu, and
//     the shot's name says which was asked)
//   PHASE_WAIT=900000 … (ms for the world to come up: a level pack in software GL takes minutes)
//   DIAG=1 … (each of the scene's top groups' share of the calls, hidden in turn)
//   DISTRICT=<id> … surface: the world's district (?district=) instead of its main map
//   SHOT_WAIT=600000 … (ms for the screenshot: a whole level's frame in software GL can take a minute)
//   PROFILE=60 … (lane X2: the main thread's CPU profile over that many
//     seconds of play, after the counts: a surface's camera turning; <name>.cpuprofile for
//     DevTools and <name>.profile.json, its time by module and function per
//     frame, scripts/cpu-profile.mjs)
//   BUDGET=1 … (or BUDGET=path/to/baseline.json): each world held to its
//     quality level's row of the budget table (src/lib/budgets.js, the
//     quality modes design: docs/superpowers/specs/2026-10-07-quality-modes-
//     design.md §2), against that level's baseline, lab/baseline/surface-
//     <QUALITY>.json: draw calls and triangles no more than the baseline's
//     +10% and never over the row's ceiling, its models (every .glb, .ktx2
//     and .bin it fetched) no more than the row's megabytes, or the bucket
//     row's where the public bucket served any (galaxy-budget.mjs's
//     BUCKET_MB); a line per world, and exit
//     1 on a breach (BUDGET_SCALE=0.5 tightens it, to see it fail; BUDGET_REPORT=1
//     says each line and fails nothing: CI's software GL, where the node
//     renderer's whole frame is not the laptop's).
//     QUALITY=ultra has no triangle ceiling: its triangles are reported, and
//     it is held to the draw calls and the megabytes, and, drawn on a real
//     graphics chip (ANGLE=d3d11 or metal), to a frame p95 of 16.7 ms at
//     1440p (the viewport grows to 2560×1440 for it). In software GL the
//     ultra frame times are only reported. A world already over its row as
//     main stands (galaxy-budget.mjs KNOWN_OVER: none since 2026-12-06) is held to its own
//     baseline +10% instead, and the line says so, until it's trimmed.
//   A baseline is this script's own JSON (JSON=1) for the level, kept as
//     lab/baseline/surface-<level>.json:
//       QUALITY=high JSON=1 OUT=/tmp/b node scripts/galaxy-check.mjs surface <all landable ids>
//       cp /tmp/b/surface-high.json lab/baseline/surface-high.json
//     (TODO, the owner's desktop: lab/baseline/surface-ultra.json, made with
//     ANGLE=d3d11 QUALITY=ultra, so the ultra run has calls to compare.)
//   --bytes (lane N4, a surface with a level pack): the line held to 20 Mbit/s
//     down, 20 ms (CDP Network.emulateNetworkConditions), and for each world:
//     the time to its first frame and to its level's boot slice (`walkable`:
//     the stream's bootDone; and on the line's own clock, when its bytes were
//     in, which a software GL's slow frames do not hold back), the level's bytes then and after the settle
//     (the stream's own count) and the page's bytes over the wire, held to
//     the quality level's bootMB and visitMB (src/lib/budgets.js); a line a
//     world, <out>/bytes-<quality>.json, and exit 1 past either.
// Headless Chromium draws in software (SwiftShader), slowly: the frame times
// only mean something compared with another run on the same machine, the
// counts mean the same anywhere. So that two runs see the same thing, the
// page's clock is held at one moment (the set pieces move by the wall
// clock) and its random numbers are seeded (where the ship starts), unless
// LIVE=1. The runtime's calibration is switched off (?calibrate=off), so every
// run draws at the sharpest step, as the baselines were made, instead of a
// software GL's walk down to the softest.
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { budget } from '../src/lib/budgets.js';
import { summarise } from './cpu-profile.mjs';
import { BUCKET_URL, MODEL_FILE, baselineOf, limitsFor, overBy, shotLevels } from './galaxy-budget.mjs';
import sharp from 'sharp';
import { noisy } from './lib/noise.mjs';

const [mode = 'space', list = 'tatooine'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const bytesRun = process.argv.includes('--bytes');
// _source: the GPU-first design's §4 N4 gate, "a throttled 20 Mbit/s line"
const LINE = { offline: false, latency: 20, downloadThroughput: (20e6 / 8) | 0, uploadThroughput: (5e6 / 8) | 0 };
const byteRows = [];
const out = process.env.OUT ?? '.';
const quality = process.env.QUALITY ?? 'high';
const ship = process.env.SHIP ?? 'xwing';
const seat = process.env.SEAT ?? null; // ('cockpit': the view from the pilot's seat, scene.js's SEAT_KEY)
const oath = process.env.OATH ?? null; // (allegiance.js's saved oath, as JSON: the side you land as)
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const settle = Number(process.env.WAIT ?? 9000);
const chrome = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'; // (CHROME, else the one Playwright keeps here: scripts/lib/chromium.mjs)
const angle = process.env.ANGLE ?? 'swiftshader'; // (d3d11, metal or vulkan: the machine's own graphics chip, for frame times that mean something)
const realGpu = angle !== 'swiftshader';
// (ultra's frame-time test is at 1440p, on a real graphics chip)
// (VIEW=640x360: a smaller page, for software GL in CI, where a frame
// through the node renderer's whole chain takes minutes at 720p; the counts
// are the scene's, not the page's)
const asked = /^(\d+)x(\d+)$/.exec(process.env.VIEW ?? '');
const viewport = asked ? { width: +asked[1], height: +asked[2] } : quality === 'ultra' && realGpu ? { width: 2560, height: 1440 } : { width: 1280, height: 720 };
mkdirSync(out, { recursive: true });

const gpu = process.env.GPU ?? null; // (webgpu or webgl: the runtime's override)
const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', `--use-angle=${angle}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(gpu === 'webgpu' ? ['--enable-unsafe-webgpu'] : [])] });
// The main thread's CPU profile over `seconds` of play (lane X2): sampled
// every 0.5 ms through the DevTools protocol, the frames counted by the
// page's own requestAnimationFrame, and summed by module and function
// (cpu-profile.mjs). The camera turns (the mouse dragged), so the LOD and the
// stream have something to do.
async function profileOf(page, seconds, file) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await page.evaluate(() => {
    window.__frames = 0;
    const tick = () => {
      window.__frames++;
      window.__RUNTIME__?.invalidate();
      if (window.__frames >= 0) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await cdp.send('Profiler.start');
  const t0 = Date.now();
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  for (let k = 0; Date.now() - t0 < seconds * 1000; k++) {
    await page.mouse.move(width / 2 + Math.sin(k / 6) * width * 0.3, height / 2, { steps: 4 });
    await page.waitForTimeout(250);
  }
  await page.mouse.up();
  const { profile } = await cdp.send('Profiler.stop');
  const frames = await page.evaluate(() => {
    const n = window.__frames;
    window.__frames = -Infinity;
    return n;
  });
  writeFileSync(`${file}.cpuprofile`, JSON.stringify(profile));
  const sum = { seconds, ...summarise(profile, { frames, top: 25 }) };
  writeFileSync(`${file}.profile.json`, JSON.stringify(sum, null, 2));
  console.log(`profile ${seconds} s, ${frames} frames, ${sum.ms} ms busy (${(sum.ms / Math.max(1, frames)).toFixed(1)} ms a frame); top modules:`);
  for (const m of sum.modules.slice(0, 10)) console.log(`  ${m.module.padEnd(60)} ${String(m.selfMs).padStart(9)} ms  ${m.perFrame.toFixed(2)} ms/frame`);
  return { frames, ms: sum.ms, file: `${file}.profile.json` };
}

const results = [];
for (const id of list.split(',')) {
  const ctx = await browser.newContext({ viewport });
  // (anything else a world throws is its failure alone, too)
  try {
    await ctx.addInitScript(({ ship: s, oath, seat: st }) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
      if (st) window.localStorage.setItem('tp:universe-seat', JSON.stringify(st));
      window.localStorage.setItem('tp-galaxy-panel', JSON.stringify('tucked'));
      window.sessionStorage.setItem('tp-galaxy-intro', '1');
      window.localStorage.setItem('tp-worlds', JSON.stringify('load')); // (the 3D, without the gate's asking: a software GL is slow, and that's the point)
      window.localStorage.setItem('tp-software', JSON.stringify('on')); // (past the Star Wars worlds' GPU gate, lib/fit: a software GL is the point here)
      // (free roam, without the battle menu: it opens once the landing is done, and a world slow
      // to come up, a level pack in software GL, was counted and shot as the menu, 22 calls)
      window.localStorage.setItem('tp-galaxy-mode-ask', JSON.stringify('never'));
      if (oath) window.localStorage.setItem('tp-gcw-side', oath);
    }, { ship, oath, seat });
    if (!process.env.LIVE) {
      await ctx.addInitScript(() => {
        let a = 0x2f6b9c1d;
        Math.random = () => {
          a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const held = Date.UTC(2026, 9, 5, 12);
        Date.now = () => held;
      });
    }
    const page = await ctx.newPage();
    // what its models weigh: every .glb, .ktx2 and .bin it fetched (a fresh
    // context: nothing cached), a level pack's maps and cells with its meshes
    // (lane D2), and whether the bucket served any of it (galaxy-budget.mjs's
    // bucket row)
    let glbBytes = 0;
    // (and whose scans it wears: the site's photo scans, or the game's roles.
    // A Star Wars world is on the game's (sites/index.js's default), so a cc0
    // fetch on a surface is a world that slipped back; SCANS=game fails it)
    let fromBucket = false;
    const scans = { cc0: 0, game: 0, cc0Paths: [] };
    page.on('requestfinished', async (req) => {
      // (the maps themselves: the dev server also serves the set's index.json as a module)
      if (/\/cc0\/galaxy\/.*\.(webp|ktx2|png|jpg|avif)(\?|$)/.test(req.url())) {
        scans.cc0++;
        // (which ones, so a world that slipped back says where)
        if (scans.cc0Paths.length < 8) scans.cc0Paths.push(new URL(req.url()).pathname);
      }
      else if (/\/textures\/galaxy\/bf2017\/.*\.(webp|ktx2|png|jpg|avif|hdr)(\?|$)/.test(req.url())) scans.game++;
      if (!MODEL_FILE.test(req.url())) return;
      if (BUCKET_URL.test(req.url())) fromBucket = true;
      const sizes = await req.sizes().catch(() => null);
      glbBytes += sizes?.responseBodySize ?? 0;
    });
    // (--bytes: the line throttled, and every byte over the wire counted)
    // (and each level-pack file's arrival on the line's own clock, so the time
    // its boot bytes were in is read apart from a software GL's slow frames)
    const wire = { bytes: 0, t0: null, urls: new Map(), level: [] };
    if (bytesRun) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', LINE);
      cdp.on('Network.requestWillBeSent', (e) => {
        wire.t0 ??= e.timestamp;
        wire.urls.set(e.requestId, e.request.url);
      });
      cdp.on('Network.loadingFinished', (e) => {
        wire.bytes += e.encodedDataLength ?? 0;
        if (/\/levels\//.test(wire.urls.get(e.requestId) ?? '')) wire.level.push({ t: e.timestamp - (wire.t0 ?? e.timestamp), bytes: e.encodedDataLength ?? 0 });
      });
    }
    // the line's time at which this many level bytes had arrived
    const wireAt = (bytes) => {
      let sum = 0;
      for (const f of [...wire.level].sort((a, b) => a.t - b.t)) if ((sum += f.bytes) >= bytes) return +f.t.toFixed(1);
      return null;
    };
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // (the console's errors, less what a sandbox or a software renderer always says: lib/noise.mjs)
    page.on('console', (m) => m.type() === 'error' && !noisy(m.text()) && errors.push(m.text()));
    const t0 = Date.now();
    // (`world@district`: a district of a world, its own pack, held to the row
    // alone; or DISTRICT=village for every world asked for)
    const [world, atDistrict] = id.split('@');
    const district = atDistrict ?? process.env.DISTRICT ?? null;
    const path = mode === 'surface' ? `/galaxy/${world}/surface${district ? `?district=${district}` : ''}` : `/galaxy/${world}`;
    // (the first load of a dev server compiles the app's whole static import graph before DOMContentLoaded, so
    // it takes the phase's wait, not the browser's 30 s: Coruscant's timed out at 30 s on two of three CI runs on
    // 17 Dec, a fresh server on a loaded runner, while Dagobah and Mustafar, lighter, passed)
    await page.goto(`${base}/?quality=${quality}&calibrate=off${gpu ? `&gpu=${gpu}` : ''}#${path}`, { waitUntil: 'domcontentloaded', timeout: Number(process.env.PHASE_WAIT ?? 180000) });
    const ready = mode === 'surface' ? () => Boolean(window.__surfaceScene?.renderer) : () => typeof window.__galaxy === 'function' && Boolean(window.__galaxy().system);
    try {
      await page.waitForFunction(ready, null, { timeout: Number(process.env.PHASE_WAIT ?? 180000) });
    } catch {
      results.push({ id, error: 'timed out waiting for the scene', errors });
      await ctx.close();
      continue;
    }
    const loaded = (Date.now() - t0) / 1000;
    // (--bytes: the time to the level's boot slice, and the bytes then)
    let boot = null;
    if (bytesRun && mode === 'surface') {
      const got = await page
        .waitForFunction(() => window.__surfaceScene?.level?.()?.stream?.bootDone && window.__surfaceScene.level().stream, null, { timeout: Number(process.env.BOOT_WAIT ?? 600000), polling: 250 })
        .then((h) => h.jsonValue())
        .catch(() => null);
      // (levelS: from the first level file's arrival to the boot's last, the
      // boot slice's own time on the line, apart from the page's code and the
      // world's other assets, which a development server sends unbundled)
      const firstLevel = wire.level.length ? Math.min(...wire.level.map((f) => f.t)) : null;
      const wireS = wireAt(got?.bytes * 0.98);
      boot = got ? { s: +((Date.now() - t0) / 1000).toFixed(1), wireS, levelS: wireS != null && firstLevel != null ? +(wireS - firstLevel).toFixed(1) : null, levelMB: +(got.bytes / 1e6).toFixed(2), wireMB: +(wire.bytes / 1e6).toFixed(2) } : { s: null, error: 'the boot slice never came in' };
    }
    // (on the surface, the floor's light baked first: the bake's passes are a
    // one-off, not a frame anyone plays; on the node renderer the sun casts
    // through its cascades and there is no floor to bake. A world with no ground, cloud-borne,
    // has none to wait for: it runs out the clock)
    if (mode === 'surface') await page.waitForFunction(() => Boolean(window.__surfaceScene.api?.ground?.stats?.baked || window.__surfaceScene.api?.cascaded), null, { timeout: Number(process.env.BAKE_WAIT ?? 150000), polling: 1000 }).catch(() => {});
    await page.waitForTimeout(settle);
    // (the world up before it's measured: a world is prepared out of sight,
    // every picture and shader sent a slice a frame behind its loading screen,
    // and only then shown, the runtime's status 'on'; in software GL that can
    // outlast the settle wait. Measured before, it drew nothing of itself, and
    // the gate fails it)
    const upAt = Date.now();
    await page
      .waitForFunction(() => !window.__RUNTIME__ || window.__RUNTIME__.status === 'on', null, { timeout: Number(process.env.DRAW_WAIT ?? 600000), polling: 2000 })
      .then(
        () => console.log(`${id.padEnd(10)} up in ${((Date.now() - upAt) / 1000).toFixed(0)} s after the settle`),
        () => errors.push(`the world never came up (runtime status not on) in ${((Date.now() - upAt) / 1000).toFixed(0)} s`),
      );
    // (and a game level's cells round you in: a district's pack, smaller than
    // its world's, can be measured before its first cells land otherwise)
    // (each wait from here says when it is done, so a job cut off by its
    // time limit still says how far its world got: Scarif's and Kamino's
    // on lane T2's runs said nothing after "up" for two and a half hours)
    const stage = (what, since) => console.log(`${id.padEnd(10)} ${what} in ${((Date.now() - since) / 1000).toFixed(0)} s`);
    const levelAt = Date.now();
    if (mode === 'surface')
      await page.waitForFunction(() => (window.__surfaceScene.level?.()?.progress ?? 1) >= 1, null, { timeout: Number(process.env.DRAW_WAIT ?? 600000), polling: 2000 }).then(
        () => stage('the level round you', levelAt),
        () => errors.push('the level never came in round you'),
      );
    // (a district is measured from where you stand once down, not from the
    // landing's watch: its ship held 320 m up by the held clock, the camera
    // sees the sky. You set down 8 m off the ship's right, facing the
    // district's landing heading, as the walk begins.)
    if (mode === 'surface' && district) {
      await page.evaluate(() => {
        const s = window.__surfaceScene;
        const yaw = s.landing?.yaw ?? 0;
        s.put(s.land[0] + Math.cos(yaw) * 8, s.land[1] - Math.sin(yaw) * 8);
        window.__RUNTIME__?.invalidate();
      });
      await page.waitForTimeout(Number(process.env.DOWN_WAIT ?? 8000));
    }
    // (and nothing held back: the frame guard leaves a draw out of the frame
    // till its shader has linked, and in software GL a level's hundreds of
    // materials take minutes, so measured sooner the frame drew the ground and
    // none of its huts, and counted their calls as none; frames asked for till
    // the guard holds nothing, window.__tpGuardPending, development's; where
    // the guard can be told to hold nothing at all, window.__tpGuardOff, lane
    // E4's, that is done before the count instead, and this waits on nothing)
    {
      const guardAt = Date.now();
      const until = guardAt + Number(process.env.GUARD_WAIT ?? 600000);
      while ((await page.evaluate(() => (window.__tpGuardOff ? 0 : (window.__RUNTIME__?.invalidate(), window.__tpGuardPending?.() ?? 0)))) && Date.now() < until) await page.waitForTimeout(1000);
      if (Date.now() >= until) errors.push('the frame guard still held draws back');
      else stage('the frame guard clear', guardAt);
    }
    // (in space, the ship put in one place, the same for every run: off the
    // planet on its sun side, facing it, stopped. The seeded randomness alone
    // can't hold it there: three.js draws on Math.random for every object's
    // id, so a change that makes more objects moves the ship.)
    if (mode === 'space' && !process.env.LIVE) {
      await page.waitForFunction(() => !window.__galaxy().jump, null, { timeout: 120000 }).catch(() => {});
      await page.evaluate(() => {
        const { state } = window.__galaxyDebug;
        const r = state.world?.body?.radius ?? 30;
        const sun = state.sys.suns[0].dir;
        const l = Math.hypot(sun[0], sun[2]) || 1;
        const [sx, sz] = [sun[0] / l, sun[2] / l];
        const d = r * 3.2 + 26;
        const pose = { x: sx * d, y: d * 0.12, z: sz * d, heading: Math.atan2(sx, sz), pitch: -Math.atan(0.12), bank: 0 };
        // (pin puts the camera straight behind it too: put there by hand, the camera would still be easing round to it, to a different view for every frame the software GL happened to draw)
        if (window.__galaxyDebug.pin) window.__galaxyDebug.pin(pose);
        else {
          state.auto = null;
          state.ship = { ...state.ship, ...pose, speed: 0, rate: 0, tipRate: 0, rollRate: 0 };
        }
      });
      await page.waitForTimeout(2500);
    }
    // (the whole world in the count: the frame guard, lib/three/frameGuard,
    // readies about a shader a frame, and in software GL a frame takes seconds,
    // so a level pack's hundreds of materials were still held back when the
    // frame was counted and its draws left out. Held back no longer, and three
    // frames drawn, compiling all of it, before the frames that are counted:
    // lane E4's, PR #911)
    // (FRAME_WAIT, 40 minutes a phase: the warm-up's three frames, then the
    // counted ones; a world whose frames never come fails on its own line
    // instead of holding the job till its limit)
    const frameWait = Number(process.env.FRAME_WAIT ?? 2400000);
    const within = async (what, since, p) => {
      let timer = null;
      try {
        return await Promise.race([p, new Promise((_, no) => (timer = setTimeout(() => no(new Error(`${what} did not come in ${((Date.now() - since) / 1000).toFixed(0)} s`)), frameWait)))]);
      } finally {
        clearTimeout(timer);
      }
    };
    const warmAt = Date.now();
    await within('the three warm-up frames', warmAt, page.evaluate(
      () =>
        new Promise((done) => {
          window.__tpGuardOff?.();
          let n = 0;
          const tick = () => {
            window.__RUNTIME__?.invalidate();
            if (++n < 3) requestAnimationFrame(tick);
            else done();
          };
          requestAnimationFrame(tick);
        }),
    ));
    stage('the three warm-up frames', warmAt);
    // one whole frame's counts (every pass), and the frame times over 4 s
    const countAt = Date.now();
    const stats = await within('the counted frames', countAt, page.evaluate(
      (surface) =>
        new Promise((done) => {
          const renderer = surface ? window.__surfaceScene.renderer : window.__galaxyDebug.renderer;
          const info = renderer.info;
          const wasAuto = info.autoReset;
          info.autoReset = false;
          const times = [];
          let frame = null;
          let last = performance.now();
          const t0 = last;
          window.__RUNTIME__?.invalidate();
          // (a frame asked for every tick, and three ticks at least, whatever a
          // software GL's frame takes: the runtime draws only when something
          // changes, and with the clock held a still world isn't drawn again)
          const tick = (now) => {
            window.__RUNTIME__?.invalidate();
            times.push(now - last);
            last = now;
            // (the frame's draws: the node renderer's info.render.calls is its
            // render passes since the page began, never reset, and its draws
            // are drawCalls; the classic renderer's calls are its draws)
            frame = { calls: info.render.drawCalls ?? info.render.calls, triangles: info.render.triangles, points: info.render.points, lines: info.render.lines };
            info.reset();
            if (now - t0 < 4000 || times.length < 3) requestAnimationFrame(tick);
            else {
              info.autoReset = wasAuto;
              times.sort((a, b) => a - b);
              const pick = (q) => +times[Math.min(times.length - 1, Math.floor(q * times.length))].toFixed(1);
              done({
                ...frame,
                geometries: info.memory.geometries,
                textures: info.memory.textures,
                programs: info.programs?.length ?? null,
                frames: times.length,
                p50: pick(0.5),
                p95: pick(0.95),
                ratio: renderer.getPixelRatio(),
                backend: renderer.isWebGPURenderer ? (renderer.backend?.isWebGPUBackend ? 'webgpu' : 'nodes-webgl') : 'webgl',
                // (the ground war's update, smoothed: ground/groundScene.js's ms)
                ground: surface && window.__surfaceScene?.groundWar ? +window.__surfaceScene.groundWar.ms.toFixed(2) : null,
                // (a level world's collision: surface/level/levelPhysics.js's stats, when it has an engine)
                level: surface && typeof window.__surfaceScene?.level === 'function' ? window.__surfaceScene.level() : null,
                physics: surface && typeof window.__surfaceScene?.physics === 'function' ? ((p) => (p ? { ...p, dropped: p.dropped?.length ?? 0 } : null))(window.__surfaceScene.physics()) : null,
              });
            }
          };
          requestAnimationFrame(tick);
        }),
      mode === 'surface',
    ));
    stage(`${stats.frames} counted frames`, countAt);
    // (DIAG=1: what each of the scene's top groups costs, by drawing a frame
    // with it hidden: the calls and triangles it takes, largest first)
    if (process.env.DIAG && mode === 'surface') {
      const parts = await page.evaluate(async () => {
        const { scene, renderer } = window.__surfaceScene;
        const info = renderer.info;
        // (one frame's draws, as the count above takes them: reset on a tick
        // and read on the next. Reset and then read two ticks on, the node
        // renderer's counts were two frames', "all 621" beside "calls 312")
        const frame = () =>
          new Promise((r) => {
            window.__RUNTIME__?.invalidate();
            info.autoReset = false;
            requestAnimationFrame(() => {
              info.reset();
              window.__RUNTIME__?.invalidate();
              requestAnimationFrame(() => r({ calls: info.render.drawCalls ?? info.render.calls, tris: info.render.triangles }));
            });
          });
        const all = await frame();
        const out = [];
        for (const [i, c] of scene.children.entries()) {
          // (a light hidden is every lit shader made again, not a share of the draws)
          if (!c.visible || c.isLight) continue;
          c.visible = false;
          const f = await frame();
          c.visible = true;
          out.push({ name: `${c.name || c.type}#${i}`, calls: all.calls - f.calls, tris: all.tris - f.tris });
        }
        info.autoReset = true;
        return { all, out: out.filter((o) => o.calls > 0).sort((a, b) => b.calls - a.calls) };
      });
      console.log(`${''.padEnd(10)} diag all ${parts.all.calls} calls: ${parts.out.map((o) => `${o.name} ${o.calls} (${Math.round(o.tris / 1000)}k)`).join(', ')}`);
    }
    const name = `${mode}-${id}-${quality}${gpu ? `-${gpu}` : ''}`;
    // (SHOT_WAIT: a frame of a whole level in software GL can take a minute.
    // A shot that never comes is this world's failure on its own line, not the
    // end of the run: the other worlds go on)
    const shotAt = Date.now();
    await page.screenshot({ path: `${out}/${name}.png`, timeout: Number(process.env.SHOT_WAIT ?? 120000) }).then(
      async () => {
        console.log(`${id.padEnd(10)} shot in ${((Date.now() - shotAt) / 1000).toFixed(1)} s`);
        // (how bright it came out, galaxy-budget.mjs's shotLevels: the log is
        // all of a CI job's picture the cloud can read)
        const raw = await sharp(`${out}/${name}.png`).raw().toBuffer({ resolveWithObject: true }).catch(() => null);
        const lv = raw && shotLevels(raw.data, raw.info.channels);
        if (lv) console.log(`${''.padEnd(10)} shot mean ${lv.mean.map((v) => v.toFixed(3)).join(' ')}  white ${(lv.white * 100).toFixed(1)} %`);
      },
      (e) => errors.push(`the screenshot did not come in ${((Date.now() - shotAt) / 1000).toFixed(0)} s: ${String(e?.message ?? e).split('\n')[0]}`),
    );
    const profile = process.env.PROFILE ? await profileOf(page, Number(process.env.PROFILE), `${out}/${name}`) : null;
    if (bytesRun && mode === 'surface') {
      const after = stats.level?.stream ?? null;
      const row = budget(quality);
      const r = { id, quality, firstFrameS: +loaded.toFixed(1), boot, visitMB: after ? +(after.bytes / 1e6).toFixed(2) : null, paused: after?.paused ?? null, phase: after?.phase ?? null, coarse: stats.level?.coarse ?? null, wireMB: +(wire.bytes / 1e6).toFixed(2), bootMB: row.bootMB, visitCapMB: row.visitMB, _source: `scripts/galaxy-check.mjs --bytes: ${quality}, a ${LINE.downloadThroughput * 8e-6} Mbit/s line at ${LINE.latency} ms (CDP), ${angle}, the clock held; level bytes are the stream's own count (levelStream.js status())` };
      const over = [boot?.levelMB > row.bootMB && 'boot', r.visitMB > row.visitMB && 'visit', !boot?.s && 'never walkable'].filter(Boolean);
      r.pass = !over.length;
      byteRows.push(r);
      console.log(`bytes  ${id.padEnd(10)} first frame ${r.firstFrameS} s  walkable ${boot?.s ?? '–'} s (on the line ${boot?.wireS ?? '–'} s, the level's own ${boot?.levelS ?? '–'} s)  boot ${boot?.levelMB ?? '–'}/${row.bootMB} MB  visit ${r.visitMB ?? '–'}/${row.visitMB} MB  wire ${r.wireMB} MB  ${over.length ? `FAIL (${over.join(', ')})` : 'pass'}`);
      if (over.length) process.exitCode = 1;
    }
    results.push({ id, district, loaded: +loaded.toFixed(1), ...stats, glbMB: +(glbBytes / 1e6).toFixed(1), fromBucket, scans, ...(profile && { profile }), errors: errors.slice(0, 5) });
    console.log(`${id.padEnd(10)} calls ${String(stats.calls).padStart(4)}  tris ${String(stats.triangles).padStart(7)}  geo ${String(stats.geometries).padStart(4)}  tex ${String(stats.textures).padStart(3)}  prog ${String(stats.programs).padStart(3)}  frame p50 ${stats.p50} p95 ${stats.p95} ms${stats.ground != null ? `  ground ${stats.ground} ms` : ''}  load ${loaded.toFixed(1)} s${errors.length ? `  errors ${errors.length}` : ''}${mode === 'surface' ? `  scans cc0 ${scans.cc0} game ${scans.game}` : ''}`);
    // (said now, not only at the end: a job cut off by its time limit never reaches the end)
    for (const e of errors.slice(0, 5)) console.log(`${''.padEnd(10)} error ${e.split('\n')[0].slice(0, 300)}`);
    if (stats.level) {
      const l = stats.level;
      // (its maps: loaded of asked, and the ones not had with why the first
      // failed, levelGltf.js's counts: a level drawn white or grey says why here)
      const m = l.maps;
      const maps = m ? `  maps ${m.loaded}/${m.asked}${m.failed ? `  failed ${m.failed} (${m.why ?? '?'})` : ''}` : '';
      console.log(`${''.padEnd(10)} level calls ${l.calls}  tris ${l.tris}  instances ${l.instances}  lights ${l.lights ?? 0}  probe ${l.probe ?? '–'}${maps}${l.skipped ? `  skipped ${l.skipped} files` : ''}`);
    }
    if (mode === 'surface' && process.env.SCANS === 'game' && scans.cc0) {
      console.log(`scans  ${id.padEnd(10)} FAIL: ${scans.cc0} of the site's own scans fetched; a Star Wars world wears the game's: ${scans.cc0Paths.join(' ')}`);
      process.exitCode = 1;
    }
    if (stats.physics) {
      const p = stats.physics;
      if (p.site) console.log(`${''.padEnd(10)} physics (the site's, sitePhysics.js) cells ${p.cells}  heightfields ${p.heightfields}  solids ${p.solids}  floors ${p.floors}`);
      else console.log(`${''.padEnd(10)} physics cells ${p.cells}  bodies ${p.bodies}  colliders ${p.colliders}  shapes ${p.uniqueShapes}  trimesh tris ${p.triangles}  heightfields ${p.heightfields}  dropped ${p.dropped}  step ${(+p.stepMs || 0).toFixed(2)} ms`);
    }
  } catch (e) {
    console.log(`${id.padEnd(10)} FAIL: ${String(e?.message ?? e).split('\n')[0]}`);
    results.push({ id, error: String(e?.message ?? e).split('\n')[0], errors: [] });
  }
  await ctx.close().catch(() => {});
}
await browser.close();
if (process.env.JSON) writeFileSync(`${out}/${mode}-${quality}.json`, JSON.stringify(results, null, 2));
if (bytesRun) writeFileSync(`${out}/bytes-${quality}.json`, `${JSON.stringify(byteRows, null, 2)}\n`);
const bad = results.filter((r) => r.error || r.errors?.length);
for (const r of bad) console.log('problem', r.id, r.error ?? '', r.errors);
if (process.env.BUDGET) {
  const file = process.env.BUDGET === '1' ? `lab/baseline/${mode}-${quality}.json` : process.env.BUDGET;
  // (no baseline for the level yet, ultra's until the owner's desktop makes one: the row's ceilings alone)
  const base = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  if (!base.length) console.log(`budget: no baseline at ${file}; holding to the ${quality} row alone`);
  const row = budget(quality);
  const k = Number(process.env.BUDGET_SCALE ?? 1);
  for (const r of results) {
    if (r.error) continue;
    const l = limitsFor({ id: r.id, quality, row, base: baselineOf(base, r.id, r.district), scale: k, realGpu, bucket: r.fromBucket });
    const over = overBy(r, l);
    const say = (v) => (v === Infinity ? '–' : Math.round(v));
    console.log(`budget ${r.id.padEnd(10)} calls ${r.calls}/${say(l.calls)}  tris ${r.triangles}/${say(l.tris)}  models ${r.glbMB}/${l.mb} MB${l.bucket ? ' (from the bucket)' : ''}${quality === 'ultra' ? `  p95 ${r.p95}/${realGpu ? l.frame.toFixed(1) : 'reported'} ms` : ''}  ${over.length ? `FAIL (${over.join(', ')})` : 'pass'}${l.known ? `  (known over the row, held to its baseline: ${l.known})` : ''}`);
    if (over.length && !process.env.BUDGET_REPORT) process.exitCode = 1;
  }
}
if (bad.length) process.exitCode = 1;
