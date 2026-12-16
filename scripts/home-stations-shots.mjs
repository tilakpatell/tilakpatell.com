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
//     [--third] [--film] [--launch] [--fps 30] [--most 450] [--speed 0]   (the landing and the launch filmed in the station’s own
//       space, from the door’s field in and back out to it, --most frames of each at most; the ship pressed at a speed)
//     [--small]   (a look of your own at any size: without it a picture or a film under 3840 x 2160 fails)
//
// Every picture and film is drawn at the size asked for, 3840 x 2160 unless --size says larger (the owner,
// 2026-12-15: “ultra-high-res 4K quality shots, videos and films”): before each is taken the canvas’s final
// buffer and the scene’s own target are read from the page and the run fails if either is smaller
// (scripts/lib/capture.mjs), so nothing is ever brought up from a smaller frame. A film is not a recording of
// the screen (this machine draws in software, seconds a frame): the page’s clock is Chrome’s own virtual time
// (Emulation.setVirtualTimePolicy), held and let on a fixed 1/fps a frame, so every timer and performance.now() in
// the page step together and a frame that takes seconds to draw is still 1/fps of film (a build that takes seconds of
// this processor takes none of the film’s time). --film and --launch are each a visit of their own, and the room
// pictures another run’s. Each frame is saved as a PNG, checked to be the size, encoded H.264 in BT.709
// by ffmpeg and read back by ffprobe: <station>-landing-<tag>.mp4 and <station>-launch-<tag>.mp4, the frames
// in a folder beside them (lab/ is where they belong: a film is over 1 MB and goes to the bucket, never to git).
//
// A picture is `<station>-<view>-<tag>.jpg` at High and `<station>-<view>-<level>-<tag>.jpg`
// at any other level, each a JPEG under 1 MB (docs/health/RULES.md, “Evidence is pictures
// on the bucket”: its quality is stepped down from 92 until it is, its size never); `shots-<tag>.json` beside them holds a row a picture: the frame’s draw
// calls and triangles (the whole frame, every pass) and the renderer’s textures.
// Resolution scaling is held Fixed on every level, so a slow machine’s pace never softens
// a picture and Low is compared with Low at its own sharpness. It starts its own dev server.
// Headless Chromium draws in software: a station takes minutes, and nothing here says
// what a real graphics chip would draw or how fast.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { FOUR_K, encode, frameFaults, jpegUnder, probe, probeFaults, sizeFaults, sizeOf } from './lib/capture.mjs';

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
const [width, height] = sizeOf(args.size ?? FOUR_K.join('x'));
if (!args.small && (width < FOUR_K[0] || height < FOUR_K[1])) throw new Error(`--size ${width}x${height} is under ${FOUR_K.join('x')}: a picture handed in is 4K (pass --small for a look of your own)`);
const fps = Number(args.fps ?? 30);
const SMALL = { width: 480, height: 270 };
const HIDE = '.universe-map > :not(canvas), .universe-map ~ *, #root > :not(:has(canvas)) { visibility: hidden !important; } canvas { visibility: visible !important; }';
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const rows = [];
const films = [];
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

// the sizes the page draws at: the canvas’s final buffer and the scene’s own target (the canvas’s CSS size by the
// renderer’s pixel ratio and the share of it the passes are drawn at, post.js’s sharpness)
const drawnSizes = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.universe-map canvas');
    const u = window.__universe();
    const k = u.ratio * (u.sharpness ?? 1);
    return { buffer: c ? [c.width, c.height] : null, scene: c ? [c.clientWidth * k, c.clientHeight * k] : null, ratio: u.ratio, sharpness: u.sharpness };
  });
