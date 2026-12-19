/* global window, document */
// The way into a generated planet, shot in the real game on this machine's graphics card: the map's dive
// (landing/sceneLanding.js, reentry.js's burn and cloud), then the planet flight's arrival on its own page
// (src/components/expanse/flight/arrive/), as a visitor flies it. For the before and after sets of the entry.
//
// Two ways:
//   shots (the default): the page's clock held and stepped a 60th of a second a frame, so each picture is of
//     the moment it names however long a 4K screenshot takes. Moments are read from the show itself
//     (entry.js's descentFx): the burn starting, the burn at its peak, the cloud at its thickest, the hold
//     in the cloud, the white-out, then the flight's first frame and its arrival every ARRIVE_EVERY seconds
//     till it lands. Each picture has a 100% crop (1280 × 720 round the ship, unscaled) and a .json of the moment.
//   --timing: the clock left alone, every frame's length recorded from the first glow to the landing
//     (or MOST seconds), written as <tag>-timing.json: the longest frame, the 99th percentile, the frames
//     over 33 ms and over 50 ms, each with the moment it came at.
//
// With the dev server up (npx vite --port 5211 --strictPort --host 127.0.0.1):
//   node scripts/ships/entry-before.mjs --out C:/houdini-ships/entry/before --ship xwing --quality ultra
//     [--size 3840x2160] [--tag before] [--speed 5.5] [--body <id>] [--time 2026-12-15T08:50:00Z] [--timing]
//
// Opening the page on the graphics card (Playwright's Chromium through ANGLE on Direct3D 11) and the held
// clock are taken from the explosions builder's scripts/ships/blast-page.mjs (branch
// claude/ships-explosions-190764); the dive's steps from scripts/entry-volume-shots.mjs.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { bodyFinder } from '../lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const out = flag('--out', 'entry-before');
const ship = flag('--ship', 'xwing');
const quality = flag('--quality', 'ultra');
const [W, H] = flag('--size', '3840x2160').split('x').map(Number);
const tag = flag('--tag', 'before');
const speed = Number(flag('--speed', '5.5'));
const asked = flag('--body', null);
const timing = args.includes('--timing');
const base = flag('--base', 'http://127.0.0.1:5211');
const ARRIVE_EVERY = Number(flag('--every', '1.5')); // seconds of the arrival between pictures
const MOST = Number(flag('--most', '90')); // seconds of the page's time at most, from the dive to the landing
mkdirSync(out, { recursive: true });
const name = `${tag}-${ship}-${quality}`;

const LOCAL = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--js-flags=--max-old-space-size=8192'];

// the page's own clock, put in before anything of the site runs (blast-page.mjs's)
function clockScript() {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCancel = window.cancelAnimationFrame.bind(window);
  const vc = { on: false, t: 0, step: 1000 / 60, budget: 0, drawn: 0 };
  window.__blastClock = vc;
  let queue = new Map();
  let id = 1e6;
  performance.now = () => (vc.on ? vc.t : realNow());
  window.requestAnimationFrame = (cb) => {
    if (!vc.on) return realRaf(cb);
    queue.set(++id, cb);
    return id;
  };
  window.cancelAnimationFrame = (n) => (queue.delete(n) ? undefined : realCancel(n));
  const pump = () => {
    if (vc.on && vc.budget > 0 && queue.size) {
      const q = queue;
      queue = new Map();
      vc.t += vc.step;
      vc.budget -= 1;
      for (const cb of q.values()) {
        try {
          cb(vc.t);
        } catch (e) {
          console.error(e);
        }
      }
      vc.drawn += 1;
    }
    realRaf(pump);
  };
  realRaf(pump);
  vc.hold = () => {
    if (vc.on) return;
    vc.t = Math.max(vc.t, realNow());
    vc.on = true;
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? (existsSync(LOCAL) ? LOCAL : undefined), args: ARGS });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await ctx.addInitScript(clockScript);
await ctx.addInitScript(
  ({ q, s }) => {
    const put = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-universe-ship': `"${s}"`, 'tp-sound': 'off', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-quality': q, 'tp-worlds': '"load"' };
    for (const [k, v] of Object.entries(put)) window.localStorage.setItem(k, v);
    window.__tpKeepFrames = true;
  },
  { q: quality, s: ship },
);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
  return good;
};
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 100 })
    .then(() => true)
    .catch(() => false);
const step = (n = 1) =>
  page.evaluate(
    (k) =>
      new Promise((done) => {
        const vc = window.__blastClock;
        vc.hold();
        const want = vc.drawn + k;
        vc.budget += k;
        const wait = () => (vc.drawn >= want ? done(vc.t) : setTimeout(wait, 2));
        wait();
      }),
    n,
  );

