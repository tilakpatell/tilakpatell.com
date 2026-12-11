/* global window */
// The films an entry cutscene plays, rendered from the world’s own engine, a frame at a time:
// each clip of a world’s dive (src/components/cutscene/worlds/<world>/shots.js) drawn along its
// camera keys, encoded as H.264 and indexed so the worker can decode it frame by frame
// (src/lib/cutscene/annexb.js). The visitor’s ship is not in them: it is drawn live over them.
//
//   node scripts/cutscene-film.mjs <world> [--clip <id>] [--size 1080|720] [--fps 24]
//
//   world   hogwarts (the one with films so far)
//   clip    one clip, else all of them
//   size    1080 (the default): frames at 1920 × 1080, each clip written twice, `<clip>.h264` and
//           the 1280 × 720 `<clip>-sm.h264` scaled from the same frames; 720: frames drawn at
//           1280 × 720 and only the `-sm` file written
//   fps     24
//   frames  `a-b`: draw only those frames and encode nothing, for a look (the clip’s steam, its cut)
//
// Writes, to public/films/cutscenes/<world>/:
//   <clip>.h264, <clip>-sm.h264   H.264 High, Annex B, one key frame at the start, an access unit
//     delimiter before every frame
//   <clip>.json   { id, fps, frames, width, height, codec, units: [[offset, length, key], …],
//     light, sky, sm: { width, height, units } }: the frames’ byte ranges (annexb.js), the light
//     the world had (the dev hook’s light()), the sky picture’s name, and the small cut’s own ranges
//   <clip>-sky.webp   the sky at the middle of the ship’s path through the clip, six faces of 256 px
//     in a row, in the order +x, −x, +y, −y, +z, −z, each as a camera looking that way sees it (the
//     four sides upright, +y with −z at its top, −y with +z at its top): for the ship’s reflections
// and the frames, in lab/films/<world>/<clip>/ (git-ignored; `enc/` there is what was encoded). A run that stops is resumed from the
// frames there: the page is opened again and the world’s clock run on to where they end.
//
// How a frame is made: the dev server is started, the world opened on the `high` tier in headless
// Chromium (on SwiftShader, so it is the same picture wherever it is made), the page’s clock
// faked (Playwright’s page.clock) so time moves a frame at a time and a frame takes as long as it
// takes. For each frame the camera is set from cameraAt through the world’s dev hook, the world
// is asked to settle, the clock is jumped one frame (so the world takes one step of 1/24 s and
// draws), and the canvas is read back. Nothing else of the page is shown.
//
// One world clock across the joins (the world’s animation: the water, the trees, the sky’s drift
// is each the sum of the steps it has been given): every clip is rendered at its place in the
// path, `dive-in` from T0, the branches from T0 + 3 s and the hold and the outros from T0 + 6 s.
// The clips can’t all follow one another in one page, so each gets a page of its own, and the
// grounds are stepped, undrawn, to T0 + its start, wherever the load left them. A clip has a
// page of its own too so a clip is rendered the same alone or in the run.
//
// What the film shows that the world doesn’t have, added through the hook and only here:
//   dive-in       the way cover’s puffs (jumps/cloudPuff.js’s paintPuff) as sprites in the camera’s
//                 path: the film opens in cloud and breaks out of it over the moor
//   dive-station  the Express’s steam, the same puffs tinted, filling the frame from 0.3 s before
//                 the camera’s cut to 0.3 s after it, and clearing on the arrival’s first shot
//                 (the arrival’s own station set, opened on its first shot, its veil put away)
//   dive-hold     rendered 0.5 s longer, the extra twelve frames at the clock just before it
//                 begins, and its last half second cross-faded into them: the clip is 96 frames,
//                 its last frame flows into its first and its first is where the branches end
//
// The browser: CHROMIUM or CHROME, else the machine’s own (scripts/lib/chromium.mjs), else the
// cloud’s.

import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { accessUnits } from '../src/lib/cutscene/annexb.js';

const CODEC = 'avc1.640028';
const OUT = 'public/films/cutscenes';
const LAB = 'lab/films';

