/* global window, document */
// The films an entry cutscene plays, rendered from the world’s own engine, a frame at a time:
// each clip of a world’s dive (src/components/cutscene/worlds/<world>/shots.js) drawn along its
// camera keys, encoded as H.264 and indexed so the worker can decode it frame by frame
// (src/lib/cutscene/annexb.js). The visitor’s ship is not in them: it is drawn live over them.
//
//   node scripts/cutscene-film.mjs <world> [--clip <id>] [--size 1080|720] [--fps 24] [--frames a-b] [--look poses.json [--scene <name>] [--hour h]]
//
//   world   one of scripts/films/: the world’s table (below)
//   clip    one clip, else all of them
//   size    1080 (the default): frames at 1920 × 1080, each clip written twice, `<clip>.h264` and
//           the 1280 × 720 `<clip>-sm.h264` scaled from the same frames; 720: frames drawn at
//           1280 × 720 and only the `-sm` file written
//   fps     24
//   frames  `a-b`: draw only those frames and encode nothing, for a look (the clip’s cloud, its cut)
//   look    a JSON file of poses, [{ name, at, look, fov }]: each drawn once from the world as it opens,
//           to lab/films/<world>/look/<name>.png at 1280 × 720, and nothing else (for writing shots);
//           with --scene <name>, from that scene of the table instead; with --hour h, at that hour and
//           not the table’s (a world that keeps one: how its places look at another time of day)
//
// Writes, to public/films/cutscenes/<world>/:
//   <clip>.h264, <clip>-sm.h264   H.264 High, Annex B, one key frame at the start, an access unit
//     delimiter before every frame
//   <clip>.json   { id, fps, frames, width, height, codec, units: [[offset, length, key], …],
//     light, sky, sm: { width, height, units } }: the frames’ byte ranges (annexb.js), the light
//     the world had (the face’s light()), the sky picture’s name, and the small cut’s own ranges
//   <clip>-sky.webp   the sky at the middle of the ship’s path through the clip, six faces of 256 px
//     in a row, in the order +x, −x, +y, −y, +z, −z, each as a camera looking that way sees it (the
//     four sides upright, +y with −z at its top, −y with +z at its top): for the ship’s reflections
// and the frames, in lab/films/<world>/<clip>/ (git-ignored; `enc/` there is what was encoded). A run that stops is resumed from the
// frames there: the page is opened again and the world’s clock run on to where they end. Every run’s
// last WARM frames on the way are drawn at its first frame’s pose and not kept (warmOf), so what the
// world makes as it is first seen is made before a frame is kept.
//
// The world is reached through one face, window.__FILM__, the same for every world (lib/three/
// film.js’s filmFace, made by the world itself in development): open, step, view, settle, light,
// puffs, act. What is the world’s own is in its table, scripts/films/<world>.mjs:
//   { shots, face, url, store, ready, runtime, hour, acts, t0, starts, hold, cloud, frame, scenes, sceneOf, veil }
//     shots    the shots module’s path, as the dev server serves it
//     face     the id the world’s face goes by (default: the table’s own name)
//     url      the page the world is opened on, from the site’s root
//     store    { key: value }: the browser’s store before the page opens (a value not a string is
//              kept as JSON), on top of what every film sets (the intro seen, 3D on, sound off, the
//              world loaded without asking, software GL allowed, the high tier)
//     ready    a function run in the page, true once the world is up to be filmed; the default is
//              the face there and the runtime on (a world of the runtime’s), or the face alone
//     runtime  true for a world of the shared runtime: its quality held at the sharpest step from the
//              moment the runtime is made, and a page whose governor steps all the same refused
//              (heldStill), as a world stepped down is not stepped up again
//     hour     what open() is given: the hour the film is lit at, for a world that keeps one
//     acts     the face’s acts run once the world is open, for every frame (a lasting change the
//              film makes to the world): a name, or [name, options] (the arrival films’ ship, loaded
//              while the page’s clock still runs)
//     t0, starts  where T0 is (seconds of steps the world has taken: far enough on that no load has
//              gone past it), and where each clip stands on the world’s clock, seconds after T0
//     hold     the clip that loops (default `dive-hold`): rendered 0.5 s longer, the extra twelve
//              frames at the clock just before it begins, its last half second cross-faded into
//              them, so its last frame flows into its first
//     cloud    { clip, tint, scale } | null: the way cover’s puffs (jumps/cloudPuff.js’s paintPuff)
//              as sprites along that clip’s camera path, so the film opens in cloud and breaks out
//              of it (default: `dive-in`, the face’s own tint, scale 1)
//     frame    async ({ page, clip, t, cam, look, puffs, act, once }) → true if it placed the
//              camera itself: what the film shows that the world doesn’t have, for one frame
//              (Hogwarts’ steam over its cut to the arrival)
//     scenes   { [name]: { face, url, store, runtime, acts, t0, starts, … } }: other worlds a clip is
//              drawn from part of the way, each what differs from the table (Middle-earth’s study,
//              which its outro goes into from Hobbiton); sceneOf(clip, t) names the scene a frame
//              is drawn from, or null for the table’s own world. A clip’s frames are drawn a run of
//              one scene at a time, each run in a page of its own; its sky and light are its first
//              run’s, so a scene the ship is still in comes first
//     veil     (clip, t) → 0…1: black laid over the frame as it is read back (a cut through a door)
//
// How a frame is made: the dev server is started, the world opened on the `high` tier in headless
// Chromium (on SwiftShader, so it is the same picture wherever it is made), the page’s clock
// faked (Playwright’s page.clock) so time moves a frame at a time and a frame takes as long as it
// takes. For each frame the camera is set from cameraAt through the face, the world is asked to
// settle, the clock is jumped one frame (so the world takes one step of 1/24 s and draws), and the
// canvas is read back. Nothing else of the page is shown.
//
// One world clock across the joins (the world’s animation: the water, the trees, the sky’s drift
// is each the sum of the steps it has been given): every clip is rendered at its place in the
// path, the first from T0, the branches from T0 + its length and the hold and the outros after
// them. The clips can’t all follow one another in one page, so each gets a page of its own, and
// the world is stepped, undrawn, to T0 + its start, wherever the load left it. A clip has a page
// of its own too so a clip is rendered the same alone or in the run.
//
// The browser: CHROMIUM or CHROME, else the machine’s own (scripts/lib/chromium.mjs), else the
// cloud’s.