// (fails the run, and says so, when the page draws smaller than the picture asked for)
async function sizedFor(page, what) {
  const drawn = await drawnSizes(page);
  const faults = sizeFaults({ want: [width, height], ...drawn });
  for (const f of faults) fail(`${what}: ${f}`);
  return { ok: faults.length === 0, drawn };
}
// a picture of the page as a JPEG under 1 MB, its quality stepped down and its size never (a PNG first: one encoding)
async function shoot(page, file) {
  const png = await page.screenshot({ type: 'png', timeout: 600000 });
  const meta = await sharp(png).metadata();
  if (meta.width !== width || meta.height !== height) fail(`${file} is ${meta.width} x ${meta.height}, not ${width} x ${height}`);
  const { data, quality } = await jpegUnder(sharp, png);
  await writeFile(join(out, file), data);
  return { width: meta.width, height: meta.height, jpeg: quality, bytes: data.length };
}
// a film: the page’s clock held and stepped 1/fps a frame while `going()` says so, each frame a PNG; then the frames
// checked, encoded and read back (scripts/lib/capture.mjs). `clock` is stepper(page)’s.
async function film(page, clock, name, going, most = 1800) {
  const dir = join(out, `${name}-frames`);
  await mkdir(dir, { recursive: true });
  const { ok } = await sizedFor(page, name);
  if (!ok) return null;
  const phases = [];
  let n = 0;
  for (; n < most; n++) {
    await clock.step();
    const now = await going();
    if (!now) break;
    phases.push(now);
    await page.screenshot({ path: join(dir, `${String(n).padStart(4, '0')}.png`), type: 'png', timeout: 600000 });
    if (n % 10 === 0) console.error(`${name}: frame ${n} (${now})`);
  }
  const files = (await readdir(dir)).filter((f) => f.endsWith('.png')).sort().slice(0, n);
  const frames = [];
  for (const f of files) {
    const m = await sharp(join(dir, f)).metadata();
    frames.push({ file: f, width: m.width, height: m.height });
  }
  const faults = frameFaults(frames, [width, height]);
  for (const f of faults) fail(`${name}: ${f}`);
  if (faults.length) return null;
  const file = join(out, `${name}.mp4`);
  encode({ pattern: join(dir, '%04d.png'), fps, out: file });
  const probed = probe(file);
  for (const f of probeFaults(probed, { size: [width, height], fps, frames: frames.length })) fail(`${name}.mp4: ${f}`);
  const row = { film: `${name}.mp4`, frames: frames.length, fps, seconds: Number((frames.length / fps).toFixed(2)), size: [width, height], phases: [...new Set(phases)], stream: probed.streams[0] };
  console.log(JSON.stringify(row));
  return row;
}
// the page’s clock, held: step() lets it on 1/fps (every timer and performance.now() with it, waiting on what is
// being fetched), then has the page draw that moment (the scene’s own loop draws
// before the wait for the frame is over: lib/three/loop.js’s chain is asked first)
async function stepper(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  return {
    async step() {
      // ('advance', not 'pauseIfNetworkFetchesPending': the page holds fetches open that never end, and the clock
      // would wait on them for ever; a step that does not come back in five minutes fails the film)
      await new Promise((done, stuck) => {
        const late = setTimeout(() => stuck(new Error('the page’s clock did not step')), 300000);
        cdp.once('Emulation.virtualTimeBudgetExpired', () => (clearTimeout(late), done()));
        cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1000 / fps, maxVirtualTimeTaskStarvationCount: 1 });
      });
      await page.evaluate(() => window.__universe().frames(1));
    },
  };
}