const finish = async () => {
  console.log(errors.length ? `${errors.length} page errors:\n${[...new Set(errors)].slice(0, 20).join('\n')}` : 'no page errors');
  await browser.close();
  process.exit(failed ? 1 : 0);
};

await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
if (!ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, 600000), 'the map came up')) await finish();
ok(await until(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on' && !document.querySelector('.loading-veil:not(.is-done)'), null, 600000), 'the map has loaded and draws');
const gpu = await page.evaluate(() => {
  const gl = window.__universeDebug.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
});
if (!ok(!/swiftshader|llvmpipe|software/i.test(gpu), `drawn by ${gpu}`)) await finish();
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug?.state?.clock > 0.5);
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
ok(await until(() => window.__universeDebug?.expanse?.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), 'E:1,0 loaded');
const { intoSystem } = bodyFinder({ page, until });
let body = null;
if (asked) {
  const sys = asked.split(':').slice(0, 3).join(':');
  const there = await page.evaluate((id) => {
    const d = window.__universeDebug;
    for (const sec of d.expanse.sectors().values()) for (const s of sec.systems) if (s.id === id) return (d.teleport(s.at[0], s.at[1] + s.reach * 0.3, s.at[2] + s.reach * 0.8, 0, -0.25), true);
    return false;
  }, sys);
  if (there && (await until((id) => window.__universeDebug.expanse.built().has(id) && window.__universeDebug.landing.pending() === 0, sys, 300000))) body = asked;
}
for (let k = 0; k < 8 && !body; k++) {
  const { found } = await intoSystem(k, 'rock');
  if (!found) continue;
  const aired = await page.evaluate(() => window.__universeDebug.landing.nearest('rock', true));
  if (aired && aired.split(':').length === 4) body = aired;
}
if (!ok(Boolean(body), `a rocky planet with air: ${body} ${JSON.stringify(body && (await page.evaluate((id) => window.__universeDebug.landing.airOf?.(id) ?? null, body)))}`)) await finish();
await page.waitForTimeout(4000);
ok(await page.evaluate(([id, v]) => window.__universeDebug.landing.diveAt(id, v), [body, speed]), `put just off its air at ${speed}`);

// what is on screen now: the map's dive, or the flight's page
const read = () =>
  page.evaluate(() => {
    const d = window.__universeDebug;
    const f = window.__FLIGHT__;
    const st = d?.landing?.state?.();
    const out = { hash: window.location.hash, t: window.__blastClock.t };
    if (st?.diving) {
      const c = d.camera;
      out.dive = { tau: st.tau, fx: st.fx ?? null, held: st.held, handed: st.handed, whole: st.whole, fov: c.fov, lens: 12 / Math.tan((c.fov * Math.PI) / 360) };
      out.shipPx = window.__universe?.().shipPx?.() ?? null;
    }
    if (f) out.flight = { phase: f.landing?.phase ?? null, arriving: f.landing?.arriving?.() ?? null };
    return out;
  });

if (timing) {
  // every frame's length on the wall's clock, from the press on, with what was on screen at it
  await page.evaluate(() => {
    const log = (window.__entryFrames = []);
    let last = performance.now();
    const tick = (now) => {
      const d = window.__universeDebug?.landing?.state?.();
      const f = window.__FLIGHT__;
      log.push({ dt: now - last, at: now, tau: d?.diving ? d.tau : null, burn: d?.fx?.burn ?? null, flight: f ? (f.landing?.phase ?? 'flight') : null, arriving: f?.landing?.arriving?.()?.k ?? null });
      last = now;
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
  await page.keyboard.down('w');
  ok(await until(() => Boolean(window.__universe?.().diving), null, 60000), 'its air takes the ship');
  await page.keyboard.up('w');
  const t0 = Date.now();
  await until(() => window.__FLIGHT__?.landing?.phase && !window.__FLIGHT__.landing.arriving?.(), null, MOST * 1000);
  const frames = await page.evaluate(() => window.__entryFrames);
  const first = frames.findIndex((f) => f.burn > 0.01);
  const run = frames.slice(Math.max(0, first));
  const sorted = run.map((f) => f.dt).sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const over = (ms) => run.filter((f) => f.dt > ms).map((f) => ({ ms: +f.dt.toFixed(1), tau: f.tau && +f.tau.toFixed(2), flight: f.flight, arriving: f.arriving }));
  const longest = run.reduce((a, f) => (f.dt > a.dt ? f : a), { dt: 0 });
  const result = { ship, quality, size: [W, H], gpu, body, seconds: (Date.now() - t0) / 1000, frames: run.length, longest: { ms: +longest.dt.toFixed(1), tau: longest.tau, flight: longest.flight, arriving: longest.arriving }, p50: pct(0.5), p99: pct(0.99), over33: over(33), over50: over(50) };
  writeFileSync(`${out}/${name}-timing.json`, `${JSON.stringify(result, null, 1)}\n`);
  console.log(`frames ${result.frames}, longest ${result.longest.ms} ms (${JSON.stringify(result.longest)}), p99 ${result.p99?.toFixed(1)} ms, over 33 ms: ${result.over33.length}, over 50 ms: ${result.over50.length}`);
  await finish();
}

// shots: the clock held from the press on
await step(1);
await page.keyboard.down('w');
let taken = false;
for (let n = 0; n < 900 && !taken; n++) {
  await step(1);
  taken = await page.evaluate(() => Boolean(window.__universe().diving));
}
await page.keyboard.up('w');
if (!ok(taken, 'its air takes the ship')) await finish();
// the ship as mounted against the length the show is told: its box's longest side, its middle off the point it's moved by
const hull = await page.evaluate(() => {
  const d = window.__universeDebug;
  const m = d.state.model;
  const g = m.group;
  const q = g.quaternion.clone();
  g.quaternion.identity();
  g.updateMatrixWorld(true);
  const box = new d.THREE.Box3().setFromObject(g);
  const size = box.getSize(new d.THREE.Vector3());
  const off = box.getCenter(new d.THREE.Vector3()).sub(g.position);
  g.quaternion.copy(q);
  g.updateMatrixWorld(true);
  return { told: m.length, box: size.toArray(), longest: Math.max(size.x, size.z), ratio: Math.max(size.x, size.z) / m.length, off: off.toArray() };
});
console.log('hull', JSON.stringify(hull));
writeFileSync(`${out}/${name}-hull.json`, `${JSON.stringify(hull, null, 1)}\n`);
// (the page's glass hidden, its HUD and cards: the picture alone, whichever canvas draws it)
await page.addStyleTag({ content: 'body *:not(canvas) { visibility: hidden !important; } canvas { visibility: visible !important; }' });

const shot = async (label, s) => {
  const path = `${out}/${name}-${label}.png`;
  const png = await page.screenshot({ path, timeout: 300000 });
  // a 100% crop round the ship (the map's own box of it), else the middle
  const px = s.shipPx?.box;
  const cx = px ? (px[0] + px[2]) / 2 : W / 2;
  const cy = px ? (px[1] + px[3]) / 2 : H / 2;
  const cw = Math.min(1280, W);
  const ch = Math.min(720, H);
  const left = Math.round(Math.max(0, Math.min(W - cw, cx - cw / 2)));
  const top = Math.round(Math.max(0, Math.min(H - ch, cy - ch / 2)));
  await sharp(png).extract({ left, top, width: cw, height: ch }).toFile(path.replace('.png', '-crop.png'));
  writeFileSync(path.replace('.png', '.json'), `${JSON.stringify({ label, ship, quality, size: [W, H], gpu, body, crop: [left, top, cw, ch], ...s }, null, 1)}\n`);
  console.log(label.padEnd(12), path, JSON.stringify(s.dive ? { tau: +s.dive.tau.toFixed(2), fx: s.dive.fx, lens: Math.round(s.dive.lens) } : s.flight));
};

const did = new Set();
let peak = 0;
let lastBurn = 0;
let flightAt = null;
let arriveShots = 0;
for (let n = 0; n < MOST * 30; n++) {
  await step(2);
  const s = await read().catch(() => null);
  if (!s) continue;
  const fx = s.dive?.fx;
  if (fx) {
    const burn = fx.burn ?? 0;
    if (!did.has('burn-start') && burn >= 0.12) did.add('burn-start') && (await shot('1-burn-start', s));
    if (burn > peak) peak = burn;
    if (!did.has('burn-peak') && peak > 0.3 && burn < lastBurn) did.add('burn-peak') && (await shot('2-burn-peak', s));
    lastBurn = burn;
    if (!did.has('cloud') && (fx.cloud ?? 0) >= 0.85) did.add('cloud') && (await shot('3-in-cloud', s));
    if (!did.has('held') && s.dive.handed && s.dive.held && s.dive.tau > 0) did.add('held') && (await shot('4-held-in-cloud', s));
    if (!did.has('white') && (fx.white ?? 0) >= 0.9) did.add('white') && (await shot('5-white-out', s));
  } else if (s.flight) {
    flightAt ??= s.t;
    const k = Math.floor((s.t - flightAt) / 1000 / ARRIVE_EVERY);
    if (k >= arriveShots) {
      arriveShots = k + 1;
      await shot(`6-arrive-${String(k).padStart(2, '0')}`, s);
    }
    if (s.flight.phase && !s.flight.arriving && s.t - flightAt > 1500) {
      await shot('7-landed', s);
      break;
    }
  }
}
ok(did.size >= 4, `the dive's moments shot: ${[...did].join(', ')}`);
ok(flightAt != null, 'the planet flight took over');
await finish();
