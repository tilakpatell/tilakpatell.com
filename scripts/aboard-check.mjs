/* global window, document */
// Your own ship's decks looked at in a browser (src/components/universe/aboard/): the Star Destroyer's
// passage, walked as Vader. It starts its own dev server, waits for the map, goes below (the dock's
// `aboard`, as L does), rides the turbolift, and stands you in each room in turn (the dock's `put`), a
// picture from each end with the whole frame's draw calls and triangles; then back up by the turbolift
// to the flying. A page error, a ride that never ends on the deck or one that never comes back fails it.
//
//   node scripts/aboard-check.mjs [--kind destroyer] [--quality high] [--ship xwing] [--out lab/aboard]
//     [--port 5297] [--rooms mid,cross] [--at "x,z,yaw;…"] [--eyes] [--walk] [--blade] [--front] [--size 1280x720]
//
// --ship is the ship flown as the map opens (its own L is used when it has decks; otherwise the decks
// of --kind are gone down to by the debug hook, the walker --kind's lead). --at adds views of your own.
// --walk holds W from the turbolift for a few seconds and shoots the walk (the figure's clips, a door
// opening before you). The bucket's models (the game's own Vader) come when VITE_ASSET_BASE is set.

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const kind = String(args.kind ?? 'destroyer');
const quality = String(args.quality ?? 'high');
const ship = String(args.ship ?? 'xwing');
const out = resolve(ROOT, String(args.out ?? 'lab/aboard'));
const port = Number(args.port ?? 5297);
const only = args.rooms ? String(args.rooms).split(',') : null;
const views = args.at ? String(args.at).split(';').map((v) => v.split(',').map(Number)) : [];
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const [sw, sh] = String(args.size ?? '1280x800').split('x').map(Number);
const screen = { width: sw || 1280, height: sh || 800 };
const rows = [];
const errors = [];
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};

// one whole frame's count, every pass in it (dock-check.mjs's way)
const frame = (page) =>
  page.evaluate(async () => {
    const { renderer } = window.__universeDebug;
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    let calls = 0;
    let triangles = 0;
    try {
      for (let i = 0; i < 8 && calls === 0; i++) {
        renderer.info.reset();
        await window.__universe().frames(1);
        ({ calls, triangles } = renderer.info.render);
      }
    } finally {
      renderer.info.autoReset = auto;
    }
    const m = renderer.info.memory;
    const t0 = performance.now();
    await window.__universe().frames(6);
    const ms = Math.round(((performance.now() - t0) / 6) * 10) / 10;
    return { calls, triangles, ms, textures: m.textures, geometries: m.geometries };
  });

const ctx = await browser.newContext({ viewport: screen, screen });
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
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && args.verbose && console.error('console:', m.text().slice(0, 300)));
const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(
  () => true,
  () => false,
);
const shot = async (name, extra = {}) => {
  await page.waitForTimeout(700);
  const row = { name, ...(await frame(page)), ...extra, shot: `${kind}-${name}.jpg` };
  await page.screenshot({ path: join(out, row.shot), type: 'jpeg', quality: 88, timeout: 120000 });
  rows.push(row);
  console.log(JSON.stringify(row));
  return row;
};
const phase = () => page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);

