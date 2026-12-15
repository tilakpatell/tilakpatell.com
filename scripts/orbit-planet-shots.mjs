/* global window */
// A generated planet seen from space, shot: a rocky world, an ocean world
// and a giant, each filling the screen on its lit side and at half phase
// (the star square to the line of sight, the terminator down the middle).
// The pictures the orbit view's work is judged by, before and after.
//
//   node scripts/orbit-planet-shots.mjs [--out lab/universe/orbit-planet/after] [--quality high|low|mid|ultra] [--dpr 1] [--only rocky,ocean,giant] [--views full,half,night] [--probe] [--url http://127.0.0.1:5173]
//
// The worlds are found, not listed: each system of SYSTEMS is visited and its
// planets read off the page (their row's type), and the first of each kind
// in ORDER is kept, so a generator that renumbers a system still gives the
// script its three. --probe prints what it found and shoots nothing.
// The HUD is put away for the shot (every element that is not the canvas or
// round it), and the pace is held at its whole picture (runtime/quality.js's
// setLevel(0)): a chip that draws in software calibrates down otherwise, and
// a picture taken so is not the map's. The ship stays in the frame: the
// camera is its chase camera. The clock is not stopped, so a world turns
// between two runs.
// Each shot is written as <kind>-<view>.jpg with its row: how tall the world
// is in pixels, the frame's draw calls, the median of ten frames' time.
// Headless Chromium draws in software here, so the times say little of a
// real chip; they are compared with the same run on main.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const QUALITY = arg('quality', 'high');
const OUT = join(ROOT, arg('out', 'lab/universe/orbit-planet/after'));
const ONLY = arg('only', null)?.split(',') ?? null;
const DPR = Number(arg('dpr', 1));
const PROBE = process.argv.includes('--probe');
const WANT = arg('views', 'full,half').split(',');

// the systems looked through, in order (scripts/generated-space-shots.mjs's six)
export const SYSTEMS = ['E:1,0:164', 'E:1,0:112', 'E:-4,6:119', 'E:-4,6:52', 'E:3,1:14', 'E:3,1:54'];
// which of a row's types stands for each kind, the first found kept
export const KINDS = { rocky: ['rocky', 'desert', 'rock'], ocean: ['ocean', 'forest'], giant: ['gas', 'ringed'] };
// full: three quarters of the frame's height, a little round from the star's
// side; half: square to the star, the terminator down the middle
// night: from the dark side, the star four fifths of the way behind the world
export const VIEWS = [
  { view: 'full', off: 2.6, round: 0.45, up: 0.12 },
  { view: 'half', off: 3.2, round: Math.PI / 2, up: 0.06 },
  { view: 'night', off: 3.2, round: 2.5, up: 0.06 },
];

let server = null;
let base = arg('url', null)?.replace(/\/$/, '') ?? null;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
}

const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-quality', q);
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
}, QUALITY);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const until = (fn, a, timeout = 600000) =>
  page
    .waitForFunction(fn, a, { timeout, polling: 500 })
    .then(() => true)
    .catch(() => false);

// the ship put off a planet, turned `round` from its star's side, facing it
const put = ([system, planet, v]) => {
  const d = window.__universeDebug;
  const sys = d.places.resolve(system);
  const body = d.places.resolve(planet);
  if (!body || !sys) return false;
  const r = body.src.row.radius;
  const a = Math.atan2(sys.at[2] - body.at[2], sys.at[0] - body.at[0]) + v.round;
  const dist = v.off * r;
  const x = body.at[0] + Math.cos(a) * dist * Math.cos(v.up);
  const z = body.at[2] + Math.sin(a) * dist * Math.cos(v.up);
  const y = body.at[1] + dist * Math.sin(v.up);
  d.teleport(x, y, z, Math.atan2(-(body.at[0] - x), -(body.at[2] - z)), -Math.atan2(y - body.at[1], Math.hypot(body.at[0] - x, body.at[2] - z)));
  return true;
};
const near = (id) => {
  const d = window.__universeDebug;
  const [, cube] = /^E:([-\d,]+)/.exec(id);
  const [sx, sz, sy = 0] = cube.split(',').map(Number);
  if (!d.places.resolve(id)) d.teleport(sx * 120000, sy * 120000, sz * 120000, 0, 0); // (a sector is 120,000 across: lib/space/address.js)
  return Boolean(d.places.resolve(id));
};