import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { accessUnits } from '../src/lib/cutscene/annexb.js';

const CODEC = 'avc1.640028';
const OUT = 'public/films/cutscenes';
const LAB = 'lab/films';

// the worlds with films: each one’s table is scripts/films/<world>.mjs
const FILMS = new URL('./films/', import.meta.url);
export async function worldOf(id) {
  if (!/^[a-z0-9-]+$/.test(id ?? '')) return null;
  const file = new URL(`${id}.mjs`, FILMS);
  if (!existsSync(file)) return null;
  return { hold: 'dive-hold', cloud: { clip: 'dive-in' }, store: {}, t0: 0, starts: {}, ...(await import(file.href)).default };
}
const worldsKnown = () => readdirSync(FILMS).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));

// the world a scene of the table is drawn from: the table, with what the scene says differs (null: the table’s own)
export function sceneWorld(world, worldId, name) {
  if (name == null) return { ...world, id: world.face ?? worldId };
  const scene = world.scenes?.[name];
  if (!scene) throw new Error(`${worldId}: no scene “${name}”`);
  return { ...world, store: {}, save: null, acts: [], hour: null, ready: null, runtime: false, t0: 0, starts: {}, ...scene, id: scene.face ?? `${worldId}-${name}` };
}

// a clip’s frames to draw, in runs of one scene each, in order
export function runsOf(todo, sceneOf) {
  const runs = [];
  for (const f of todo) {
    const scene = sceneOf(f.t) ?? null;
    if (runs.length && runs.at(-1).scene === scene) runs.at(-1).frames.push(f);
    else runs.push({ scene, frames: [f] });
  }
  return runs;
}

const pad = (n, w = 5) => String(n).padStart(w, '0');

// How many frames a run is warmed on before its first: drawn at its first frame’s pose with that
// frame’s own moves, and not kept, as the clock moves. A world seen afresh makes what it needs as the
// clock moves (the node renderer’s shaders, a figure’s first pose), and a frame kept straight away
// missed it: Bag End’s door and Gandalf were not in a run resumed at the door, nor the mist in
// Middle-earth’s first frame. As many as WARM, and never from before the world came up (`taken`,
// seconds) — `at` is where the first frame is drawn, on the same clock.
export const WARM = 8;
export function warmOf(at, taken, fps, most = WARM) {
  return Math.max(0, Math.min(most, Math.floor((at - 1 / fps - taken) * fps + 1e-6)));
}

// ── the frames of a clip, and what each needs ─────────────────────────────────────────────────

