/* global window, document */
// The home stations’ insides photographed from fixed cameras, for a picture
// before a change and the same picture after it: the ship put by a station, E
// to land, the walk chosen, and once out on foot you look through your own
// eyes (the dock’s `first`), are stood at each view in turn (the dock’s `put`)
// and a picture is taken with the HUD out of it. The cameras are VIEWS below,
// by room and not by station, so the six are shot alike:
//
//   door    just inside the hall’s south door, looking north down the hall
//   middle  the hall’s middle, looking north-west across it
//   bay     the landing bay from beside the lobby’s door, across the pad to the mouth
//
//   node scripts/home-stations-shots.mjs --tag before|after
//     [--station home|experience|projects|resume|contact|terminal|all] [--quality high,low]
//     [--views door,middle,bay] [--out docs/superpowers/evidence/home-stations]
//     [--ship falcon] [--port 5310] [--size 1600x900] [--at "name:x,z,yaw;…"]
//     [--third] [--film] [--launch] [--every 6] [--speed 0]   (the landing and the launch filmed: a picture every few frames, the ship pressed at a speed)
//
// A picture is `<station>-<view>-<tag>.jpg` at High and `<station>-<view>-<level>-<tag>.jpg`
// at any other level, each a JPEG under 1 MB (docs/health/RULES.md, “Evidence is pictures
// on the bucket”); `shots-<tag>.json` beside them holds a row a picture: the frame’s draw
// calls and triangles (the whole frame, every pass) and the renderer’s textures.
// Resolution scaling is held Fixed on every level, so a slow machine’s pace never softens
// a picture and Low is compared with Low at its own sharpness. It starts its own dev server.
// Headless Chromium draws in software: a station takes minutes, and nothing here says
// what a real graphics chip would draw or how fast.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOMES = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
// A view from a room’s box (metres, the station’s; yaw 0 looks north, +π/2 west): where you stand and which way you look.
export const VIEWS = {
  door: { room: 'hall', at: (b) => [(b.x0 + b.x1) / 2, b.z1 - 1.5, 0] },
  middle: { room: 'hall', at: (b) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, Math.PI / 4] },
  bay: { room: 'bay', at: (b) => [b.x0 + 8, b.z0 + 4, Math.atan2(-0.77, -0.64)] },
};

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const tag = String(args.tag ?? '');
if (!/^[a-z0-9-]+$/.test(tag)) throw new Error('--tag before or --tag after (a word for the file’s name)');
const which = String(args.station ?? 'all');
const stations = which === 'all' ? HOMES : which.split(',');
for (const id of stations) if (!HOMES.includes(id)) throw new Error(`--station is one of ${HOMES.join(', ')} or all, not ${id}`);
const levels = String(args.quality ?? 'high,low').split(',');
for (const q of levels) if (!['low', 'mid', 'high', 'ultra'].includes(q)) throw new Error(`--quality is low, mid, high or ultra, not ${q}`);
const views = String(args.views ?? 'door,middle,bay').split(',').filter(Boolean);
for (const v of views) if (!VIEWS[v]) throw new Error(`--views is of ${Object.keys(VIEWS).join(', ')}, not ${v}`);
const ship = String(args.ship ?? 'falcon');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/home-stations'));
const port = Number(args.port ?? 5310);
const [width, height] = String(args.size ?? '1600x900').split('x').map(Number);
const SMALL = { width: 480, height: 270 };
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const rows = [];
const errors = [];
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};

// one whole frame’s count, every pass in it (scripts/home-inside-check.mjs’s way)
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
    return { calls, triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
  });

