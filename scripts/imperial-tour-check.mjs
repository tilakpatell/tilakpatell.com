/* global window, document, requestAnimationFrame */
// The Star Destroyer's tour looked at in a browser (src/runtime/imperial/, the galaxy's “Board a Star
// Destroyer”): each walked room opened by its address, every one of its views (its foot buttons) shot in
// turn, with the whole frame's draw calls and triangles where the tour's dev hook is there (the chain's
// passes, ./picture.js). A page error, or a room that never finishes loading, fails it.
//
//   node scripts/imperial-tour-check.mjs [--quality high] [--rooms bridge,corridor,hangar] [--out lab/imperial]
//     [--port 5298] [--size 1280x720] [--root <a checkout>] [--tag new] [--bare] [--against <a report>] [--at <a galaxy system>]
//     [--angles [door,glass-bow,…]]
//
// --root shoots another checkout with this script (a worktree of main, for the pictures before a
// change); its tour has no hook, so its rows carry no counts. --bare switches the chain's occlusion,
// air and bloom off (the hook), to see what they give. --tag names the shots: <room>-<view>-<quality>-<tag>.jpg.
//
// --at boards in a system of the galaxy, as its panel's link does, so the windows show that system's
// world and sun (runtime/imperial/outsideState.js).
//
// --angles shoots a room for a critique in place of its foot buttons' views: the eye put at each of
// the room's named angles below (ANGLES: from the door, each end, a seated position, through the glass,
// a surface close up, the lamps), the HUD and the site's bar hidden, the canvas alone in the picture,
// named <room>-<angle>-<quality>-<tag>.jpg. The same angles on any checkout that has the dev hook, so
// old and new are like for like.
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
// (on the owner's desktop the proof job names the folder: OUT)
const out = resolve(HERE, String(args.out ?? process.env.OUT ?? 'lab/imperial'));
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
  page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 }).then(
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
      // (the crew are people, not the room's metal: counted apart)
      if (o.name === 'deck-crew') { out.crew = o.children.length; return; }
      // (one of the two people, stood where he was left: his own figure, not the room's)
      if (o.name === 'deck-person') return;
      // (flight control stands beside the owner's hangar, whose own lights are his: a room says so with `borrows`)
      if (o.isLight && !o.isDirectionalLight && (o.userData.fixture || o.intensity > 0)) o.userData.fixture ? out.lights++ : scene.userData.borrows ? 0 : out.loose++;
      if (o.isMesh && !o.userData.outside && !o.userData.borrowed) {
        out.things++;
        const m = o.material;
        // (a fitting is a model with its own maps, not the room's scanned metal)
        if (o.userData.fitting) out.fittings = (out.fittings ?? 0) + o.count;
        else if (m?.isMeshStandardMaterial) m.userData.deckSurface ? out.dressed++ : out.bare++;
      }
      o.children.forEach(walk);
    };
    walk(scene);
    const p = hook.picture.passes;
    out.passes = ['occlusion', 'air', 'bloom'].filter((k) => p[k]?.enabled !== false && p[k]).length + (p.motes?.visible ? 1 : 0);
    return out;
  });
const against = args.against ? JSON.parse(await readFile(resolve(String(args.against)), 'utf8')).rows : null;