// Each frame: { name, t (the clip’s time the camera is at), clock (seconds after T0 the world is at) }
export function framesOf(clip, start, fps, hold = 'dive-hold') {
  const n = Math.round(clip.seconds * fps);
  const out = [];
  // (the hold’s lead-in: the last half second of its sway at the clock before it begins, for the cross-fade)
  if (clip.id === hold) {
    const k = Math.round(0.5 * fps);
    for (let j = 0; j < k; j++) out.push({ name: `pre-${pad(j, 2)}`, t: clip.seconds - 0.5 + j / fps, clock: start - 0.5 + j / fps });
  }
  for (let i = 0; i < n; i++) out.push({ name: pad(i), t: i / fps, clock: start + i / fps, i });
  return out;
}

// ── the page ────────────────────────────────────────────────────────────────────────────────

// (a runtime world’s page refused if its governor stepped: a frame drawn a rung down is not the world)
export async function heldStill(page, world) {
  if (!world.runtime) return;
  const steps = await page.evaluate(() => window.__filmSteps ?? null);
  if (steps === null) throw new Error(`${world.id}: the runtime was never held (window.__RUNTIME__ not seen)`);
  if (steps.length) throw new Error(`${world.id}: the runtime’s governor stepped (to ${steps.join(', ')}) though held: its frames would be a rung down`);
}

export async function openWorld(browser, world, base, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  ctx.setDefaultNavigationTimeout(600000);
  await ctx.addInitScript(
    ([store, runtime]) => {
      // (a world of the runtime’s: its governor held from the moment the runtime is made, as a step
      // it takes is not taken back: Middle-earth’s stages step out of their shadows and their bloom
      // and never in again, and a page loading in software GL is slow enough for it to step before
      // the world is up; every step it takes all the same is kept, for the film to refuse the page)
      if (runtime) {
        let rt;
        window.__filmSteps = [];
        Object.defineProperty(window, '__RUNTIME__', {
          configurable: true,
          get: () => rt,
          set(v) {
            rt = v;
            const q = v?.quality;
            if (!q?.frame || q.__filmHeld) return;
            q.__filmHeld = true;
            q.hold?.(36e5);
            const frame = q.frame.bind(q);
            q.frame = (now) => {
              const level = frame(now);
              if (level !== null && level !== undefined) window.__filmSteps.push(level);
              return level;
            };
          },
        });
      }
      // (each face the page sets counted: a world made again under the film sets one more)
      let face;
      window.__filmFaces = 0;
      Object.defineProperty(window, '__FILM__', {
        configurable: true,
        get: () => face,
        set(v) {
          face = v;
          if (v) window.__filmFaces += 1;
        },
      });
      const set = (k, v) => window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      set('tp-intro', '1');
      set('tp-3d', 'on');
      set('tp-sound', 'off');
      set('tp-tour', 'skipped');
      set('tp-worlds', '"load"');
      set('tp-software', '"on"');
      set('tp-quality', '"high"');
      for (const [k, v] of Object.entries(store)) set(k, v);
      window.__tpNoShaderChecks = true;
      // (the shaders a frame needs, made before it is drawn: through the runtime for its own worlds, else the face’s
      // renderer, waited on for a while only: its compileAsync asks the page’s timers whether the shaders are made,
      // and the page’s clock is stood still, so it would never answer; what it started goes on as the clock moves)
      window.__filmCompile = async () => {
        const f = window.__FILM__;
        const rt = window.__RUNTIME__;
        if (rt?.gfx?.renderer && rt.gfx.renderer === f.renderer) return rt.gfx.compile?.(f.scene, f.camera);
        const made = f.renderer?.compileAsync?.(f.scene, f.camera);
        if (!made) return undefined;
        const yielded = () => new Promise((r) => {
          const c = new MessageChannel();
          c.port1.onmessage = () => r();
          c.port2.postMessage(0);
        });
        let left = 200;
        const waited = (async () => {
          while (left-- > 0) await yielded();
        })();
        return Promise.race([made, waited]);
      };
    },
    [{ ...world.store, ...(world.save ? { [world.save.key]: world.save.value } : {}) }, Boolean(world.runtime)],
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => console.log(`  page error: ${String(e).slice(0, 200)}`));
  // the world loads on the page’s own clock, running; it is stood still once it is up
  await page.clock.install();
  await page.clock.resume();
  const opened = Date.now();
  await page.goto(`${base}${world.url}`, { waitUntil: 'domcontentloaded' });
  const ready = world.ready ?? (world.runtime ? (id) => window.__FILM__?.id === id && window.__RUNTIME__?.status === 'on' : (id) => window.__FILM__?.id === id);
  await page.waitForFunction(ready, world.id, { timeout: 900000, polling: 500 });
  console.log(`  ${world.id} up in ${((Date.now() - opened) / 1000).toFixed(0)} s`);
  await heldStill(page, world);
  const spent = await page.evaluate(
    async ([hour, runtime]) => {
      if (runtime) {
        const rt = window.__RUNTIME__;
        rt.quality?.reset?.();
        rt.quality?.hold?.(36e5);
        rt.gfx?.setRatio?.(rt.quality.ratioUnder(rt.current?.module?.ratio));
        rt.current?.world?.lowerQuality?.(0);
      }
      // (the world held for filming: its hour, its player’s things put away; the seconds of steps it has taken)
      return window.__FILM__.open({ hour });
    },
    [world.hour ?? null, Boolean(world.runtime)],
  );
  // (what the film adds to the world for every frame: the face’s acts the table names)
  for (const a of world.acts ?? []) await page.evaluate(([n, o]) => window.__FILM__.act(n, o), [].concat(a));
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  // nothing but the world’s canvas is shown
  await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas[data-film] { visibility: visible !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2147483647 !important; }' });
  await page.evaluate(() => {
    window.__FILM__.canvas.dataset.film = '';
    // (the canvas made the window’s size, as the world sees a resize)
    window.dispatchEvent(new Event('resize'));
  });
  return { ctx, page, spent: spent + 0.05 };
}

