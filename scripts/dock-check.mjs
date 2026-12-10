/* global window, document */
// Docking at a generated station, played in a browser (lane 3c of the docks
// plan; lane 3e adds the pad and touch): the ship put in front of the
// nearest station's mouth, parked; E; the run in, the lift, out on foot in
// the bay, walked through the lobby into the concourse, back to the ship,
// E to board; the lift up and the launch, flying again. A shot at each, with
// the frame's draw calls and triangles (renderer.info, the whole frame) and
// the chip's textures and geometries, held against half the quality level's
// row of src/lib/budgets.js inside; any page error fails it.
//
//   node scripts/dock-check.mjs [--sector 0,0,3] [--quality high] [--out docs/superpowers/evidence/docking]
//     [--ship falcon] [--port 5298] [--scale 1]
//
// Headless Chromium draws in software: a run takes some minutes, and its frame
// times say nothing of a real chip's.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { budget } from '../src/lib/budgets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const SECTOR = 120000; // (lib/space/address.js's)
const sector = String(args.sector ?? '0,0,3').split(',').map(Number);
const quality = String(args.quality ?? 'high');
const ship = String(args.ship ?? 'falcon'); // (the Falcon's people are the game's, not in a checkout: the cruiser's Rick is the site's own)
const out = resolve(ROOT, args.out ?? 'docs/superpowers/evidence/docking');
const port = Number(args.port ?? 5298);
const scale = Number(args.scale ?? 1);
const half = { tris: budget(quality).tris / 2, calls: budget(quality).calls / 2 };
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript((ship) => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-start', '"universe"');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  set('tp-map3d', 'force');
  set('tp-universe-ship', JSON.stringify(ship));
  window.__tpNoShaderChecks = true;
}, ship);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(
  () => true,
  () => false,
);
const dock = () => page.evaluate(() => window.__universeDebug.dock.now());
// one whole frame's count, every pass in it (the renderer otherwise resets at
// each render()), and its draws by object path, the most first, to say what
// the calls are (universe-check.mjs --draws's way)
const frame = () =>
  page.evaluate(async () => {
    const d = window.__universeDebug;
    const { renderer } = d;
    const draws = new Map();
    const plain = renderer.renderBufferDirect;
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
      const path = [];
      for (let o = object; o && path.length < 4; o = o.parent) path.unshift(o.name || o.type);
      const key = `${path.join(' / ')} · ${material.type}`;
      const index = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
      const had = draws.get(key) ?? { calls: 0, triangles: 0 };
      had.calls += 1;
      had.triangles += Math.round((index / 3) * (object.isInstancedMesh ? object.count : 1));
      draws.set(key, had);
      return plain.apply(this, arguments);
    };
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    let calls = 0;
    let triangles = 0;
    try {
      for (let i = 0; i < 8 && calls === 0; i++) {
        renderer.info.reset();
        draws.clear();
        await window.__universe().frames(1);
        ({ calls, triangles } = renderer.info.render);
      }
    } finally {
      renderer.info.autoReset = auto;
      renderer.renderBufferDirect = plain;
    }
    const m = renderer.info.memory;
    const top = [...draws].sort((a, b) => b[1].calls - a[1].calls || b[1].triangles - a[1].triangles).slice(0, 12);
    return { calls, triangles, textures: m.textures, geometries: m.geometries, draws: Object.fromEntries(top) };
  });
const rows = [];
let failed = false;
const shot = async (name, extra = {}) => {
  await page.waitForTimeout(600);
  const row = { name, ...(await frame()), phase: (await dock()).phase, ...extra, shot: `${name}.jpg` };
  await page.screenshot({ path: join(out, row.shot), quality: 82 });
  rows.push(row);
  console.log(JSON.stringify({ ...row, draws: undefined }));
  return row;
};
// walks toward a point in the station's metres for up to `secs` (the wall's: a frame drawn in software
// is slow, and a heavier crew slower), W held, turned onto it each poll; till within `near` of it, or `done`
async function walkTo(to, secs, near = 1.2, done = null) {
  await page.keyboard.down('w');
  const t0 = Date.now();
  try {
    while (Date.now() - t0 < secs * 1000) {
      const now = await dock();
      const me = now.me;
      if (!me) break;
      if (Math.hypot(to.x - me.x, to.z - me.z) < near || done?.(now)) break;
      const want = Math.atan2(-(to.x - me.x), -(to.z - me.z));
      await page.evaluate((dx) => window.__universeDebug.dock.turn(dx, 0), Math.atan2(Math.sin(me.yaw - want), Math.cos(me.yaw - want)));
      await page.waitForTimeout(150);
    }
  } finally {
    await page.keyboard.up('w');
  }
  return (await dock()).me;
}
// a door between two rooms, and a step through it into `into`
const doorOf = (me, a, b) => {
  const d = me.layout.doors.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b));
  return d;
};