async function visit(id, quality) {
  // (landed at a small size: the run in and the lift are played in the frames’ own time, and in software a
  // frame at the picture’s size is seconds long; the page is brought to the picture’s size once on foot)
  const ctx = await browser.newContext({ viewport: SMALL, screen: { width, height } });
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
    set('tp-home-way', JSON.stringify('walk'));
    set('tp-universe-ship', JSON.stringify(ship));
    // (the visitor’s “Resolution scaling: Fixed”, src/lib/video.js: a picture at the level’s own sharpness)
    set('tp-video', JSON.stringify({ v: 1, universeResolution: 'fixed' }));
    window.__tpNoShaderChecks = true;
  }, ship);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${id} ${quality}: ${String(e)}`));
  page.on('console', (m) => m.type() === 'error' && console.error(`[console] ${m.text().slice(0, 300)}`));
  const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(
    () => true,
    () => false,
  );
  try {
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
    if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 900000))) throw new Error('the map never came');
    console.error(`${id} ${quality}: the map is up`);
    // the ship beside the station, still, till the map says it is there (the stations go round the sun: put again as it moves on)
    const park = () =>
      until(
        (id) => {
          const d = window.__universeDebug;
          if (d.state.at === id) return true;
          const at = d.home.at(id);
          if (at && d.state.ship) d.teleport(at[0] + 6, at[1], at[2] + 6);
          return false;
        },
        id,
        120000,
      );
    if (!(await park())) throw new Error('never parked by the station');
    // E: its code may still be coming (the first press says so), so press till it runs in
    const ran = await until(
      ([id, speed]) => {
        const d = window.__universeDebug;
        if (d.dock.now().phase) return true;
        // (a ship given a speed flies off if the press only fetched the dock's code: parked again, and pressed again)
        if (d.state.at !== id) {
          const at = d.home.at(id);
          if (at && d.state.ship) (d.state.ship.speed = 0), d.teleport(at[0] + 6, at[1], at[2] + 6);
          return false;
        }
        d.dock.want();
        if (speed > 0 && d.state.ship) d.state.ship.speed = speed;
        d.home.press();
        if (!d.dock.now().phase && d.state.ship) d.state.ship.speed = 0;
        return false;
      },
      [id, Number(args.speed ?? 0)],
      120000,
    );
    if (!ran) throw new Error('the press did not land');
    console.error(`${id} ${quality}: landing`);
    // (--film: the landing itself, a picture every few frames from the press to the walk, each named for the
    // dock’s phase; --speed: how fast the ship is going as it is pressed, for a fast or a crashed landing)
    if (args.film) {
      await page.setViewportSize({ width: 800, height: 450 });
      await page.addStyleTag({ content: '.universe-map > :not(canvas), .universe-map ~ *, #root > :not(:has(canvas)) { visibility: hidden !important; } canvas { visibility: visible !important; }' });
      for (let i = 0; i < 400; i++) {
        const now = await page.evaluate(() => ({ phase: window.__universeDebug.dock.now().phase, field: window.__universeDebug.dock.now().info?.field }));
        if (!now.phase || (now.phase === 'inside' && i > 0)) break;
        await page.screenshot({ path: join(out, `${id}-film-${tag}-${String(i).padStart(3, '0')}-${now.phase}${now.field ? '-field' : ''}.jpg`), type: 'jpeg', quality: 80, timeout: 120000 });
        await page.evaluate((n) => window.__universe().frames(n), Number(args.every ?? 6));
      }
      await page.setViewportSize(SMALL);
      // (what the ship is made of, for a ship that reads wrong in the hangar’s light)
      console.error(
        `ship: ${JSON.stringify(
          await page.evaluate(() => {
            const seen = new Map();
            window.__universeDebug.state.model.group.traverse((o) => {
              for (const m of o.isMesh ? [o.material].flat() : []) if (!seen.has(m.uuid)) seen.set(m.uuid, { type: m.type, colour: m.color?.getHexString(), map: Boolean(m.map), metal: m.metalness, rough: m.roughness, env: m.envMapIntensity, glow: m.emissiveIntensity, emissive: m.emissive?.getHexString(), keep: Boolean(m.userData?.keepEnv) });
            });
            return { materials: [...seen.values()].slice(0, 8), exposure: window.__universeDebug.renderer.toneMappingExposure };
          }),
        )}`,
      );
    }
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 1500000))) throw new Error(`never out on foot (${(await page.evaluate(() => window.__universeDebug.dock.now().phase)) ?? 'no phase'})`);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.__universe().frames(4));
    // (--third: from behind whoever walks, so they are in the picture for scale; else through your own eyes)
    if (!args.third && !(await page.evaluate(() => window.__universeDebug.dock.first()))) await page.evaluate(() => window.__universeDebug.dock.first());
    // (the HUD out of the picture: the room is what is compared)
    await page.addStyleTag({ content: '.universe-map > :not(canvas), .universe-map ~ *, #root > :not(:has(canvas)) { visibility: hidden !important; } canvas { visibility: visible !important; }' });
    const rooms = Object.fromEntries((await page.evaluate(() => window.__universeDebug.dock.now().me.layout.rooms)).map((r) => [r.id, r]));
    // (--at "name:x,z,yaw;…": views of your own, the station’s metres)
    for (const spec of args.at ? String(args.at).split(';') : []) {
      const [name, at] = spec.split(':');
      const [x, z, yaw = 0] = at.split(',').map(Number);
      if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) {
        fail(`${id}: no standing at ${name} (${x}, ${z})`);
        continue;
      }
      await page.waitForTimeout(2500);
      await page.evaluate(() => window.__universe().frames(12));
      const file = `${id}-${name}-${quality === 'high' ? '' : `${quality}-`}${tag}.jpg`;
      const row = { station: id, view: name, quality, at: [x, z, yaw], ...(await frame(page)), shot: file };
      await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 86, timeout: 120000 });
      rows.push(row);
      console.log(JSON.stringify(row));
    }
    for (const v of views) {
      const room = rooms[VIEWS[v].room];
      if (!room) {
        fail(`${id}: no room ${VIEWS[v].room}`);
        continue;
      }
      const [x, z, yaw] = VIEWS[v].at(room.box);
      if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) {
        fail(`${id}: no standing at ${v} (${x}, ${z})`);
        continue;
      }
      await page.waitForTimeout(2500); // (the room streamed in and its doors’ leaves where they are)
      await page.evaluate(() => window.__universe().frames(12));
      const name = `${id}-${v}-${quality === 'high' ? '' : `${quality}-`}${tag}.jpg`;
      const row = { station: id, view: v, quality, at: [x, z, Number(yaw.toFixed(4))], ...(await frame(page)), shot: name };
      await page.screenshot({ path: join(out, name), type: 'jpeg', quality: 86, timeout: 120000 });
      rows.push(row);
      console.log(JSON.stringify(row));
    }
    // (--launch: back aboard, and the way out filmed as the way in was)
    if (args.launch) {
      await page.setViewportSize({ width: 800, height: 450 });
      await page.evaluate(() => window.__universe().frames(2));
      const went = await page.evaluate(() => window.__universeDebug.dock.board());
      if (!went) fail(`${id}: could not board`);
      for (let i = 0; went && i < 200; i++) {
        const phase = await page.evaluate(() => window.__universeDebug.dock.now().phase);
        if (!phase) break;
        await page.screenshot({ path: join(out, `${id}-out-${tag}-${String(i).padStart(3, '0')}-${phase}.jpg`), type: 'jpeg', quality: 80, timeout: 120000 });
        await page.evaluate((n) => window.__universe().frames(n), Number(args.every ?? 6));
      }
    }
  } catch (e) {
    fail(`${id} ${quality}: ${e.message}`);
  } finally {
    await ctx.close();
  }
}

try {
  for (const quality of levels) for (const id of stations) await visit(id, quality);
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) fail(`page error, ${e}`);
// (a run of some stations or levels keeps the other rows of the same tag)
const file = join(out, `shots-${tag}.json`);
const kept = await readFile(file, 'utf8').then((t) => JSON.parse(t).rows, () => []);
const key = (r) => `${r.station}/${r.view}/${r.quality}`;
const fresh = new Set(rows.map(key));
const all = [...kept.filter((r) => !fresh.has(key(r))), ...rows].sort((a, b) => key(a).localeCompare(key(b)));
await writeFile(file, `${JSON.stringify({ size: [width, height], renderer: 'software (SwiftShader): no real graphics chip', rows: all }, null, 2)}\n`);
console.log(`${rows.length} pictures in ${out}${failed ? ', failed' : ''}`);
process.exit(failed ? 1 : 0);