// how many times a page whose world would not take the film’s view is opened again
export const AGAIN = 4;

// the camera drawn where the film put it (`at`), on the canvas the film marked: else what is drawn is
// not the film (now and then a page’s world never takes the face’s view), and the error says so, with
// `again` set for the page to be opened again
export async function filmHeld(page, at, what) {
  const was = await page.evaluate(() => ({ at: window.__FILM__.camera.position.toArray(), canvas: document.querySelector('canvas[data-film]') === window.__FILM__.canvas, faces: window.__filmFaces, status: window.__RUNTIME__?.status ?? null, live: window.__RUNTIME__?.current?.world ? window.__RUNTIME__.current.world === window.__HOGWARTS__?.world : null }));
  const off = Math.hypot(...was.at.map((v, k) => v - at[k]));
  if (was.canvas && off <= 1e-3) return;
  const e = new Error(`${what}: the camera drawn is not the film’s (${off.toFixed(1)} m off${was.canvas ? '' : ', another canvas'}; the runtime ${was.status}, ${was.faces} faces set, the face’s world ${was.live === null ? 'unknown' : was.live ? 'the live one' : 'not the live one'})`);
  e.again = true;
  throw e;
}

// the world’s steps taken, undrawn, until it has had `target` seconds of them
export const stepTo = (page, from, target) =>
  page.evaluate(
    ([a, b]) => {
      for (let left = b - a; left > 1e-9; ) {
        const dt = Math.min(0.05, left);
        window.__FILM__.step(dt);
        left -= dt;
      }
    },
    [from, target],
  );

// ── a clip ──────────────────────────────────────────────────────────────────────────────────

