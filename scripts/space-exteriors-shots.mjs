/* global window, document */
// The built things the ship sees from outside on the universe map, each from
// a fixed camera, so a change to how one is built, surfaced or lit has a
// before and an after of the same picture:
//
//   node scripts/space-exteriors-shots.mjs [--quality high|mid|low] [--views station,vault,…]
//     [--tag before|after] [--out docs/superpowers/evidence/space-exteriors] [--port 5312] [--size 1280x720]
//     [--dress st-own-military,st-own-farming,…]
//
// A view puts the ship where the camera wants it (__universeDebug.teleport,
// the chase camera behind it), waits for what it looks at to be in, hides the
// HUD and shoots <out>/<view>[-<quality> unless high]-<tag>.jpg, with the
// frame's draw calls and triangles (renderer.info, the whole frame) in
// <out>/<tag>-<quality>.json. The views:
//
//   station        the nearest generated station of sector 1,0,0, whole
//   station-mouth  the same station from in front of its hangar mouth
//   station-sun    the same station from its sunlit side, its own shadow in the frame
//   vault          the Vault, from outside its hoops
//   gate           the Star Wars gate's ring
//   graveyard      the wreck field, from its star's side
//
// --dress: then, at the station view's station, every station dressed as each model named in turn
// (__universeDebug.places.lookAs), the ship put off its mouth's three-quarter, and a shot
// of each, <out>/station-<family>-<archetype>[-<quality>]-<tag>.jpg: the twenty kinds from one place.
//
// Headless Chromium draws in software here: a view takes a minute or more,
// and no frame time read in it says anything of a graphics chip.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const quality = String(args.quality ?? 'high');
const tag = String(args.tag ?? 'after');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const port = Number(args.port ?? 5312);
const [W, H] = String(args.size ?? '1280x720').split('x').map(Number);
const SECTOR = 120000; // (lib/space/address.js's)

// (a station's view: the ship `back` of its sizes out in front of its mouth, a little aside and up, nose on it)
const stationView = (back, aside, up) => ({
  sector: [1, 0, 0],
  wait: 'station',
  place: `(() => {
    const d = window.__universeDebug;
    const st = d.places.stations()[0];
    const m = st.mouth;
    const side = [m.face[2], 0, -m.face[0]];
    const at = [0, 1, 2].map((i) => m.at[i] + m.face[i] * ${back} * st.size + (side[i] * ${aside} + (i === 1 ? ${up} : 0)) * st.size);
    d.teleport(at[0], at[1], at[2], Math.atan2(-(st.at[0] - at[0]), -(st.at[2] - at[2])), 0);
    return { id: st.id, model: st.model, size: st.size };
  })()`,
});
// (a station from its sunlit side: the ship `back` of its sizes out toward the key light, `aside` and `up` off that
// line so what it throws on itself is in the frame, nose on it; the key's way turned from the world into the map's axes)
const sunView = (back, aside, up) => ({
  sector: [1, 0, 0],
  wait: 'station',
  place: `(() => {
    const d = window.__universeDebug;
    const st = d.places.stations()[0];
    let key = null;
    d.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow && !key) key = o; });
    const w = key.position.clone().sub(key.target.position).normalize();
    const yaw = d.state.yaw ?? 0;
    const dir = [w.x * Math.cos(yaw) - w.z * Math.sin(yaw), w.y, w.x * Math.sin(yaw) + w.z * Math.cos(yaw)];
    const side = [dir[2], 0, -dir[0]];
    const at = [0, 1, 2].map((i) => st.at[i] + (dir[i] * ${back} + side[i] * ${aside} + (i === 1 ? ${up} : 0)) * st.size);
    d.teleport(at[0], at[1], at[2], Math.atan2(-(st.at[0] - at[0]), -(st.at[2] - at[2])), 0);
    return { id: st.id, model: st.model, size: st.size, sun: dir };
  })()`,
});
// (a place's view: the ship `off` from a point `aim` off the place's middle, nose on that point)
const placeView = (where, off, aim = [0, 0, 0]) => ({
  place: `(async () => {
    const d = window.__universeDebug;
    const c = ${where};
    const to = [c[0] + ${aim[0]}, c[1] + ${aim[1]}, c[2] + ${aim[2]}];
    const at = [c[0] + ${off[0]}, c[1] + ${off[1]}, c[2] + ${off[2]}];
    d.teleport(at[0], at[1], at[2], Math.atan2(-(to[0] - at[0]), -(to[2] - at[2])), 0);
    return { at };
  })()`,
});
const wonder = (id) => `d.wonders.find((w) => w.id === '${id}').at`;
const VIEWS = {
  station: stationView(3.5, 0.35, 0.3),
  'station-mouth': stationView(1.15, 0.25, 0.12),
  'station-sun': sunView(2.8, 2, 0.45),
  vault: placeView(wonder('vault'), [330, 60, 560]),
  gate: placeView(`(await import('/src/components/universe/layout.js')).POSITIONS.starwars`, [160, 50, 420]),
  graveyard: placeView(wonder('graveyard'), [50, 25, 50], [300, 0, 300]),
};
const views = args.views === 'none' ? [] : String(args.views ?? Object.keys(VIEWS).join(',')).split(',');
for (const v of views) if (!VIEWS[v]) throw new Error(`no view ${v}: ${Object.keys(VIEWS).join(', ')}`);
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
ctx.setDefaultNavigationTimeout(600000);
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
const until = (fn, arg, timeout = 300000) =>
  page.waitForFunction(fn, arg, { timeout, polling: 500 }).then(
    () => true,
    () => false,
  );