// Hogwarts: where its shots are, the hour its film is lit at (the world’s own opening hour, the blue
// hour, held), where each clip stands on the world’s clock (seconds after T0), and where T0 is
// (seconds of steps the world has taken: far enough on that no load has gone past it)
const WORLDS = {
  hogwarts: {
    shots: '/src/components/cutscene/worlds/hogwarts/shots.js',
    url: '/?quality=high&calibrate=off#/hogwarts?at=lawn', // (calibrate=off: the frames are drawn at the sharpest step, set below, not a level this chip measured)
    hook: '__HOGWARTS__',
    hour: 19.9,
    t0: 40,
    starts: { 'dive-in': 0, 'dive-towers': 3, 'dive-water': 3, 'dive-hold': 6, 'dive-station': 6, 'dive-lawn': 6 },
    save: { key: 'tp-hogwarts', value: { v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } } },
  },
};

const pad = (n, w = 5) => String(n).padStart(w, '0');
const smooth = (k) => k * k * (3 - 2 * k);
const ramp = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));

// ── the frames of a clip, and what each needs ─────────────────────────────────────────────────

// the steam’s cover over `dive-station`: up before the cut, full across it, gone on the arrival’s shot
export const steamLevel = (t) => Math.min(ramp(t, 2.2, 2.65), 1 - ramp(t, 3.2, 3.4));

// Each frame: { name, t (the clip’s time the camera is at), clock (seconds after T0 the world is at) }
export function framesOf(clip, start, fps) {
  const n = Math.round(clip.seconds * fps);
  const out = [];
  // (the hold’s lead-in: the last half second of its sway at the clock before it begins, for the cross-fade)
  if (clip.id === 'dive-hold') {
    const k = Math.round(0.5 * fps);
    for (let j = 0; j < k; j++) out.push({ name: `pre-${pad(j, 2)}`, t: clip.seconds - 0.5 + j / fps, clock: start - 0.5 + j / fps });
  }
  for (let i = 0; i < n; i++) out.push({ name: pad(i), t: i / fps, clock: start + i / fps, i });
  return out;
}

// ── the page ────────────────────────────────────────────────────────────────────────────────

async function openWorld(browser, world, base, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  ctx.setDefaultNavigationTimeout(600000);
  await ctx.addInitScript(
    ([save]) => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-3d', 'on');
      set('tp-sound', 'off');
      set('tp-tour', 'skipped');
      set('tp-worlds', JSON.stringify('load'));
      set('tp-software', JSON.stringify('on'));
      set('tp-quality', JSON.stringify('high'));
      set(save.key, JSON.stringify(save.value));
      window.__tpNoShaderChecks = true;
    },
    [world.save],
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 200)}`));
  // the world loads on the page’s own clock, running; it is stood still once it is up
  await page.clock.install();
  await page.clock.resume();
  await page.goto(`${base}${world.url}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((h) => window[h] && window.__RUNTIME__?.status === 'on', world.hook, { timeout: 900000, polling: 500 });
  const spent = await page.evaluate(
    ([h, hour]) => {
      const rt = window.__RUNTIME__;
      rt.quality?.reset?.();
      rt.quality?.hold?.(36e5);
      rt.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
      rt.current?.world?.lowerQuality?.(0);
      const g = window[h].world.grounds;
      // (the seconds of steps the world has taken: its day’s hour went on from its opening hour at rate × 1/60 an hour a second)
      const seconds = ((g.clock.t - hour) * 60) / (g.clock.rate || 1);
      // (the light held at its hour, for the whole film)
      g.setHour(hour);
      g.setRate(0);
      window[h].bare();
      return seconds;
    },
    [world.hook, world.hour],
  );
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  // nothing but the world’s canvas is shown
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas[data-film] { visibility: visible !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2147483647 !important; }' });
  await page.evaluate((h) => {
    const c = window.__RUNTIME__.gfx.renderer.domElement;
    c.dataset.film = '';
    void h;
  }, world.hook);
  return { ctx, page, spent: spent + 0.05 };
}

// the world’s steps taken, undrawn, until it has had `target` seconds of them
const stepTo = (page, hook, from, target) =>
  page.evaluate(
    ([h, a, b]) => {
      const g = window[h].world.grounds;
      for (let left = b - a; left > 1e-9; ) {
        const dt = Math.min(0.05, left);
        g.step(dt, { at: null, act: false, awake: false });
        left -= dt;
      }
    },
    [hook, from, target],
  );

