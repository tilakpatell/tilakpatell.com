/* global window, document */
// A home station’s inside, looked at room by room in a browser: the ship put
// by the station, E to land, the walk chosen, and once out on foot you are
// stood in each room in turn (the dock’s `put`, not walked: across a bay drawn
// in software a walk takes minutes) and a picture taken from its south end
// looking north, and from its north end looking back, with the frame’s draw
// calls and triangles (the whole frame, every pass) and the chip’s textures
// and geometries. Each frame is held against half its quality level’s row of
// src/lib/budgets.js, as a trader’s station is (scripts/dock-check.mjs); a
// page error or a frame over fails it.
//
//   node scripts/home-inside-check.mjs [--station home|experience|projects|resume|contact|terminal|all]
//     [--quality mid] [--out lab/home-inside] [--ship falcon] [--port 5296] [--rooms hall,screen]
//     [--at "x,z,yaw[;x,z,yaw…]"] [--card slot] [--talk who] [--follow who] [--use id[,id…]] [--eyes] [--no-budget]
//     [--size 3840x2160] [--storage "key=value[;key=value…]"] [--settle ms] [--close]
//
// --rooms shoots only those rooms; --at adds views of your own (metres, the
// station’s; yaw 0 looks north, toward the screen); --card opens an exhibit’s
// card and shoots it; --talk stands you before someone of the station’s cast
// (places/homeCast.js’s id), shoots their prompt, presses E and shoots their
// line; --follow stands you by one who walks for 560 frames and says how far
// they went and through which rooms; --eyes looks through your own eyes, your lead out of the picture; a
// row says how many are in the station and how many alive, and who (`folk`);
// --use stands you at each of the station’s use spots named (homePlan.js’s `usable` ids), facing it,
// shoots its prompt, presses E and shoots what follows, with what is done (homeDo.js’s save); an
// `@<spot id>` among them stands you at that spot and shoots it, E not pressed; `>x:z:yaw:secs` stands
// you there and walks you on (W held) that long, and says the room you end in (to try a door);
// --no-budget reports the counts without failing on them; --size is the page's size (1280 by 800 unless given);
// --storage sets more of the page's storage before it opens (`tp-scans=off`: the station's painted surfaces
// alone, the picture before its scanned sets, scripts/station-surfaces-shots.mjs); --settle waits that much
// longer before each picture (what streams in as a room is neared: a scanned set); --close adds, a room, a
// picture 1.6 m from its north wall facing it, and one 1.6 m from its west wall, the wall and the floor at hand. The report says, a station, what was fetched
// (models, maps, sounds, data; not code): the map's own before the press, and the visit's after (`bytes`).
// It starts its own dev server. Headless Chromium draws in software: a station
// takes a few minutes, and its frame times say nothing of a real chip’s.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { BUDGET_ROWS, budget } from '../src/lib/budgets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOMES = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const which = String(args.station ?? 'home');
const stations = which === 'all' ? HOMES : which.split(',');
for (const id of stations) if (!HOMES.includes(id)) throw new Error(`--station is one of ${HOMES.join(', ')} or all, not ${id}`);
const quality = String(args.quality ?? 'mid');
if (!BUDGET_ROWS[quality]) throw new Error(`--quality is a row of src/lib/budgets.js, not ${quality}`);
const ship = String(args.ship ?? 'falcon');
const out = resolve(ROOT, String(args.out ?? 'lab/home-inside'));
const port = Number(args.port ?? 5296);
const only = args.rooms ? String(args.rooms).split(',') : null;
const views = args.at ? String(args.at).split(';').map((v) => v.split(',').map(Number)) : [];
const card = args.card ? String(args.card) : null;
const held = !args['no-budget'];
const settle = Number(args.settle ?? 0);
const close = Boolean(args.close);
const half = { tris: budget(quality).tris / 2, calls: budget(quality).calls / 2 };
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const [width, height] = String(args.size ?? '1280x800').split('x').map(Number);
const screen = { width, height };
const storage = args.storage ? String(args.storage).split(';').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]) : [];
const rows = [];
const bytes = [];
const errors = [];
const ASSET = /\.(glb|gltf|bin|png|jpe?g|webp|ktx2|hdr|exr|avif|mp3|ogg|wav|m4a|mp4|webm|json|woff2?)$/i;
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};