const report = { quality, tag, views: {}, errors };
let failed = false;
try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
  if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 900000))) throw new Error('the map never came');
  // (the HUD and the site's own chrome out of the picture: the canvas alone)
  await page.addStyleTag({ content: '.universe-page *:not(.world-host):not(canvas), header.site-nav, .guide-btn, .toast-host { visibility: hidden !important }' });
  for (const name of views) {
    const view = VIEWS[name];
    const row = (report.views[name] = {});
    if (view.sector) {
      await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), view.sector.map((n) => n * SECTOR));
      if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 180000))) {
        row.why = 'no station loaded';
        failed = true;
        continue;
      }
    }
    Object.assign(row, await page.evaluate(view.place));
    // (a station's model in, where one is drawn: the low level draws none)
    if (view.wait === 'station' && quality !== 'low') row.in = await until(() => Object.keys(window.__universeDebug.places.drawn()).length > 0, null, 180000);
    await page.waitForTimeout(Number(args.settle ?? 30000)); // (the place's own models, maps and shaders, and the sky's strips)
    Object.assign(row, await page.evaluate(() => ({ calls: window.__universeDebug.renderer.info.render.calls, triangles: window.__universeDebug.renderer.info.render.triangles })));
    row.shot = `${name}${quality === 'high' ? '' : `-${quality}`}-${tag}.jpg`;
    await page.screenshot({ path: join(out, row.shot), quality: 86, type: 'jpeg' });
    console.log(JSON.stringify({ view: name, ...row }));
  }
  // every station dressed as each model asked for, from the station view's camera
  const dress = args.dress ? String(args.dress).split(',') : [];
  if (dress.length) {
    const view = stationView(2.4, 1.5, 0.5); // (from three quarters on: a long station is not seen end on)
    await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), view.sector.map((n) => n * SECTOR));
    if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 180000))) throw new Error('no station loaded');
    for (const model of dress) {
      const row = (report.views[model] = {});
      await page.evaluate((m) => window.__universeDebug.places.lookAs(m), model);
      await page.waitForTimeout(1500);
      Object.assign(row, await page.evaluate(view.place));
      row.in = await until(() => Object.keys(window.__universeDebug.places.drawn()).length > 0, null, quality === 'low' ? 20000 : 180000);
      await page.waitForTimeout(Number(args.settle ?? 30000));
      Object.assign(row, await page.evaluate(() => ({ calls: window.__universeDebug.renderer.info.render.calls, triangles: window.__universeDebug.renderer.info.render.triangles })));
      row.shot = `station-${model.replace(/^st-/, '')}${quality === 'high' ? '' : `-${quality}`}-${tag}.jpg`;
      await page.screenshot({ path: join(out, row.shot), quality: 86, type: 'jpeg' });
      console.log(JSON.stringify({ view: model, ...row }));
    }
    await page.evaluate(() => window.__universeDebug.places.lookAs(null));
  }
} catch (e) {
  report.error = String(e);
  failed = true;
} finally {
  await writeFile(join(out, `${tag}-${quality}.json`), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  await server.close();
}
console.log(failed ? 'FAILED' : 'ok', errors.length ? `${errors.length} page errors` : '');
process.exit(failed ? 1 : 0);