// The angles a room is judged from: [name, the eye, what it looks at], in the room's metres.
const ANGLES = {
  bridge: [
    ['from-the-door', [0, 1.63, 7.6], [0, 1.2, -6]],
    ['walk-looking-forward', [0, 1.63, -2.6], [0, 1.5, -9.5]],
    ['at-the-glass-the-bow', [0, 1.7, -7.82], [0, -0.35, -16]],
    ['port-windows', [-4.9, 1.68, -5.4], [-12, -1.6, -11.5]],
    ['walk-looking-aft', [0, 1.63, -5.2], [0, 1.6, 9.3]],
    ['crew-pit-from-the-walk', [0.93, 1.56, 2.97], [3.23, -0.22, -0.04]],
    ['seated-at-a-console', [2.52, -0.5, -0.78], [2.52, -0.56, -1.74]],
    ['console-close', [2.95, -0.25, -1.02], [2.5, -0.5, -1.72]],
    ['wall-panel-close', [-7.3, 1.55, 4.4], [-9.8, 1.45, 3.3]],
    ['deck-plate-close', [0.2, 0.75, 3.2], [0.9, 0, 2.1]],
    ['lamp-banks', [0, 1.63, 2.2], [2.69, 3.8, -3.2]],
    ['side-station', [-5.92, 1.62, 6.93], [-7.97, 1.15, 3.87]],
  ],
  corridor: [
    ['from-the-hangar-lift', [0, 1.62, 14.8], [0, 1.5, -9]],
    ['from-the-bridge-lift', [0, 1.62, -14.8], [0, 1.5, 9]],
    ['mid-passage', [0.4, 1.62, 1.2], [-0.6, 1.5, -12]],
    ['wall-diffuser-close', [0.7, 1.6, 2.6], [2.07, 1.6, 1.5]],
    ['wall-panel-close', [-0.6, 1.5, -2.2], [-2.13, 1.6, -3]],
    ['roof-lamp', [0, 1.62, -3.2], [0, 3.38, -0.75]],
    ['deck-close', [0.3, 0.7, 6.5], [0, 0, 4.8]],
    ['deck-hatch', [0.48, 1.62, -7.5], [2.2, 1.49, -7.5]],
    ['training-hatch', [-0.48, 1.62, 4.5], [-2.2, 1.49, 4.5]],
  ],
  gunnery: [
    ['from-the-hatch', [0, 1.62, 5.75], [0, 1.2, -4.6]],
    ['gun-layer-seated', [-1.1, 1.22, -2.3], [-1.1, 0.7, -9]],
    ['at-the-viewport', [1.1, 1.62, -2.0], [-6, 0.2, -14]],
    ['stations-along-the-slit', [4.6, 1.6, -1.6], [-4, 1.0, -3.6]],
    ['fire-control', [0, 1.93, 2.95], [0, 1.1, -4]],
    ['plot-close', [0.5, 1.75, 2.5], [0, 1.25, 1.7]],
    ['capacitors', [-2.6, 1.6, 3.9], [4.6, 1.4, 6.2]],
    ['console-close', [-3.0, 1.15, -2.55], [-3.3, 0.9, -3.3]],
    ['deck-and-roof', [3.2, 0.9, 1.0], [-2, 2.6, -2.5]],
  ],
  control: [
    ['at-the-glass', [2.1, 11.06, 31.45], [0, 2, -12]],
    ['flight-director', [0, 11.34, 35.95], [0, 5.5, 0]],
    ['controllers-along-the-glass', [-6.3, 11.02, 33.8], [3, 10.4, 31.9]],
    ['from-the-hatch', [0, 11.02, 36.65], [0, 10.5, 24.7]],
    ['seated-at-a-desk', [1.05, 10.62, 32.75], [1.05, 5, 10]],
    ['plot-close', [0.5, 11.15, 35.55], [0, 10.65, 34.75]],
    ['status-board', [2.2, 11.0, 34.2], [4.6, 11.1, 37.4]],
    ['console-close', [3.4, 10.55, 32.5], [3.15, 10.3, 31.8]],
  ],
  hangar: [
    ['flight-line-from-aft', [0, 2.12, 30], [0, 5.64, -14]],
    ['from-the-aperture', [0, 2.12, -27], [0, 5, 14]],
    ['fighter-berth', [-4.43, 3.22, 11.78], [-10, 4.13, 3.4]],
    ['launch-aperture', [3.25, 1.85, -18.8], [-5, 6.2, -43]],
    ['strip-banks', [0, 1.9, 6], [6.64, 19.8, -8]],
    ['deck-close', [1.2, 0.8, 12], [3.2, 0, 9.6]],
    ['wall-gallery', [12.5, 1.9, 2], [18.4, 3.4, -1]],
    ['canopy-close', [-8.095, 4.205, 5.396], [-9.78, 4.128, 3.4]],
    // a true-size fighter's outer wing top (8.30 m) under the maintenance rack's hanging cable (about 8.64 m)
    ['wing-under-rack', [-13.5, 6.4, -3.5], [-13.5, 8.6, 3.4]],
    // from the deck, aft: the berth's officer and trooper (1.8 m), a fighter and the aft airlock's door together
    ['crew-fighter-door', [-2, 1.7, -2], [-6, 2.5, 22]],
  ],
};
const wanted = args.angles === true ? null : args.angles ? String(args.angles).split(',') : undefined;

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
    if (wanted !== undefined) {
      // the picture is the room alone: the HUD, the site's bar and the page under the canvas hidden
      await page.evaluate(() => {
        const canvas = document.querySelector('.imperial-tour canvas');
        for (const el of document.body.querySelectorAll('*')) {
          if (el !== canvas && !el.contains(canvas)) el.style.setProperty('visibility', 'hidden', 'important');
        }
      });
      for (const [name, eye, look] of (ANGLES[room] ?? []).filter(([n]) => !wanted || wanted.includes(n))) {
        const posed = await page.evaluate(async ([eye, look]) => {
          const cam = window.__imperialTour?.camera?.();
          if (!cam) return false;
          cam.position.set(...eye);
          cam.lookAt(...look);
          const next = () => new Promise((r) => requestAnimationFrame(() => r()));
          for (let i = 0; i < 6; i++) await next();
          return true;
        }, [eye, look]);
        if (!posed) { failed = true; console.error(`FAIL ${room}: no dev hook to pose the eye (this checkout's tour has none)`); break; }
        await page.waitForTimeout(1200);
        const shot = `${room}-${name}-${quality}-${tag}.jpg`;
        const row = { room, view: name, quality, tag, ...(await counts()), ...(await facts()), shot };
        await page.locator('.imperial-tour canvas').first().screenshot({ path: join(out, shot), type: 'jpeg', quality: 92, timeout: 120000 });
        rows.push(row);
        console.log(JSON.stringify(row));
      }
      continue;
    }
    // (a room's views are its own table: the tour has no buttons for them, the dev hook places the eye;
    // a checkout from before that still has its buttons)
    const hooked = await page.evaluate(() => Boolean(window.__imperialTour?.spots));
    const views = hooked ? await page.evaluate(() => window.__imperialTour.spots()) : await page.$$eval('.imperial-views button', (b) => b.map((x) => x.textContent.trim()));
    for (let i = 0; i < views.length; i++) {
      // (a frame in software can take seconds: the click waits for one)
      if (hooked) await page.evaluate((index) => window.__imperialTour.place(index), i);
      else await page.locator('.imperial-views button').nth(i).click({ timeout: 240000, noWaitAfter: true });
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
