/* global window, document */
// The generated stations as they're drawn (universe/places/stationLook.js):
// in a browser, at the high quality level, the ship put beside the nearest
// station of each sector asked for, nose on it, and a shot once that
// station's Meshy model is in. Each shot says which model drew it
// (__universeDebug.places.drawn(), by file), so a station still drawn as the
// built stand-in is told apart; a sector with no station, or a model that
// never comes in two minutes, says so and fails.
//
//   node scripts/stations-look.mjs [--sectors 0,0,3;-3,0,0;3,0,0] [--back 3.5]
//     [--models all | st-own-mining,…] [--out docs/superpowers/evidence/stations-of-every-kind] [--port 5297]
//
// --models: then, at the first sector's station, every station dressed as each
// model in turn (__universeDebug.places.lookAs), the built one first, a shot
// of each once its full cut is in, with the frame's draw calls and triangles
// (renderer.info, the whole frame), the chip's textures and geometries held
// and the mouths lit; `all` is the twenty. Last, the ship 60,000 off, out of
// the system's reach, for stationLook's LINGER and a little: the row `away`,
// the models it drew let go.
//
// --back: how far off the ship sits, in the station's sizes (the full cut is
// drawn within stationLook's NEAR of them). Shots and <out>/report.json.
// Headless Chromium draws in software: a sector takes a minute or more.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const SECTOR = 120000; // (lib/space/address.js's)
const sectors = String(args.sectors ?? '0,0,3;-3,0,0;3,0,0;-3,0,3')
  .split(';')
  .map((s) => s.split(',').map(Number));
const back = Number(args.back ?? 3.5);
const LINGER = 30; // (places/stationLook.js's)
const out = resolve(ROOT, args.out ?? 'docs/superpowers/evidence/stations-of-every-kind');
const port = Number(args.port ?? 5297);
const { STATION_MODELS } = await import('./meshy-stations.mjs');
const models = !args.models ? [] : args.models === 'all' || args.models === true ? Object.keys(STATION_MODELS) : String(args.models).split(',');
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-start', '"universe"');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  set('tp-map3d', 'force');
  set('tp-universe-ship', JSON.stringify('falcon')); // (with no ship picked, the map waits for one)
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 500 }).then(
  () => true,
  () => false,
);

const report = { sectors: [], errors };
// (the frame's draw calls and triangles, and the mouths lit, two frames after `wait` says it's ready)
const frame = () =>
  page.evaluate(() => {
    const d = window.__universeDebug;
    const r = d.renderer.info.render;
    const m = d.renderer.info.memory;
    return { calls: r.calls, triangles: r.triangles, lit: d.places.lit(), held: d.places.held(), textures: m.textures, geometries: m.geometries };
  });
// every station dressed as each model in turn, the ship where it is: the built one first, as `main` draws them
async function dress(st) {
  const rows = [];
  for (const model of ['built', ...models]) {
    await page.evaluate((m) => window.__universeDebug.places.lookAs(m), model);
    // (the ship out in front of its mouth, `back` sizes off it and a little up and aside, nose on the station)
    const mouth = await page.evaluate((id) => window.__universeDebug.places.stations().find((s) => s.id === id)?.mouth, st.id);
    if (mouth) {
      const k = back * st.size;
      const aside = [mouth.face[2], 0, -mouth.face[0]]; // (square to the mouth's facing, level)
      const at = [0, 1, 2].map((i) => mouth.at[i] + mouth.face[i] * k + (aside[i] * 0.35 + (i === 1 ? 0.3 : 0)) * st.size);
      const heading = Math.atan2(-(st.at[0] - at[0]), -(st.at[2] - at[2]));
      await page.evaluate(([x, y, z, h]) => window.__universeDebug.teleport(x, y, z, h, 0), [...at, heading]);
    }
    const file = `/models/universe/stations/${model.replace(/^st-/, '')}.glb`;
    const ok = model === 'built' || (await until((f) => Boolean(window.__universeDebug.places.drawn()[f]), file, 120000));
    await page.waitForTimeout(2500);
    const row = { model, in: ok, ...(await frame()), shot: `${st.id.replace(/[:,]/g, '_')}-${model.replace(/^st-/, '')}.jpg` };
    await page.screenshot({ path: join(out, row.shot), quality: 80 });
    if (!ok) failed = true;
    console.log(JSON.stringify(row));
    rows.push(row);
  }
  await page.evaluate(() => window.__universeDebug.places.lookAs(null));
  // (then out of the system's reach past stationLook's LINGER, and back: the models drawn here let go, the
  // chip's count of textures and geometries back down)
  const away = await page.evaluate(() => {
    const s = window.__universeDebug.state.ship;
    window.__universeDebug.teleport(s.x + 60000, s.y, s.z, s.heading, 0);
    return true;
  });
  if (away) {
    await page.waitForTimeout((LINGER + 5) * 1000);
    rows.push({ model: 'away', in: true, ...(await frame()), shot: null });
    console.log(JSON.stringify(rows.at(-1)));
  }
  return rows;
}
let failed = false;
try {
  await page.goto(`http://127.0.0.1:${port}/?quality=high#/universe`, { waitUntil: 'domcontentloaded' });
  if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
  console.log('the map is in');
  for (const [sx, sy, sz] of sectors) {
    const row = { sector: [sx, sy, sz] };
    report.sectors.push(row);
    await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), [sx * SECTOR, sy * SECTOR, sz * SECTOR]);
    if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 120000))) {
      row.why = 'no station loaded';
      failed = true;
      continue;
    }
    const st = (await page.evaluate(() => window.__universeDebug.places.stations()))[0];
    Object.assign(row, { id: st.id, name: st.name, size: st.size, model: st.model });
    // (the ship `back` sizes off, up and to one side, its nose on the station: forward is (−sin h, 0, −cos h))
    const k = (back * st.size) / Math.hypot(0.6, 0.25, 1);
    const at = [st.at[0] + 0.6 * k, st.at[1] + 0.25 * k, st.at[2] + k];
    const heading = Math.atan2(-(st.at[0] - at[0]), -(st.at[2] - at[2]));
    await page.evaluate(([x, y, z, h]) => window.__universeDebug.teleport(x, y, z, h, 0), [...at, heading]);
    const file = `/models/universe/stations/${st.model.replace(/^st-/, '')}.glb`;
    row.inAfter = (await until((f) => Boolean(window.__universeDebug.places.drawn()[f]), file, 120000)) ? 'in' : 'never';
    await page.waitForTimeout(2500);
    row.drawn = await page.evaluate(() => window.__universeDebug.places.drawn());
    row.shot = `${sx}_${sy}_${sz}-${st.model.replace(/^st-/, '')}.jpg`; // (two sectors can show one model)
    await page.screenshot({ path: join(out, row.shot), quality: 80 });
    if (row.inAfter !== 'in') failed = true;
    console.log(JSON.stringify(row));
    if (models.length && report.sectors.length === 1) report.models = await dress(st);
  }
} catch (e) {
  report.error = String(e);
  failed = true;
  await page.screenshot({ path: join(out, 'failed.jpg'), quality: 70 }).catch(() => {});
} finally {
  await writeFile(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  await server.close();
}
console.log(failed ? 'FAILED' : 'ok', errors.length ? `${errors.length} page errors` : '');
process.exit(failed ? 1 : 0);
