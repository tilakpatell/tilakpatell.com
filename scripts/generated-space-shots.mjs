/* global window */
// Six generated systems in three regions, flown round and shot: the picture
// the generator's work is judged by, before and after.
//
//   node scripts/generated-space-shots.mjs [--out lab/universe/generated-space/after] [--quality mid|low|high] [--set belts] [--dpr 2] [--only reef-a,belt-rime] [--url http://127.0.0.1:5173]
//
// At each system the ship is put off its giant (the planet and its moons in
// one frame), then off the giant's mined-out moon, then off its star, each
// time on the lit side and facing the body; a body moves on the shared clock,
// so the ship is put there again just before the shot. Each shot is written
// as <name>-<view>.jpg, and its row printed: the draw calls and triangles of
// the frame, the system's own (its meshes shown, which no passing ship moves),
// the median and the worst of ten frames' time, and what was built. Headless Chromium draws in software here, so the times say little of
// a real chip; they are compared with the same run on main.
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
const QUALITY = arg('quality', 'mid');
const OUT = join(ROOT, arg('out', 'lab/universe/generated-space/after'));
const ONLY = arg('only', null)?.split(',') ?? null;
const DPR = Number(arg('dpr', 1));

// two systems a region: a reef (E:1,0), the Rime (E:-4,6) and the Quiet (E:3,1); each has a
// giant with rings, six moons or more, one of them mined out, and a companion star or none
export const SYSTEMS = [
  { name: 'reef-a', system: 'E:1,0:164', planet: 'E:1,0:164:0', mined: 'E:1,0:164:0:4' },
  { name: 'reef-b', system: 'E:1,0:112', planet: 'E:1,0:112:1', mined: 'E:1,0:112:1:5' },
  { name: 'rime-a', system: 'E:-4,6:119', planet: 'E:-4,6:119:1', mined: 'E:-4,6:119:1:1' },
  { name: 'rime-b', system: 'E:-4,6:52', planet: 'E:-4,6:52:4', mined: 'E:-4,6:52:4:3' },
  { name: 'quiet-a', system: 'E:3,1:14', planet: 'E:3,1:14:3', mined: 'E:3,1:14:3:2' },
  { name: 'quiet-b', system: 'E:3,1:54', planet: 'E:3,1:54:1', mined: 'E:3,1:54:1:0' },
];
// and for the belts and the dead stars (--set belts): a belt in each of four regions, seen from above and
// outside it with the star at its middle (the Rime's ice, a nursery's dust, the Quiet's rare rock, a reef's), and a
// white dwarf and a neutron star
export const BELTS = [
  { name: 'belt-rime', system: 'E:-4,6:1', planet: 'E:-4,6:1:0', views: [{ view: 'belt', of: 'system', dist: 1500, round: 0, up: 0.45 }, { view: 'rocks', of: 'system', dist: 880, round: 0.5, up: 0.012 }] },
  { name: 'belt-nursery', system: 'E:4,9,-2:0', planet: 'E:4,9,-2:0:0', views: [{ view: 'belt', of: 'system', dist: 1200, round: 0, up: 0.45 }] },
  { name: 'belt-quiet', system: 'E:3,1:37', planet: 'E:3,1:37:0', views: [{ view: 'belt', of: 'system', dist: 3000, round: 0, up: 0.45 }] },
  { name: 'belt-reef', system: 'E:1,0:2', planet: 'E:1,0:2:0', views: [{ view: 'belt', of: 'system', dist: 3600, round: 0, up: 0.45 }] },
  { name: 'white-dwarf', system: 'E:-4,6:25', planet: 'E:-4,6:25:0', views: [{ view: 'star', of: 'system', off: 7, round: 0, up: 0.1 }] },
  { name: 'neutron', system: 'E:-4,6:16', planet: 'E:-4,6:16:0', views: [{ view: 'star', of: 'system', off: 7, round: 0, up: 0.1 }] },
  // and a whole system from above, its planets a whole reach apart
  { name: 'spaced', system: 'E:-4,6:119', planet: 'E:-4,6:119:1', views: [{ view: 'above', of: 'system', dist: 3300, round: 0, up: 1.0 }] },
];
// how far off its body each view sits, in the body's radii, and how far round from the star's side
const VIEWS = [
  { view: 'giant', of: 'planet', off: 9, round: 0.7, up: 0.18 },
  { view: 'moons', of: 'planet', off: 5.2, round: -0.5, up: 0.45 },
  { view: 'mined', of: 'mined', off: 3.4, round: 0.6, up: 0.2 },
  { view: 'star', of: 'system', off: 7, round: 0, up: 0.1 },
];
const SET = arg('set', 'systems') === 'belts' ? BELTS : SYSTEMS;

// (its own dev server, deaf to the files: a save made while it flies would reload the page under it)
let server = null;
let base = arg('url', null)?.replace(/\/$/, '') ?? null;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } }); // (not strict: a checkout whose node_modules is a link still serves its fonts and transcoders)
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

