/* global window, document */
// The hand-made worlds going round their stars, looked at in a browser: what
// a test in Node can't see. A world that goes round (universe/systems.js) is
// started at by a link, the ship parked beside it; its place, its ramp's and
// the ship's are read, the worlds' clock is moved on a quarter of the world's
// year (the scene's development hook, __universe().worldsBy), and they are
// read again: the world must have gone a quarter of the way round, and the
// ship and the ramp gone with it, each at the offset it had. Then the same
// down on the world, on foot: the ground, the ship where it stands and the
// camera. Then the flat map (3D off) at the two times, a ship saved beside
// the world at the first: the world's dot moves, and the ship's with it.
//
//   node scripts/worlds-orbit-check.mjs [--world marvel] [--quality high] [--out lab/universe/worlds-in-orbit]
//     [--url http://127.0.0.1:5173] [--chromium /path] [--skip foot,flat]
//
// It starts the dev server (the hooks are development's) unless --url names
// one. Shots: <out>/<world>-0.webp and -quarter.webp (the scene, its HUD on),
// <world>-foot-0.webp and -foot-quarter.webp, flat-0.webp and
// flat-quarter.webp; the numbers in <out>/report.json. Headless Chromium
// draws in software: a world takes a minute or more to come. Exit 1 if
// anything is left behind.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const WORLD = typeof args.world === 'string' ? args.world : 'marvel';
const TIER = typeof args.quality === 'string' ? args.quality : 'high';
const OUT = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/universe/worlds-in-orbit');
const SKIP = new Set(typeof args.skip === 'string' ? args.skip.split(',') : []);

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
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) {
      server.kill();
      throw new Error('the dev server never answered');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe =
  args.chromium ??
  process.env.CHROMIUM ??
  process.env.CHROME ??
  (await readdir('/opt/pw-browsers').catch(() => []))
    .filter((n) => /^chromium-\d+$/.test(n))
    .flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux64/chrome`, `/opt/pw-browsers/${n}/chrome-linux/chrome`])
    .find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
await mkdir(OUT, { recursive: true });

let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (v) => Math.hypot(...v);
const r2 = (v) => v.map((n) => Math.round(n * 100) / 100);
const shot = async (page, name) => {
  const png = await page.screenshot({ type: 'png' });
  await sharp(png).webp({ quality: 82 }).toFile(join(OUT, name));
};
const report = { world: WORLD, tier: TIER };
const seed = (store, now = null) => [
  ([entries, at]) => {
    for (const [k, v] of entries) window.localStorage.setItem(k, v);
    window.__tpKeepFrames = true;
    // (a page with no scene reads the clock once as it draws: held at a time, so two shots are two times)
    if (at !== null) Date.now = () => at;
  },
  [Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-quality': TIER, 'tp-universe-ship': '"falcon"', ...store }), now],
];

// ── the scene: parked beside it, then a quarter of its year on ──
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript(...seed({}));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
let quarter = 0;
let worldT = 0;
try {
  await page.goto(`${base}/?quality=${TIER}#/universe/${WORLD}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  // (the arrival's flight in, over: the ship at its park beside the world, and carried from there)
  await page.waitForFunction((id) => window.__universe().at === id && !window.__universe().auto, WORLD, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(3000);
  const read = () =>
    page.evaluate((id) => {
      const u = window.__universe();
      const w = u.worlds();
      const m = w.movers.find((x) => x.id === id);
      const name = [...document.querySelectorAll('.universe-label, [data-id]')].find((el) => el.dataset?.id === id || el.dataset?.place === id);
      const box = name?.getBoundingClientRect();
      return { t: w.t, world: m?.at ?? null, ramp: m?.ramp ?? null, year: m?.year ?? null, ship: [u.ship.x, u.ship.y, u.ship.z], at: u.at, calls: u.calls, triangles: u.triangles, label: box && box.width ? [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)] : null };
    }, WORLD);
  const a = await read();
  if (!a.world) throw new Error(`${WORLD} does not go round (systems.js's MOVERS)`);
  quarter = a.year / 4;
  worldT = a.t;
  await shot(page, `${WORLD}-0.webp`);
  // a minute by itself first: the frame-by-frame carry, at the world's own speed
  await page.waitForTimeout(10000);
  const a2 = await read();
  await page.evaluate((s) => window.__universe().worldsBy(s), quarter);
  await page.evaluate(() => window.__universe().frames(6));
  const b = await read();
  await shot(page, `${WORLD}-quarter.webp`);
  const off = (r) => ({ ship: sub(r.ship, r.world), ramp: sub(r.ramp, r.world) });
  const [oa, oa2, ob] = [off(a), off(a2), off(b)];
  const moved = len(sub(b.world, a.world));
  report.scene = {
    year: a.year,
    quarter,
    before: { t: a.t, world: r2(a.world), ship: r2(oa.ship), ramp: r2(oa.ramp), at: a.at, calls: a.calls, triangles: a.triangles, label: a.label },
    live: { seconds: a2.t - a.t, worldMoved: Math.round(len(sub(a2.world, a.world)) * 1000) / 1000, shipDrift: len(sub(oa2.ship, oa.ship)) },
    after: { t: b.t, world: r2(b.world), ship: r2(ob.ship), ramp: r2(ob.ramp), at: b.at, calls: b.calls, triangles: b.triangles, label: b.label },
    worldMoved: Math.round(moved),
    shipDrift: len(sub(ob.ship, oa.ship)),
    rampDrift: len(sub(ob.ramp, oa.ramp)),
  };
  console.log(`scene     ${WORLD}: a year of ${(a.year / 86400).toFixed(2)} days; in ${(a2.t - a.t).toFixed(1)} s by itself it went ${report.scene.live.worldMoved} and the ship stayed within ${report.scene.live.shipDrift.toFixed(4)} of its park`);
  console.log(`scene     a quarter of a year on: the world ${Math.round(moved)} from where it was, the ship ${report.scene.shipDrift.toFixed(4)} from its place beside it, the ramp ${report.scene.rampDrift.toExponential(1)}; at ${b.at}; label ${JSON.stringify(a.label)} → ${JSON.stringify(b.label)}; calls ${a.calls} → ${b.calls}, triangles ${a.triangles} → ${b.triangles}`);
  if (!(a2.t > a.t) || !(report.scene.live.worldMoved > 0.5)) fail('scene: the world did not move by itself in ten seconds');
  if (report.scene.live.shipDrift > 0.05) fail(`scene: the parked ship drifted ${report.scene.live.shipDrift.toFixed(3)} from its park in ten seconds`);
  if (moved < 1000) fail(`scene: a quarter of a year moved the world only ${Math.round(moved)}`);
  if (report.scene.shipDrift > 0.05) fail(`scene: the parked ship was left ${report.scene.shipDrift.toFixed(3)} behind`);
  if (report.scene.rampDrift > 1e-6) fail(`scene: the ramp was left ${report.scene.rampDrift} behind`);
  if (b.at !== WORLD) fail(`scene: the ship is no longer at ${WORLD} (${b.at})`);

  // ── on foot: the ground, the ship where it stands and the camera ──
  if (!SKIP.has('foot')) {
    const landed = await page.evaluate(() => window.__universe().land());
    if (!landed) fail('foot: could not land');
    else {
      await page.waitForFunction(() => window.__universeDebug.foot.phase === 'walk', null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(3000);
      const foot = () =>
        page.evaluate((id) => {
          const S = window.__universeDebug.foot.debug;
          const w = window.__universe().worlds().movers.find((x) => x.id === id).at;
          const g = S.model.group.position;
          const s = window.__universe().ship;
          return { world: w, centre: [S.c.x, S.c.y, S.c.z], model: [g.x, g.y, g.z], cam: [S.cam.pos.x, S.cam.pos.y, S.cam.pos.z], ship: [s.x, s.y, s.z], phase: window.__universeDebug.foot.phase };
        }, WORLD);
      const fa = await foot();
      await shot(page, `${WORLD}-foot-0.webp`);
      await page.evaluate((s) => window.__universe().worldsBy(s), quarter);
      await page.evaluate(() => window.__universe().frames(6));
      const fb = await foot();
      await shot(page, `${WORLD}-foot-quarter.webp`);
      const rel = (r) => ({ centre: sub(r.centre, r.world), model: sub(r.model, r.world), cam: sub(r.cam, r.world), ship: sub(r.ship, r.world) });
      const [ra, rb] = [rel(fa), rel(fb)];
      const drift = Object.fromEntries(Object.keys(ra).map((k) => [k, len(sub(rb[k], ra[k]))]));
      report.foot = { worldMoved: Math.round(len(sub(fb.world, fa.world))), drift, phase: fb.phase };
      console.log(`foot      down on ${WORLD}, another quarter on: the world ${report.foot.worldMoved} further; left behind: the ground ${drift.centre.toExponential(1)}, the ship where it stands ${drift.model.toExponential(1)}, the camera ${drift.cam.toFixed(4)}, the ship's place ${drift.ship.toFixed(4)}`);
      if (report.foot.worldMoved < 1000) fail('foot: the world did not move');
      if (drift.centre > 1e-6 || drift.model > 1e-6) fail(`foot: the ground or the ship was left behind (${JSON.stringify(drift)})`);
      // (the camera eases after you: a metre is 0.027)
      if (drift.cam > 0.05 || drift.ship > 0.05) fail(`foot: the camera or the ship's place was left behind (${JSON.stringify(drift)})`);
    }
  }
} catch (e) {
  fail(`scene: ${e.message}`);
}
if (errors.length) console.log(`page errors: ${JSON.stringify(errors.slice(0, 5))}`);
report.errors = errors;
await ctx.close();

// ── the flat map at the two times, a ship saved beside the world at the first ──
if (!SKIP.has('flat') && report.scene) {
  const SECTOR = 120000;
  const at0 = report.scene.before.world;
  const shipAt = [at0[0] + report.scene.before.ship[0], at0[1] + report.scene.before.ship[1], at0[2] + report.scene.before.ship[2]];
  const sector = shipAt.map((v) => Math.floor((v + SECTOR / 2) / SECTOR));
  const where = { sector, at: shipAt.map((v, i) => Math.round((v - sector[i] * SECTOR) * 100) / 100), heading: 0, place: WORLD, t: worldT };
  const flat = {};
  for (const [name, t] of [['0', worldT], ['quarter', worldT + quarter]]) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await c.addInitScript(...seed({ 'tp-3d': 'off', 'tp-universe-where': JSON.stringify({ v: 1, data: where }) }, Math.round(t * 1000)));
    const p = await c.newPage();
    try {
      await p.goto(`${base}/#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await p.waitForSelector('.universe-flat .minimap-ship', { timeout: 120000 });
      await p.waitForTimeout(1500);
      flat[name] = await p.evaluate((id) => {
        const mid = (el) => {
          const b = el?.getBoundingClientRect();
          return b ? [Math.round((b.x + b.width / 2) * 10) / 10, Math.round((b.y + b.height / 2) * 10) / 10] : null;
        };
        const dot = [...document.querySelectorAll('.universe-flat [data-id]')].find((el) => el.dataset.id === id) ?? document.querySelector(`.universe-flat [href$="/universe/${id}"]`);
        return { world: mid(dot), ship: mid(document.querySelector('.universe-flat .minimap-ship')), edge: document.querySelector('.universe-flat .minimap-ship')?.hasAttribute('data-edge') ?? null };
      }, WORLD);
      await shot(p, `flat-${name}.webp`);
    } catch (e) {
      fail(`flat ${name}: ${e.message}`);
    }
    await c.close();
  }
  report.flat = flat;
  console.log(`flat      3D off: ${WORLD}'s dot ${JSON.stringify(flat['0']?.world)} → ${JSON.stringify(flat.quarter?.world)}, the saved ship ${JSON.stringify(flat['0']?.ship)} → ${JSON.stringify(flat.quarter?.ship)}`);
}

await writeFile(join(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server?.kill();
console.log(failed ? `${failed} failed` : `ok: ${OUT}`);
process.exit(failed ? 1 : 0);