// ── a clip ──────────────────────────────────────────────────────────────────────────────────

async function renderClip({ browser, base, worldId, world, clip, cameraAt, shipAt, fps, width, height, frames: frames_ }) {
  const dir = join(LAB, worldId, clip.id);
  mkdirSync(dir, { recursive: true });
  const frames = framesOf(clip, world.starts[clip.id] ?? 0, fps);
  const only = typeof frames_ === 'string' ? frames_.split('-').map(Number) : null;
  const todo = frames.filter((f) => !existsSync(join(dir, `${f.name}.png`)) && (!only || (f.i >= only[0] && f.i <= only[1])));
  const skyFile = join(dir, 'sky.webp');
  const lightFile = join(dir, 'light.json');
  if (!todo.length && existsSync(skyFile) && existsSync(lightFile)) return { dir, frames };
  if (only && !todo.length) return { dir, frames };
  console.log(`${clip.id}: ${todo.length} of ${frames.length} frames to draw`);
  const t0 = Date.now();
  const { ctx, page, spent } = await openWorld(browser, world, base, width, height);
  const H = world.hook;
  let taken = spent; // the world’s steps so far, in seconds
  const canvas = page.locator('canvas[data-film]');
  // one frame of the world’s clock: the world takes a step of 1/fps and draws it
  const tick = async () => {
    await page.clock.fastForward(1000 / fps);
    taken += 1 / fps;
  };
  const advance = async (to) => {
    if (to < taken - 1e-6) throw new Error(`${clip.id}: the world is already past ${to.toFixed(3)} s (${taken.toFixed(3)})`);
    await stepTo(page, H, taken, to);
    taken = to;
  };
  const look = (cam) =>
    page.evaluate(
      async ([h, c]) => {
        const hook = window[h];
        hook.view(c.at, c.look);
        hook.camera.fov = c.fov;
        hook.camera.updateProjectionMatrix();
        await hook.settle();
        await window.__RUNTIME__.gfx.compile?.(hook.world.scene, hook.camera);
      },
      [H, cam],
    );
  const puffsPage = (on, opts) =>
    page.evaluate(
      async ([h, o, flag]) => {
        const { paintPuff } = await import('/src/components/jumps/cloudPuff.js');
        window.__puff ??= paintPuff();
        window[h].puffs(flag, { ...o, canvas: window.__puff });
        // (a new material draws nothing the frame it is first drawn, while its shader is made)
        await window.__RUNTIME__.gfx.compile?.(window[h].world.scene, window[h].camera);
      },
      [H, opts, on],
    );

  try {
    // the sky from the middle of the ship’s path, six faces; the clock it takes is made up for below
    if (!existsSync(skyFile)) {
      await advance(world.t0 - 1);
      const mid = shipAt(clip, clip.seconds / 2).at;
      const FACES = [
        [[1, 0, 0], [0, 1, 0]],
        [[-1, 0, 0], [0, 1, 0]],
        [[0, 1, 0], [0, 0, -1]],
        [[0, -1, 0], [0, 0, 1]],
        [[0, 0, 1], [0, 1, 0]],
        [[0, 0, -1], [0, 1, 0]],
      ];
      const tiles = [];
      for (const [d, up] of FACES) {
        await page.evaluate(([h, u]) => (window[h].camera.up.set(...u), null), [H, up]);
        await look({ at: mid, look: mid.map((v, i) => v + d[i]), fov: 90 });
        await tick();
        // (the middle square of the canvas: its height is the 90° of the vertical field, so its width is 90° too)
        const shot = await page.screenshot({ clip: { x: (width - height) / 2, y: 0, width: height, height } });
        tiles.push(await sharp(shot).resize(256, 256).png().toBuffer());
      }
      await page.evaluate((h) => window[h].camera.up.set(0, 1, 0), H);
      await sharp({ create: { width: 1536, height: 256, channels: 3, background: '#000' } })
        .composite(tiles.map((input, i) => ({ input, left: i * 256, top: 0 })))
        .webp({ quality: 85 })
        .toFile(skyFile);
    }
    // the clock to the clip’s first frame, less the step the first frame’s own tick takes
    const first = frames[0].clock;
    // (resumed past the first frames: the clock on past those drawn already, whose steps were taken)
    const startAt = todo.length ? todo[0].clock : first;
    await advance(world.t0 + startAt - 1 / fps);
    let light = existsSync(lightFile) ? JSON.parse(readFileSync(lightFile, 'utf8')) : null;
    let arrived = false;
    let cloud = false;
    for (const f of todo) {
      const t = f.t;
      const cam = cameraAt(clip, t);
      // `dive-station`: past the camera’s cut the arrival’s own station set is the picture
      if (clip.id === 'dive-station' && t >= 3 - 1e-6) {
        if (!arrived) {
          arrived = true;
          await page.evaluate(
            async (h) => {
              const hook = window[h];
              hook.puffs(false, { kind: 'steam' });
              hook.arrive('station');
              await hook.world.arrival.opening;
              // (the arrival’s black, put away: the film is the first shot as the world draws it, unveiled)
              const veil = hook.world.scene.children.find((o) => o.renderOrder === 10000 && o.isMesh);
              if (veil) Object.defineProperty(veil, 'visible', { get: () => false, set: () => {} });
            },
            H,
          );
        }
        // (the steam in the set, clearing on the shot: round the eye the arrival puts there, the set’s
        // shot in the frame of the set that stands 900 m under the grounds, world/arrival.js’s SETS)
        const d = [0, 1, 2].map((k) => cam.look[k] - cam.at[k]);
        const l = Math.hypot(...d);
        const eye = [cam.at[0], cam.at[1] - 900, cam.at[2]];
        await puffsPage(true, { kind: 'steam', around: eye.map((v, k) => v + (d[k] / l) * 6), level: steamLevel(t) });
        await page.evaluate(async (h) => window[h].world.arrival.opening, H);
      } else {
        // (the puffs go in before the frame is looked at, so the shader they need is made first)
        if (clip.id === 'dive-in' && !cloud) {
          cloud = true;
          await puffsPage(true, { kind: 'cloud', around: cameraAt(clip, 0).at, to: cameraAt(clip, clip.seconds).at });
        }
        if (clip.id === 'dive-station') {
          const key = cameraAt(clip, 2.8);
          const d = [0, 1, 2].map((k) => key.look[k] - key.at[k]);
          const l = Math.hypot(...d);
          await puffsPage(true, { kind: 'steam', around: key.at.map((v, k) => v + (d[k] / l) * 6), level: steamLevel(t) });
        }
        await look(cam);
      }
      if (!light) {
        light = await page.evaluate((h) => window[h].light(), H);
        writeFileSync(lightFile, JSON.stringify(light));
      }
      await tick();
      await canvas.screenshot({ path: join(dir, `${f.name}.png`) });
      if (f.i % 12 === 0 || f.name.startsWith('pre-00')) console.log(`  ${clip.id} ${f.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  } finally {
    await ctx.close();
  }
  console.log(`${clip.id}: drawn in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return { dir, frames };
}

// ── encoding ────────────────────────────────────────────────────────────────────────────────

// The frames of the film in order, as files a pattern names: `enc/00000.png` …, links to the drawn frames,
// except that the hold’s last half second is the cross-fade between its own and the lead-in frames drawn
// at the clock before it begins (a → 1 as it goes: the end of the loop is the world as it was before the
// start, so the last frame flows into the first)
async function assemble(dir, clip, fps) {
  const enc = join(dir, 'enc');
  rmSync(enc, { recursive: true, force: true });
  mkdirSync(enc);
  const n = Math.round(clip.seconds * fps);
  const k = clip.id === 'dive-hold' ? Math.round(0.5 * fps) : 0;
  for (let i = 0; i < n; i++) {
    const own = join(dir, `${pad(i)}.png`);
    const out = join(enc, `${pad(i)}.png`);
    if (i < n - k) {
      symlinkSync(join(process.cwd(), own), out);
      continue;
    }
    const j = i - (n - k);
    const a = (j + 1) / k;
    const [x, y] = await Promise.all([sharp(own).removeAlpha().raw().toBuffer({ resolveWithObject: true }), sharp(join(dir, `pre-${pad(j, 2)}.png`)).removeAlpha().raw().toBuffer()]);
    const mix = Buffer.alloc(x.data.length);
    for (let p = 0; p < mix.length; p++) mix[p] = Math.round(x.data[p] * (1 - a) + y[p] * a);
    await sharp(mix, { raw: x.info }).png().toFile(out);
  }
  return enc;
}

// (the matrix is said twice: the pixels converted with BT.709 and the stream tagged so, because the browser’s
// decoder reads an untagged stream as BT.709 and the converter would otherwise have used BT.601)
const X264 = ['-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const MATRIX = 'out_color_matrix=bt709:out_range=tv';
const AUD = ['-g', '9999', '-bsf:v', 'h264_metadata=aud=insert', '-f', 'h264'];

function encode(enc, fps, file, { small }) {
  const rate = small ? ['-vf', `scale=1280:720:${MATRIX}`, '-b:v', '1.2M', '-maxrate', '1.5M', '-bufsize', '2.5M'] : ['-vf', `scale=${MATRIX}`, '-b:v', '2.5M', '-maxrate', '3M', '-bufsize', '5M'];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(enc, '%05d.png'), ...X264, ...rate, ...AUD, file], { stdio: 'inherit' });
  const units = accessUnits(new Uint8Array(readFileSync(file)));
  return units.map((u) => [u.offset, u.length, u.key]);
}

// ── main ────────────────────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [worldId] = args._;
  const world = WORLDS[worldId];
  if (!world) {
    console.error(`usage: node scripts/cutscene-film.mjs <${Object.keys(WORLDS).join('|')}> [--clip <id>] [--size 1080|720] [--fps 24]`);
    process.exit(1);
  }
  const fps = Number(args.fps ?? 24);
  const small = String(args.size ?? '1080') === '720';
  const [width, height] = small ? [1280, 720] : [1920, 1080];
  const { createServer } = await import('vite');
  const port = Number(process.env.PORT ?? 5299);
  const server = process.env.BASE ? null : await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server?.listen();
  const base = process.env.BASE ?? `http://127.0.0.1:${port}`;
  const shots = server ? await server.ssrLoadModule(world.shots) : null;
  const shot = server ? await server.ssrLoadModule('/src/lib/cutscene/shot.js') : null;
  if (!shots || !shot) throw new Error('set no BASE: the film script loads the shots through its own server');
  const clips = Object.values(shots.CLIPS).filter((c) => typeof args.clip !== 'string' || c.id === args.clip);
  if (!clips.length) throw new Error(`no clip ${args.clip}`);
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: launchArgs({ angle: angleFor(), uncapped: true }) });
  const target = join(OUT, worldId);
  mkdirSync(target, { recursive: true });
  try {
    for (const clip of clips) {
      const { dir } = await renderClip({ browser, base, worldId, world, clip, cameraAt: shot.cameraAt, shipAt: shot.shipAt, fps, width, height, frames: args.frames });
      if (args.frames) continue;
      const enc = await assemble(dir, clip, fps);
      const index = { id: clip.id, fps, frames: Math.round(clip.seconds * fps), width: 1920, height: 1080, codec: CODEC, units: [], light: JSON.parse(readFileSync(join(dir, 'light.json'), 'utf8')), sky: `${clip.id}-sky.webp` };
      if (!small) index.units = encode(enc, fps, join(target, `${clip.id}.h264`), { small: false });
      const sm = encode(enc, fps, join(target, `${clip.id}-sm.h264`), { small: true });
      const indexFile = join(target, `${clip.id}.json`);
      const keep = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : null;
      if (small && keep) Object.assign(index, { width: keep.width, height: keep.height, units: keep.units });
      index.sm = { width: 1280, height: 720, units: sm };
      writeFileSync(indexFile, `${JSON.stringify(index)}\n`);
      writeFileSync(join(target, `${clip.id}-sky.webp`), readFileSync(join(dir, 'sky.webp')));
      console.log(`${clip.id}: ${index.frames} frames written`);
    }
  } finally {
    await browser.close();
    await server?.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