try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
  if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
  await page.waitForTimeout(3000);
  await shot('flying');
  // below: L's own press where the ship flown has decks; the decks of --kind by the debug hook otherwise. The dock's
  // code may still be coming (the first press says so): pressed till the turbolift has it
  const went = await until(
    (kind) => {
      const d = window.__universeDebug;
      if (d.dock.now().phase) return true;
      d.dock.want();
      if (!d.dock.below()) d.dock.aboard(kind);
      return false;
    },
    kind,
    120000,
  );
  if (!went) throw new Error('never went below');
  await page.waitForTimeout(1200);
  await shot('turbolift-down', { phase: await phase() });
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000))) throw new Error(`never out on the deck (${(await phase()) ?? 'no phase'})`);
  await page.waitForTimeout(2500);
  if (args.eyes) await page.evaluate(() => window.__universeDebug.dock.first());
  await shot('arrival');
  const me = await page.evaluate(() => window.__universeDebug.dock.now().me);
  const put = async (x, z, yaw) => {
    if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) return false;
    await page.waitForTimeout(1800); // (the room streamed in and its doors' leaves where they are)
    return true;
  };
  for (const r of me.layout.rooms) {
    if (only && !only.includes(r.id)) continue;
    const b = r.box;
    // down its length from each end
    const long = b.x1 - b.x0 > b.z1 - b.z0;
    const ends = long ? [[b.x0 + 1.2, (b.z0 + b.z1) / 2, -Math.PI / 2], [b.x1 - 1.2, (b.z0 + b.z1) / 2, Math.PI / 2]] : [[(b.x0 + b.x1) / 2, b.z1 - 1.2, 0], [(b.x0 + b.x1) / 2, b.z0 + 1.2, Math.PI]];
    for (const [i, [x, z, yaw]] of ends.entries()) {
      if (await put(x, z, yaw)) await shot(`${r.id}-${i ? 'b' : 'a'}`, { room: r.id });
      else fail(`no standing in ${r.id}`);
    }
  }
  let n = 0;
  for (const [x, z, yaw = 0] of views) {
    if (await put(x, z, yaw)) await shot(`view-${++n}`, { at: [x, z, yaw] });
    else fail(`--at ${x},${z} is in no room`);
  }
  if (args.front) {
    // (who walks, from the front and from either side, in the main passage: the lit side and the unlit)
    await put(2.2, 0, -Math.PI / 2);
    // (and what they are drawn in: each of their materials, whether it is the repainted one, and its maps' sizes)
    const wears = await page.evaluate(() => {
      const who = window.__universeDebug.scene.getObjectByName('dock-walker-figure');
      const seen = new Map();
      who?.traverse((o) => {
        for (const m of [o.material].flat().filter(Boolean)) if (o.isMesh && !seen.has(m)) seen.set(m, { name: m.name, type: m.type, painted: Boolean(m.userData?.painted), map: m.map?.image ? `${m.map.image.width}x${m.map.image.height}` : null, normal: m.normalMap?.image?.width ?? null, tris: 0 });
        if (o.isMesh) for (const m of [o.material].flat().filter(Boolean)) seen.get(m).tris += Math.round((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3);
      });
      return [...seen.values()];
    });
    console.log(JSON.stringify({ lead: wears }));
    // (and the deck's baked corners: how many of its points carry occlusion, and their mean; none till the bake is in)
    const corners = await page.evaluate(() => {
      const deck = window.__universeDebug.scene.getObjectByName('ship-inside');
      let points = 0;
      let shut = 0;
      let sum = 0;
      deck?.traverse((o) => {
        const ao = o.isMesh && o.geometry.attributes._ao;
        if (!ao) return;
        for (let i = 0; i < ao.count; i++) {
          const v = ao.array[i];
          points++;
          sum += v;
          if (v > 0.02) shut++;
        }
      });
      const lights = [];
      deck?.traverse((o) => o.isRectAreaLight && o.intensity > 0 && lights.push(+o.intensity.toFixed(1)));
      return { points, shut, mean: points ? +(sum / points).toFixed(3) : null, panelsLit: lights.length };
    });
    console.log(JSON.stringify({ deck: corners }));
    for (const [name, a] of [['front', Math.PI], ['left', Math.PI / 2], ['right', -Math.PI / 2]]) {
      await page.evaluate((a) => window.__universeDebug.dock.orbit(a), a);
      await page.waitForTimeout(900);
      await shot(`lead-${name}`);
    }
    await page.evaluate(() => window.__universeDebug.dock.orbit(0));
  }
  if (args.walk) {
    // from the turbolift, W held: the lead's own walk, the junction's door opening before them
    await put(me.pad.x, me.pad.z, 0);
    await page.keyboard.down('w');
    for (let i = 1; i <= 3; i++) {
      await page.waitForTimeout(900);
      await shot(`walk-${i}`, { me: await page.evaluate(() => { const m = window.__universeDebug.dock.now().me; return { x: +m.x.toFixed(2), z: +m.z.toFixed(2), room: m.room }; }) });
    }
    await page.keyboard.up('w');
  }
  if (args.blade) {
    // F: the lead's lightsaber lit in the main passage, its light on the deck and the walls; F again, a stroke
    await put(2.2, 0, -Math.PI / 2);
    await shot('blade-dark', { armed: await page.evaluate(() => window.__universeDebug.dock.armed()) });
    await page.keyboard.press('f');
    await page.waitForTimeout(1600);
    await shot('blade-lit', { armed: await page.evaluate(() => window.__universeDebug.dock.armed()) });
    // (and from the front and the side, the camera brought round them: the blade itself, and its light on them)
    for (const [name, a] of [['front', Math.PI], ['side', Math.PI / 2]]) {
      await page.evaluate((a) => window.__universeDebug.dock.orbit(a), a);
      await page.waitForTimeout(900);
      await shot(`blade-${name}`);
    }
    await page.evaluate(() => window.__universeDebug.dock.orbit(0));
    await page.waitForTimeout(600);
    await page.keyboard.press('f');
    await page.waitForTimeout(350);
    await shot('blade-stroke');
    await page.keyboard.press('r');
    await page.waitForTimeout(1200);
  }
  // back up: at the turbolift's door, E
  const door = me.boardAt ?? me.pad;
  await put(door.x, door.z, Math.PI);
  await shot('at-the-lift', { near: await page.evaluate(() => window.__universeDebug.dock.now().info?.near ?? null) });
  if (!(await page.evaluate(() => window.__universeDebug.dock.board()))) fail('E at the turbolift did not board');
  await page.waitForTimeout(1500);
  await shot('turbolift-up', { phase: await phase() });
  if (!(await until(() => !window.__universeDebug.dock.now().phase, null, 60000))) fail(`never back on the bridge (${await phase()})`);
  await page.waitForTimeout(1500);
  await shot('flying-again');
} catch (e) {
  fail(String(e?.message ?? e));
  await page.screenshot({ path: join(out, `${kind}-failed.jpg`), type: 'jpeg', quality: 80 }).catch(() => {});
}
for (const e of errors) fail(`page error: ${e.slice(0, 400)}`);
await writeFile(join(out, 'report.json'), JSON.stringify({ kind, quality, ship, rows, errors }, null, 2));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
