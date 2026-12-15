/* global window, document, requestAnimationFrame */
// The Star Destroyer's tour looked at in a browser (src/runtime/imperial/, the galaxy's “Board a Star
// Destroyer”): each walked room opened by its address, every one of its views (its foot buttons) shot in
// turn, with the whole frame's draw calls and triangles where the tour's dev hook is there (the chain's
// passes, ./picture.js). A page error, or a room that never finishes loading, fails it.
//
//   node scripts/imperial-tour-check.mjs [--quality high] [--rooms bridge,corridor,hangar] [--out lab/imperial]
//     [--port 5298] [--size 1280x720] [--root <a checkout>] [--tag new] [--bare] [--against <a report>] [--at <a galaxy system>]
//
// --root shoots another checkout with this script (a worktree of main, for the pictures before a
// change); its tour has no hook, so its rows carry no counts. --bare switches the chain's occlusion,
// air and bloom off (the hook), to see what they give. --tag names the shots: <room>-<view>-<quality>-<tag>.jpg.
//
// --at boards in a system of the galaxy, as its panel's link does, so the windows show that system's
// world and sun (runtime/imperial/outsideState.js).
//
// Each row also carries what the room holds (the hook's scene): its lights by their fittings
// (deckLamps.js), the metal meshes dressed with the scan and those left bare (deckSurface.js), the
// things drawn, and the passes of the chain that are on. It fails on a room with a light that has no
// fitting or a metal left bare where the room dresses any; and, with --against <another level's
// report>, on a view that holds fewer lights, dressed meshes, things or passes than that level's
// (a level that drops something Ultra draws).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const ROOT = resolve(String(args.root ?? HERE));
const quality = String(args.quality ?? 'high');
const rooms = String(args.rooms ?? 'bridge,corridor,hangar').split(',');
const out = resolve(HERE, String(args.out ?? 'lab/imperial'));
const port = Number(args.port ?? 5298);
const tag = String(args.tag ?? 'new');
const [sw, sh] = String(args.size ?? '1280x720').split('x').map(Number);
const screen = { width: sw || 1280, height: sh || 720 };
await mkdir(out, { recursive: true });

// (a file URL: an absolute Windows path is no module address)
const { createServer } = await import(pathToFileURL(join(ROOT, 'node_modules/vite/dist/node/index.js')).href);
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: screen, screen });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
const rows = [];
page.on('pageerror', (e) => errors.push(String(e)));
const wait = Number(args.wait ?? 300) * 1000;
const ready = () =>
  page.waitForFunction(() => document.querySelector('.imperial-views button') && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 }).then(
    () => true,
    () => false,
  );
// one whole frame's count, every pass in it, where the hook is there
const counts = () =>
  page.evaluate(async () => {
    const hook = window.__imperialTour;
    if (!hook) return {};
    const { renderer } = hook;
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    const next = () => new Promise((r) => requestAnimationFrame(() => r()));
    await next();
    const t0 = performance.now();
    await next();
    const ms = Math.round((performance.now() - t0) * 10) / 10;
    const { calls, triangles } = renderer.info.render;
    renderer.info.autoReset = auto;
    return { calls, triangles, ms };
  });

// what the room holds, whatever the camera sees of it
const facts = () =>
  page.evaluate(() => {
    const hook = window.__imperialTour;
    const scene = hook?.picture.composer.passes[0]?.scene;
    if (!scene) return {};
    const out = { lights: 0, loose: 0, dressed: 0, bare: 0, things: 0 };
    // (the Force's loose things and its flashes are its own: force.js; a light at rest at 0 is not the room's)
    const walk = (o) => {
      if (o.name === 'force-props') return;
      if (o.isLight && !o.isDirectionalLight && (o.userData.fixture || o.intensity > 0)) o.userData.fixture ? out.lights++ : out.loose++;
      if (o.isMesh && !o.userData.outside) {
        out.things++;
        const m = o.material;
        if (m?.isMeshStandardMaterial) m.userData.deckSurface ? out.dressed++ : out.bare++;
      }
      o.children.forEach(walk);
    };
    walk(scene);
    const p = hook.picture.passes;
    out.passes = ['occlusion', 'air', 'bloom'].filter((k) => p[k]?.enabled !== false && p[k]).length + (p.motes?.visible ? 1 : 0);
    return out;
  });
const against = args.against ? JSON.parse(await readFile(resolve(String(args.against)), 'utf8')).rows : null;

let failed = false;
try {
  for (const room of rooms) {
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=${room}${args.at ? `&at=${args.at}` : ''}`, { waitUntil: 'domcontentloaded' });
    if (!(await ready())) {
      failed = true;
      console.error(`FAIL ${room} never loaded`);
      await page.screenshot({ path: join(out, `${room}-${quality}-${tag}-failed.jpg`), type: 'jpeg', quality: 70 }).catch(() => {});
      continue;
    }
    if (args.bare)
      await page.evaluate(() => {
        const p = window.__imperialTour?.picture.passes;
        if (!p) return;
        for (const k of ['air', 'bloom', 'occlusion']) if (p[k]) p[k].enabled = false;
        if (p.motes) p.motes.visible = false;
      });
    const views = await page.$$eval('.imperial-views button', (b) => b.map((x) => x.textContent.trim()));
    for (let i = 0; i < views.length; i++) {
      // (a frame in software can take seconds: the click waits for one)
      await page.locator('.imperial-views button').nth(i).click({ timeout: 240000, noWaitAfter: true });
      await page.waitForTimeout(2500);
      const slug = views[i].toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const shot = `${room}-${slug}-${quality}-${tag}.jpg`;
      const row = { room, view: views[i], quality, tag, ...(await counts()), ...(await facts()), shot };
      // (a room on the fittings' table has no light without one, and no metal left bare)
      if (row.lights && row.loose) { failed = true; console.error(`FAIL ${room}: ${row.loose} light(s) with no fitting`); }
      if (row.dressed && row.bare) { failed = true; console.error(`FAIL ${room}: ${row.bare} metal mesh(es) without the scan`); }
      const peer = against?.find((r) => r.room === room && r.view === views[i]);
      for (const k of peer ? ['lights', 'dressed', 'things', 'passes'] : []) {
        if ((row[k] ?? 0) < (peer[k] ?? 0)) { failed = true; console.error(`FAIL ${room} · ${views[i]}: ${k} ${row[k]} at ${quality}, ${peer[k]} at ${args.against}`); }
      }
      await page.screenshot({ path: join(out, shot), type: 'jpeg', quality: 82, timeout: 120000 });
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  }
} finally {
  // a run of some rooms keeps the other rooms' rows of the same level and tag
  const report = join(out, `report-${quality}-${tag}.json`);
  const kept = await readFile(report, 'utf8').then((t) => JSON.parse(t).rows.filter((r) => !rooms.includes(r.room)), () => []);
  const order = (r) => ['bridge', 'corridor', 'hangar'].indexOf(r.room);
  await writeFile(report, JSON.stringify({ quality, tag, rows: [...kept, ...rows].sort((a, b) => order(a) - order(b)), errors }, null, 2));
  await browser.close();
  await server.close();
}
if (errors.length) {
  console.error(`FAIL page errors:\n${errors.join('\n')}`);
  failed = true;
}
process.exit(failed ? 1 : 0);