async function visit(id, quality, filming = null) {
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
  // (a film’s frames are stepped on the page’s virtual clock: a frame is told that clock’s time, as it is told the
  // real one’s on a screen, where the browser would hand it the real time of the beat)
  if (filming)
    await ctx.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => raf(() => f(performance.now()));
    });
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
    if (filming) {
      const named = (what) => `${id}-${what}-${quality === 'high' ? '' : `${quality}-`}${tag}`;
      const phaseNow = () => page.evaluate(() => ({ phase: window.__universeDebug.dock.now().phase, field: window.__universeDebug.dock.now().info?.field }));
      // (the run in through the map’s space is played in its own time at the small size, as the room pictures’
      // visit plays it; the film is what happens in the station’s own space: from the door’s field, over the
      // deck, onto the pad and out on foot. At this machine’s pace the whole of it is --most frames at most)
      // (the launch’s visit lands in its own time first, as the room pictures’ does: a visit a film)
      if (filming === 'launch' ? !(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 1500000)) : !(await until(() => window.__universeDebug.dock.indoors() || window.__universeDebug.dock.now().phase === 'inside', null, 1500000))) throw new Error('never came to the door’s field');
      await page.setViewportSize({ width, height });
      await page.addStyleTag({ content: HIDE });
      const clock = await stepper(page);
      const most = Number(args.most ?? 450);
      if (filming === 'landing') {
        const row = await film(page, clock, named('landing'), async () => {
          const now = await phaseNow();
          return !now.phase || now.phase === 'inside' ? null : `${now.phase}${now.field ? '-field' : ''}`;
        }, most);
        if (row) films.push({ station: id, quality, ...row });
      } else {
        // (out on foot for a few frames, then back aboard, and the way out filmed as the way in was)
        for (let i = 0; i < 4; i++) await clock.step();
        if ((await phaseNow()).phase !== 'inside') fail(`${id}: never out on foot before the launch`);
        else if (!(await page.evaluate(() => window.__universeDebug.dock.board()))) fail(`${id}: could not board`);
        else {
          const row = await film(page, clock, named('launch'), () => page.evaluate(() => (window.__universeDebug.dock.indoors() ? window.__universeDebug.dock.now().phase || null : null)), most);
          if (row) films.push({ station: id, quality, ...row });
        }
      }
      return;
    }
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 1500000))) throw new Error(`never out on foot (${(await page.evaluate(() => window.__universeDebug.dock.now().phase)) ?? 'no phase'})`);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.__universe().frames(4));
    // (--third: from behind whoever walks, so they are in the picture for scale; else through your own eyes)
    if (!args.third && !(await page.evaluate(() => window.__universeDebug.dock.first()))) await page.evaluate(() => window.__universeDebug.dock.first());
    // (the HUD out of the picture: the room is what is compared)
    await page.addStyleTag({ content: HIDE });
    const sized = await sizedFor(page, `${id} ${quality}`);
    if (!sized.ok) throw new Error('the page draws smaller than the picture asked for');
    console.error(`${id} ${quality}: drawn ${JSON.stringify(sized.drawn)}`);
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
      const row = { station: id, view: name, quality, at: [x, z, yaw], ...(await frame(page)), shot: file, drawn: sized.drawn, ...(await shoot(page, file)) };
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
      const row = { station: id, view: v, quality, at: [x, z, Number(yaw.toFixed(4))], ...(await frame(page)), shot: name, drawn: sized.drawn, ...(await shoot(page, name)) };
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  } catch (e) {
    fail(`${id} ${quality}: ${e.message}`);
  } finally {
    await ctx.close();
  }
}

try {
  for (const quality of levels)
    for (const id of stations) {
      if (args.film) await visit(id, quality, 'landing');
      if (args.launch) await visit(id, quality, 'launch');
      if (!args.film && !args.launch) await visit(id, quality);
    }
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
const keptFilms = await readFile(file, 'utf8').then((t) => JSON.parse(t).films ?? [], () => []);
const named = new Set(films.map((f) => f.film));
await writeFile(file, `${JSON.stringify({ size: [width, height], renderer: 'software (SwiftShader): no real graphics chip', rows: all, films: [...keptFilms.filter((f) => !named.has(f.film)), ...films] }, null, 2)}\n`);
console.log(`${rows.length} pictures in ${out}${failed ? ', failed' : ''}`);
process.exit(failed ? 1 : 0);