// the ship put off a body, on its lit side, facing it; returns false while the body isn't loaded
const put = ([ids, v]) => {
  const d = window.__universeDebug;
  const sys = d.places.resolve(ids.system);
  const body = v.of === 'system' ? sys : d.places.resolve(ids[v.of]);
  if (!body || !sys) return false;
  const r = v.of === 'system' ? sys.src.row.star.size : body.src.row.radius;
  // (towards the star, turned round the body by `round`, lifted by `up`; a star is looked at from its first planet's side)
  let sx = sys.at[0] - body.at[0];
  let sz = sys.at[2] - body.at[2];
  if (v.of === 'system') [sx, sz] = [1, 0.4];
  const a = Math.atan2(sz, sx) + v.round;
  const dist = v.dist ?? v.off * r;
  let x = body.at[0] + Math.cos(a) * dist * Math.cos(v.up);
  let z = body.at[2] + Math.sin(a) * dist * Math.cos(v.up);
  let y = body.at[1] + dist * Math.sin(v.up);
  // (a mined moon is looked at over its camp, the one its star lights best, from a little towards the star)
  if (v.of === 'mined' && ids.camps?.length) {
    const sun = [sys.at[0] - body.at[0], sys.at[1] - body.at[1], sys.at[2] - body.at[2]];
    const sl = Math.hypot(...sun);
    const lit = (c) => (c[0] * sun[0] + c[1] * sun[1] + c[2] * sun[2]) / sl;
    const c = ids.camps.reduce((a, b) => (lit(b) > lit(a) ? b : a));
    const w = [c[0] + (1.2 * sun[0]) / sl, c[1] + (1.2 * sun[1]) / sl, c[2] + (1.2 * sun[2]) / sl];
    const wl = Math.hypot(...w);
    [x, y, z] = [body.at[0] + (w[0] / wl) * dist, body.at[1] + (w[1] / wl) * dist, body.at[2] + (w[2] / wl) * dist];
  }
  d.teleport(x, y, z, Math.atan2(-(body.at[0] - x), -(body.at[2] - z)), -Math.atan2(y - body.at[1], Math.hypot(body.at[0] - x, body.at[2] - z)));
  return true;
};

// (where each mined moon's camps are, from the generator in Node: the page has no face that says)
const campsOf = async (id) => {
  if (!server) return [];
  try {
    const { workingsOf } = await server.ssrLoadModule('/src/components/expanse/gen/workings.js');
    const seed = await page.evaluate((id) => String(window.__universeDebug.places.resolve(id)?.src.row.seed ?? ''), id);
    return seed ? workingsOf({ mined: true, seed: BigInt(seed) }).camps.map((c) => c.up) : [];
  } catch {
    return []; // (a tree with no workings yet: main's)
  }
};

mkdirSync(OUT, { recursive: true });
await page.goto(`${base}/#/universe`);
if (!(await until(() => Boolean(window.__universeDebug?.state?.ship && window.__universe), null))) throw new Error('the map never came up');
const rows = [];
for (const s of SET) {
  if (ONLY && !ONLY.includes(s.name)) continue;
  for (const v of s.views ?? VIEWS) {
    // (near the system first, so its sector loads; then at the view till the system is built whole)
    await page.evaluate((id) => {
      const d = window.__universeDebug;
      const [, cube] = /^E:([-\d,]+)/.exec(id);
      const c = cube.split(',').map(Number);
      const [sx, sz, sy = 0] = c;
      if (!d.places.resolve(id)) d.teleport(sx * 120000, sy * 120000, sz * 120000, 0, 0); // (a sector is 120,000 across: lib/space/address.js)
    }, s.system);
    if (!(await until(put, [s, v]))) {
      console.log(`FAIL ${s.name} ${v.view}: never loaded`);
      continue;
    }
    if (!(await until((id) => window.__universeDebug.expanse.built().has(id), s.system))) console.log(`FAIL ${s.name} ${v.view}: never built whole`);
    if (v.of === 'mined') s.camps = await campsOf(s.mined);
    await page.evaluate(() => window.__universe().frames(4));
    await page.evaluate(put, [s, v]);
    await page.evaluate(() => window.__universe().frames(3));
    const row = await page.evaluate(async (id) => {
      const d = window.__universeDebug;
      const u = window.__universe();
      // (the system's own draws and triangles, by its meshes shown: the frame's whole count moves with the
      // traffic and the hunters, by 2 to 16 between two runs of one pose)
      const own = { draws: 0, tris: 0 };
      d.scene.getObjectByName(`system:${id}`)?.traverseVisible((o) => {
        if (!o.isMesh) return;
        own.draws++;
        own.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      });
      const t = [];
      for (let i = 0; i < 10; i++) {
        const a = window.performance.now();
        await u.frames(1);
        t.push(window.performance.now() - a);
      }
      t.sort((a, b) => a - b);
      return { calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles, frameMs: Math.round(t[5]), worstMs: Math.round(t[9]), workMs: +d.expanse.workMs().toFixed(2), built: [...d.expanse.built()].length, systemDraws: own.draws, systemTris: own.tris };
    }, s.system);
    await page.evaluate(put, [s, v]);
    await page.evaluate(() => window.__universe().frames(2));
    await page.screenshot({ path: join(OUT, `${s.name}-${v.view}.jpg`), type: 'jpeg', quality: 88 });
    rows.push({ name: s.name, view: v.view, ...row });
    console.log(`${`${s.name}-${v.view}`.padEnd(14)} ${JSON.stringify(row)}`);
  }
}
writeFileSync(join(OUT, 'rows.json'), `${JSON.stringify({ quality: QUALITY, rows, errors: [...new Set(errors)].slice(0, 20) }, null, 1)}\n`);
if (errors.length) console.log(`errors: ${[...new Set(errors)].slice(0, 8).join(' | ')}`);
await browser.close();
await server?.close();