// one whole frame’s count, every pass in it (dock-check.mjs’s way)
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
    // (and the time a frame takes here, the mean of six: software in a cloud session, so a figure to set beside
    // another run’s on the same machine, never a real chip’s)
    const t0 = performance.now();
    await window.__universe().frames(6);
    const ms = Math.round(((performance.now() - t0) / 6) * 10) / 10;
    return { calls, triangles, ms, textures: m.textures, geometries: m.geometries };
  });

async function visit(id) {
  const ctx = await browser.newContext({ viewport: screen, screen });
  ctx.setDefaultNavigationTimeout(300000);
  await ctx.addInitScript(([ship, more]) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    for (const [k, v] of more) set(k, v);
    set('tp-intro', '1');
    set('tp-start', '"universe"');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-software', JSON.stringify('on'));
    set('tp-tour', 'skipped');
    set('tp-map3d', 'force');
    set('tp-home-way', JSON.stringify('walk'));
    set('tp-universe-ship', JSON.stringify(ship));
    window.__tpNoShaderChecks = true;
  }, [ship, storage]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${id}: ${String(e)}`));
  // (what is fetched, the map's own until the press and the station's after: models, maps, sounds and data, not code;
  // the body's bytes as served, for WORLD_MB)
  const fetched = { map: 0, visit: 0, files: {} };
  let phase = 'map';
  let lastAsset = Date.now();
  page.on('requestfinished', async (req) => {
    const url = new URL(req.url());
    if (url.host !== `127.0.0.1:${port}` || !ASSET.test(url.pathname) || /^\/(src|node_modules|@)/.test(url.pathname)) return;
    const was = phase;
    lastAsset = Date.now();
    const n = (await req.sizes().catch(() => null))?.responseBodySize ?? 0;
    fetched[was] += n;
    if (was === 'visit') fetched.files[url.pathname] = n;
  });
  const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(
    () => true,
    () => false,
  );
  const shot = async (name, extra = {}) => {
    await page.waitForTimeout(700 + settle);
    const row = { station: id, name, ...(await frame(page)), ...extra, shot: `${id}-${name}.jpg` };
    // (who is in the station, and how many of them are alive now: places/homeFolk.js)
    const folk = await page.evaluate(() => window.__universeDebug.dock.now().me?.folk ?? null);
    if (folk) row.folk = { people: folk.people.length, alive: folk.live.length, who: folk.people.filter((p) => p.alive).map((p) => `${p.who}@${p.room}`) };
    await page.screenshot({ path: join(out, row.shot), type: 'jpeg', quality: 84, timeout: 120000 });
    row.over = row.triangles > half.tris || row.calls > half.calls;
    rows.push(row);
    console.log(JSON.stringify(row));
    if (held && row.over) fail(`${id} ${name}: ${row.calls} calls and ${row.triangles} triangles, over half of ${quality}’s row (${half.calls}, ${half.tris})`);
    return row;
  };
  try {
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
    if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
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
    // (the map's own fetches done before the press, so the visit's are the station's alone: none for eight seconds, a
    // minute and a half at most)
    for (let t = 0; t < 90 && Date.now() - lastAsset < 8000; t++) await page.waitForTimeout(1000);
    if (!(await park())) throw new Error('never parked by the station again');
    phase = 'visit';
    // E: its code may still be coming (the first press says so), so press till it runs in
    const ran = await until(
      () => {
        const d = window.__universeDebug;
        if (d.dock.now().phase) return true;
        d.home.press();
        return false;
      },
      null,
      120000,
    );
    if (!ran) throw new Error('the press did not land');
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000))) throw new Error(`never out on foot (${(await page.evaluate(() => window.__universeDebug.dock.now().phase)) ?? 'no phase'})`);
    await page.waitForTimeout(2500);
    if (args.eyes) await page.evaluate(() => window.__universeDebug.dock.first());
    await shot('bay-arrival');
    const me = await page.evaluate(() => window.__universeDebug.dock.now().me);
    const put = async (x, z, yaw) => {
      if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) return false;
      await page.waitForTimeout(1800); // (the room streamed in and its doors’ leaves where they are)
      return true;
    };
    for (const r of me.layout.rooms) {
      if (only && !only.includes(r.id)) continue;
      const b = r.box;
      const x = (b.x0 + b.x1) / 2;
      const depth = b.z1 - b.z0;
      // from its south end looking north (yaw 0), and from its north end looking back
      if (await put(x, b.z1 - Math.min(3, depth * 0.2), 0)) await shot(`${r.id}-north`, { room: r.id, kind: r.kind });
      if (close && (await put(x, b.z0 + 1.6, 0))) await shot(`${r.id}-close-north`, { room: r.id, kind: r.kind });
      if (close && (await put(b.x0 + 1.6, (b.z0 + b.z1) / 2, Math.PI / 2))) await shot(`${r.id}-close-west`, { room: r.id, kind: r.kind });
      else fail(`${id}: no standing in ${r.id}`);
      if (depth >= 12 && (await put(x, b.z0 + Math.min(3, depth * 0.2), Math.PI))) await shot(`${r.id}-south`, { room: r.id, kind: r.kind });
    }
    let n = 0;
    for (const [x, z, yaw = 0] of views) {
      if (await put(x, z, yaw)) await shot(`view-${++n}`, { at: [x, z, yaw] });
      else fail(`${id}: --at ${x},${z} is in no room`);
    }
    if (args.talk) {
      // (stood before someone, facing them: their prompt, then E and their line)
      const who = await page.evaluate((w) => window.__universeDebug.dock.now().me?.folk?.people.find((p) => p.who === w) ?? null, String(args.talk));
      if (!who) fail(`${id}: --talk ${args.talk} is not in the station`);
      else {
        if (await put(who.x + Math.sin(who.yaw) * 1.7, who.z + Math.cos(who.yaw) * 1.7, who.yaw)) {
          await page.waitForTimeout(2500);
          await shot(`talk-${args.talk}-prompt`, { talk: args.talk });
          await page.keyboard.press('KeyE');
          await page.waitForSelector('.home-say span', { timeout: 20000 }).catch(() => {});
          await shot(`talk-${args.talk}-line`, { talk: args.talk, said: await page.evaluate(() => document.querySelector('.home-say span')?.textContent ?? null) });
        } else fail(`${id}: no standing before ${args.talk}`);
      }
    }
    if (args.use) {
      let walks = 0;
      // (stood at a use spot, facing what it uses: its prompt, then E, and what is done after)
      for (const uid of String(args.use).split(',')) {
        // (`>x:z:yaw:secs`: a walk, W held that long from there, to try a door)
        if (uid.startsWith('>')) {
          const [x, z, yaw, secs] = uid.slice(1).split(':').map(Number);
          if (!(await put(x, z, yaw))) {
            fail(`${id}: no standing at ${uid}`);
            continue;
          }
          await page.keyboard.down('KeyW');
          await page.waitForTimeout(secs * 1000);
          await page.keyboard.up('KeyW');
          await page.waitForTimeout(800);
          const end = await page.evaluate(() => {
            const m = window.__universeDebug.dock.now().me;
            return m ? { room: m.room, x: Math.round(m.x * 10) / 10, z: Math.round(m.z * 10) / 10 } : null;
          });
          await shot(`walk-${x}-${z}-${++walks}`, { walk: [x, z, yaw, secs], ...end });
          continue;
        }
        // (`@<spot id>`: stood at any spot, facing it, and shot, E not pressed: to walk somewhere a use spot sent you)
        const to = uid.startsWith('@') ? uid.slice(1) : null;
        const s = await page.evaluate(([u, t]) => window.__universeDebug.dock.now().me?.spots?.find((x) => (t ? x.id === t : x.kind === 'use' && x.use === u)) ?? null, [uid, to]);
        if (!s) {
          fail(`${id}: --use ${uid} is no use spot here`);
          continue;
        }
        if (!(await put(s.x, s.z, Math.atan2(-(s.px - s.x), -(s.pz - s.z))))) {
          fail(`${id}: no standing at ${uid}`);
          continue;
        }
        await page.waitForTimeout(2500);
        if (to) {
          await shot(`at-${to}`, { at: to, done: await page.evaluate(() => JSON.parse(window.localStorage.getItem('tp-home-done') ?? 'null')?.seen ?? null) });
          continue;
        }
        await shot(`use-${uid}-prompt`, { use: uid });
        await page.keyboard.press('KeyE');
        await page.waitForTimeout(2500);
        const done = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tp-home-done') ?? 'null')?.seen ?? null);
        await shot(`use-${uid}-after`, { use: uid, done });
        if (await page.$('.home-use')) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(800);
        }
      }
    }
    if (args.follow) {
      // (stood by someone who walks, a while: how far they went and through which rooms)
      const at = () => page.evaluate((w) => window.__universeDebug.dock.now().me?.folk?.people.find((p) => p.who === w) ?? null, String(args.follow));
      let was = await at();
      if (!was) fail(`${id}: --follow ${args.follow} is not in the station`);
      else {
        let far = 0;
        const rooms = [was.room];
        for (let i = 0; i < 14; i++) {
          // (beside them, whichever side has floor)
          for (const [dx, dz] of [[2.6, 0.4], [-2.6, 0.4], [0.4, 2.6], [0.4, -2.6]]) if (await put(was.x + dx, was.z + dz, Math.atan2(dx, dz))) break;
          await page.evaluate(() => window.__universe().frames(40));
          const now = await at();
          far += Math.hypot(now.x - was.x, now.z - was.z);
          if (rooms.at(-1) !== now.room) rooms.push(now.room);
          was = now;
          if (i % 5 === 2) await shot(`follow-${args.follow}-${i}`, { follow: args.follow, far: Number(far.toFixed(2)), rooms: [...rooms], alive: now.alive });
        }
        if (!(far > 1)) fail(`${id}: ${args.follow} walked ${far.toFixed(2)} m in 560 frames`);
      }
    }
    if (card) {
      await page.evaluate((slot) => window.__universeDebug.home.card(slot), card);
      await page.waitForTimeout(900);
      await shot(`card-${card}`, { card });
    }
    await page.waitForTimeout(1500);
    const top = Object.entries(fetched.files).sort((a, b) => b[1] - a[1]).slice(0, 12);
    bytes.push({ station: id, map: fetched.map, visit: fetched.visit, files: Object.keys(fetched.files).length, top });
    console.log(JSON.stringify({ station: id, bytes: { map: fetched.map, visit: fetched.visit, files: Object.keys(fetched.files).length } }));
  } catch (e) {
    fail(`${id}: ${e.message}`);
    await page.screenshot({ path: join(out, `${id}-failed.jpg`), type: 'jpeg', quality: 80, timeout: 60000 }).catch(() => {});
  } finally {
    await ctx.close();
  }
}

try {
  for (const id of stations) await visit(id);
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) fail(`page error, ${e}`);
await writeFile(join(out, 'report.json'), `${JSON.stringify({ quality, half, rows, bytes, errors }, null, 2)}\n`);
console.log(`${rows.length} frames in ${out}${failed ? ', failed' : ''}`);
process.exit(failed ? 1 : 0);