mkdirSync(OUT, { recursive: true });
await page.goto(`${base}/#/universe`);
if (!(await until(() => Boolean(window.__universeDebug?.state?.ship && window.__universe), null))) throw new Error('the map never came up');

// the three worlds, found
const found = {};
const seen = [];
for (const system of SYSTEMS) {
  if (Object.keys(KINDS).every((k) => found[k])) break;
  if (!(await until(near, system))) continue;
  const planets = await page.evaluate((system) => {
    const d = window.__universeDebug;
    const out = [];
    for (let i = 0; i < 16; i++) {
      const p = d.places.resolve(`${system}:${i}`);
      if (p?.src?.row) out.push({ id: `${system}:${i}`, type: p.src.row.type, radius: p.src.row.radius });
    }
    return out;
  }, system);
  for (const p of planets) {
    seen.push({ system, ...p });
    for (const [kind, types] of Object.entries(KINDS)) if (!found[kind] && types.includes(p.type)) found[kind] = { system, planet: p.id, type: p.type, radius: p.radius };
  }
}
console.log(`found ${JSON.stringify(found)}`);
if (PROBE) console.log(seen.map((p) => `${p.id} ${p.type} r${Math.round(p.radius)}`).join('\n'));

const rows = [];
if (!PROBE)
  for (const [kind, w] of Object.entries(found)) {
    if (ONLY && !ONLY.includes(kind)) continue;
    for (const v of VIEWS.filter((x) => WANT.includes(x.view))) {
      const at = [w.system, w.planet, v];
      await until(near, w.system);
      if (!(await until(put, at))) {
        console.log(`FAIL ${kind} ${v.view}: never loaded`);
        continue;
      }
      if (!(await until((id) => window.__universeDebug.expanse.built().has(id), w.system))) console.log(`FAIL ${kind} ${v.view}: never built whole`);
      // (held at the view till the finer maps asked by its size have had time to bake and be worn)
      for (let i = 0; i < 6; i++) {
        await page.evaluate(() => window.__RUNTIME__?.quality?.setLevel?.(0));
        await page.evaluate(put, at);
        await page.evaluate(() => window.__universe().frames(4));
        await page.waitForTimeout(2500);
      }
      await page.evaluate(put, at);
      const row = await page.evaluate(async ([, planet]) => {
        const d = window.__universeDebug;
        const u = window.__universe();
        const t = [];
        for (let i = 0; i < 10; i++) {
          const a = window.performance.now();
          await u.frames(1);
          t.push(window.performance.now() - a);
        }
        t.sort((a, b) => a - b);
        const body = d.places.resolve(planet);
        const cam = d.camera;
        const dist = cam ? Math.hypot(cam.position.x - body.at[0], cam.position.y - body.at[1], cam.position.z - body.at[2]) : 0;
        return { calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles, frameMs: Math.round(t[5]), worstMs: Math.round(t[9]), textures: d.renderer.info.memory.textures, camDist: Math.round(dist), radius: body.src.row.radius };
      }, at);
      await page.evaluate(put, at);
      await page.evaluate(() => window.__universe().frames(2));
      const hud = await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
      await page.screenshot({ path: join(OUT, `${kind}-${v.view}.jpg`), type: 'jpeg', quality: 92 });
      await hud.evaluate((el) => el.remove());
      rows.push({ kind, view: v.view, planet: w.planet, type: w.type, ...row });
      console.log(`${`${kind}-${v.view}`.padEnd(12)} ${JSON.stringify(row)}`);
    }
  }
writeFileSync(join(OUT, 'rows.json'), `${JSON.stringify({ quality: QUALITY, dpr: DPR, found, rows, errors: [...new Set(errors)].slice(0, 20) }, null, 1)}\n`);
if (errors.length) console.log(`errors: ${[...new Set(errors)].slice(0, 8).join(' | ')}`);
await browser.close();
await server?.close();