async function renderClip({ browser, base, worldId, world, clip, cameraAt, shipAt, fps, width, height, frames: frames_ }) {
  const dir = join(LAB, worldId, clip.id);
  mkdirSync(dir, { recursive: true });
  const frames = framesOf(clip, world.starts[clip.id] ?? 0, fps, world.hold);
  const only = typeof frames_ === 'string' ? frames_.split('-').map(Number) : null;
  const todoNow = () => frames.filter((f) => !existsSync(join(dir, `${f.name}.png`)) && (!only || (f.i >= only[0] && f.i <= only[1])));
  const todo = todoNow();
  const skyFile = join(dir, 'sky.webp');
  const lightFile = join(dir, 'light.json');
  if (!todo.length && existsSync(skyFile) && existsSync(lightFile)) return { dir, frames };
  if (only && !todo.length) return { dir, frames };
  console.log(`${clip.id}: ${todo.length} of ${frames.length} frames to draw`);
  const t0 = Date.now();
  // (a clip drawn from more than one world, a run of frames from each: the table’s scenes; a page that
  // would not take the film’s view opened again, from the frames not yet drawn)
  for (let tries = 1, left = todo; left.length; tries++, left = todoNow()) {
    try {
      for (const run of runsOf(left, (t) => world.sceneOf?.(clip, t) ?? null)) {
        const w = sceneWorld(world, worldId, run.scene);
        if (run.scene) console.log(`  ${clip.id}: ${run.frames.length} frames from the ${run.scene}`);
        await drawRun({ browser, base, w, world, clip, cameraAt, shipAt, fps, width, height, dir, run: run.frames, skyFile, lightFile, t0 });
      }
    } catch (e) {
      if (!e.again || tries >= AGAIN) throw e;
      console.log(`  ${e.message}: opened again`);
    }
  }
  console.log(`${clip.id}: drawn in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return { dir, frames };
}

// one run of a clip’s frames, from one world, in a page of its own
async function drawRun({ browser, base, w, world, clip, cameraAt, shipAt, fps, width, height, dir, run, skyFile, lightFile, t0 }) {
  const { ctx, page, spent } = await openWorld(browser, w, base, width, height);
  if (process.env.FILM_DIAG) console.log('  DIAG open', JSON.stringify(await page.evaluate(() => window.__FILM__.groundStats?.() ?? null)));
  let taken = spent; // the world’s steps so far, in seconds
  const canvas = page.locator('canvas[data-film]');
  // one frame of the world’s clock: the world takes a step of 1/fps and draws it
  const tick = async () => {
    await page.clock.fastForward(1000 / fps);
    taken += 1 / fps;
  };
  const advance = async (to) => {
    if (to < taken - 1e-6) throw new Error(`${clip.id}: the world is already past ${to.toFixed(3)} s (${taken.toFixed(3)})`);
    await stepTo(page, taken, to);
    taken = to;
  };
  const look = (cam) =>
    page.evaluate(async (c) => {
      const f = window.__FILM__;
      f.view(c.at, c.look, c.fov);
      await f.settle();
      await window.__filmCompile();
    }, cam);
  const puffs = (on, opts) =>
    page.evaluate(
      async ([o, flag]) => {
        const { paintPuff } = await import('/src/components/jumps/cloudPuff.js');
        window.__puff ??= paintPuff();
        window.__FILM__.puffs(flag, { ...o, canvas: window.__puff });
        // (a new material draws nothing the frame it is first drawn, while its shader is made; a set taken
        // away needs none, and a compile then left Hogwarts’ arrival black on its first frame)
        if (flag) await window.__filmCompile();
      },
      [opts, on],
    );
  const act = (name, o) => page.evaluate(([n, x]) => window.__FILM__.act(n, x), [name, o ?? null]);
  // (what a world’s frame() does once a clip, kept by name)
  const done = new Set();
  const once = async (name, fn) => {
    if (done.has(name)) return;
    done.add(name);
    await fn();
  };

  try {
    // the sky from the middle of the ship’s path, six faces; the clock it takes is made up for below
    if (!existsSync(skyFile)) {
      await advance(w.t0 - 1);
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
        await page.evaluate((u) => (window.__FILM__.camera.up.set(...u), null), up);
        await look({ at: mid, look: mid.map((v, i) => v + d[i]), fov: 90 });
        await tick();
        // (the middle square of the canvas: its height is the 90° of the vertical field, so its width is 90° too)
        const shot = await page.screenshot({ clip: { x: (width - height) / 2, y: 0, width: height, height } });
        tiles.push(await sharp(shot).resize(256, 256).png().toBuffer());
      }
      await page.evaluate(() => window.__FILM__.camera.up.set(0, 1, 0));
      await sharp({ create: { width: 1536, height: 256, channels: 3, background: '#000' } })
        .composite(tiles.map((input, i) => ({ input, left: i * 256, top: 0 })))
        .webp({ quality: 85 })
        .toFile(skyFile);
    }
    // the clock to the run’s first frame, less the step the first frame’s own tick takes (a scene’s own
    // clock: where the clip stands on it, `starts`, and the frame’s time in the clip)
    const first = run[0];
    const startAt = first.name.startsWith('pre-') ? first.clock : (w.starts[clip.id] ?? 0) + first.t;
    const warm = warmOf(w.t0 + startAt, taken, fps);
    await advance(w.t0 + startAt - (1 + warm) / fps);
    let light = existsSync(lightFile) ? JSON.parse(readFileSync(lightFile, 'utf8')) : null;
    const cloud = w.cloud?.clip === clip.id ? w.cloud : null;
    // a frame set up: the clip’s moves, then the camera
    const setUp = async (t) => {
      const cam = cameraAt(clip, t);
      // (the puffs go in before the frame is looked at, so the shader they need is made first)
      if (cloud) await once('cloud', () => puffs(true, { kind: 'cloud', around: cameraAt(clip, 0).at, to: cameraAt(clip, clip.seconds).at, tint: cloud.tint ?? null, scale: cloud.scale ?? 1 }));
      const placed = world.frame ? await world.frame({ page, clip, t, cam, cameraAt, look, puffs, act, once }) : false;
      if (!placed) await look(cam);
      return placed ? null : cam.at;
    };
    for (let k = 0; k < warm; k++) {
      await setUp(first.t);
      await tick();
    }
    for (const f of run) {
      const t = f.t;
      const at = await setUp(t);
      if (!light) {
        light = await page.evaluate(() => window.__FILM__.light());
        writeFileSync(lightFile, JSON.stringify(light));
      }
      await tick();
      if (at) await filmHeld(page, at, `${clip.id} ${f.name}`);
      await heldStill(page, w);
      if (process.env.FILM_DIAG) console.log('  DIAG', f.name, JSON.stringify(await page.evaluate(() => window.__FILM__.groundStats?.() ?? null)));
      const file = join(dir, `${f.name}.png`);
      const veil = Math.min(1, Math.max(0, world.veil?.(clip, t) ?? 0));
      if (veil > 0) {
        const png = await canvas.screenshot();
        const { width: pw, height: ph } = await sharp(png).metadata();
        await sharp(png)
          .composite([{ input: { create: { width: pw, height: ph, channels: 4, background: { r: 0, g: 0, b: 0, alpha: veil } } } }])
          .png()
          .toFile(file);
      } else await canvas.screenshot({ path: file });
      if (f.i % 12 === 0 || f.name.startsWith('pre-00')) console.log(`  ${clip.id} ${f.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  } finally {
    await ctx.close();
  }
}

// ── a look ──────────────────────────────────────────────────────────────────────────────────

// each pose drawn once, from the world as it opens: for writing a world’s shots
async function lookAround({ browser, base, worldId, world, poses, scene = null }) {
  const dir = join(LAB, worldId, 'look');
  mkdirSync(dir, { recursive: true });
  const w = sceneWorld(world, worldId, scene);
  const { ctx, page } = await openWorld(browser, w, base, 1280, 720);
  try {
    if (w.t0) await stepTo(page, 0, Math.min(w.t0, 2));
    for (const [i, p] of poses.entries()) {
      await page.evaluate(async (c) => {
        const f = window.__FILM__;
        f.view(c.at, c.look, c.fov ?? 50);
        await f.settle();
        await window.__filmCompile();
      }, p);
      await page.clock.fastForward(1000 / 24);
      const name = p.name ?? pad(i, 2);
      await page.locator('canvas[data-film]').screenshot({ path: join(dir, `${name}.png`) });
      console.log(`  ${name}`);
    }
  } finally {
    await ctx.close();
  }
}

// ── encoding ────────────────────────────────────────────────────────────────────────────────

// The frames of the film in order, as files a pattern names: `enc/00000.png` …, links to the drawn frames,
// except that the hold’s last half second is the cross-fade between its own and the lead-in frames drawn
// at the clock before it begins (a → 1 as it goes: the end of the loop is the world as it was before the
// start, so the last frame flows into the first)
async function assemble(dir, clip, fps, hold) {
  const enc = join(dir, 'enc');
  rmSync(enc, { recursive: true, force: true });
  mkdirSync(enc);
  const n = Math.round(clip.seconds * fps);
  const k = clip.id === hold ? Math.round(0.5 * fps) : 0;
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
  const world = await worldOf(worldId);
  if (!world) {
    console.error(`usage: node scripts/cutscene-film.mjs <${worldsKnown().join('|')}> [--clip <id>] [--size 1080|720] [--fps 24] [--frames a-b] [--look poses.json [--scene <name>] [--hour h]]`);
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
  if (typeof args.look === 'string') {
    if (args.hour != null) world.hour = Number(args.hour);
    const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: launchArgs({ angle: angleFor(), uncapped: true }) });
    try {
      await lookAround({ browser, base, worldId, world, poses: JSON.parse(readFileSync(args.look, 'utf8')), scene: typeof args.scene === 'string' ? args.scene : null });
    } finally {
      await browser.close();
      await server?.close();
    }
    return;
  }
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
      const enc = await assemble(dir, clip, fps, world.hold);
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