try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
  if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
  console.log('the map is in');
  await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), sector.map((v) => v * SECTOR));
  if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 120000))) throw new Error('no station loaded');
  const st = (await page.evaluate(() => window.__universeDebug.places.stations()))[0];
  console.log('station', st.id, st.name, st.model, st.size);
  // parked in front of its mouth, inside where docking holds (reach 1.5 × size, + 4 + 2), nose on the mouth
  const off = 1.5 * st.size + 5;
  const at = [0, 1, 2].map((i) => st.at[i] + st.mouth.face[i] * off);
  const heading = Math.atan2(st.mouth.face[0], st.mouth.face[2]);
  await page.evaluate(([x, y, z, h]) => window.__universeDebug.teleport(x, y, z, h, 0), [...at, heading]);
  await page.evaluate(() => window.__universeDebug.dock.want());
  if (!(await until(() => Boolean(window.__universeDebug.dock.able()), null, 60000))) throw new Error('never parked by a station with a bay');
  await until((f) => Boolean(window.__universeDebug.places.drawn()[f]), `/models/universe/stations/${st.model.replace(/^st-/, '')}.glb`, 120000);
  await shot('1-parked', { prompt: await page.evaluate(() => document.querySelector('.hud-prompt, [data-key]')?.textContent ?? null) });
  await page.keyboard.press('e');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'runIn', null, 10000))) throw new Error('E did not dock');
  await page.waitForTimeout(1500);
  await shot('2-running-in');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'lift', null, 120000))) throw new Error('never reached the lift');
  await page.waitForTimeout(700);
  await shot('3-lift');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 180000))) throw new Error('the lift never came down');
  await page.waitForTimeout(1500);
  const bay = await shot('4-bay');
  let me = (await dock()).me;
  // through the lobby into the concourse
  const toLobby = doorOf(me, 'bay', 'lobby');
  await walkTo({ x: toLobby.x, z: toLobby.z + 3 }, 90);
  await walkTo({ x: toLobby.x, z: toLobby.z - 3 }, 90);
  await shot('5-lobby');
  me = (await dock()).me;
  const toConcourse = doorOf(me, 'lobby', 'concourse');
  await walkTo({ x: toConcourse.x, z: toConcourse.z + 2 }, 90);
  await walkTo({ x: toConcourse.x, z: toConcourse.z - 3 }, 90);
  // (turned to look along it, east: the rooms off it)
  await page.evaluate(() => window.__universeDebug.dock.turn(Math.PI / 2, 0));
  await page.waitForTimeout(1200);
  const concourse = await shot('6-concourse');
  // first person, the same way
  await page.keyboard.press('p');
  await page.waitForTimeout(800);
  await shot('7-first-person');
  await page.keyboard.press('p');
  // back to the ship and E
  await walkTo({ x: toConcourse.x, z: toConcourse.z + 2 }, 90);
  await walkTo({ x: toLobby.x, z: toLobby.z - 2 }, 90);
  await walkTo({ x: toLobby.x, z: toLobby.z + 3 }, 90);
  me = (await dock()).me;
  await walkTo({ x: me.pad.x + 10, z: me.pad.z }, 120, 2, (now) => now.info?.near);
  await shot('8-by-the-ship');
  await page.keyboard.press('e');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'rise', null, 5000))) throw new Error('E by the ship did not board');
  await page.waitForTimeout(800);
  await shot('9-rise');
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'launch', null, 300000))) throw new Error('the lift never came up');
  await page.waitForTimeout(600);
  await shot('10-launch');
  if (!(await until(() => window.__universeDebug.dock.now().phase === null, null, 300000))) throw new Error('never cleared the field');
  await page.waitForTimeout(2500);
  await shot('11-flying');
  for (const r of [bay, concourse]) {
    r.within = r.calls <= half.calls && r.triangles <= half.tris;
    if (!r.within) failed = true;
  }
} catch (e) {
  failed = true;
  errors.push(String(e));
  await page.screenshot({ path: join(out, 'failed.jpg'), quality: 80 }).catch(() => {});
  console.log('FAILED', String(e));
} finally {
  if (errors.length) failed = true;
  await writeFile(join(out, 'report.json'), JSON.stringify({ quality, ship, half, sector, rows, errors }, null, 2));
  await browser.close();
  await server.close();
}
console.log(failed ? 'dock-check: failed' : 'dock-check: ok');
process.exit(failed ? 1 : 0);
