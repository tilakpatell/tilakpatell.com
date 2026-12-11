/* global window, document */
// The arrival films (src/components/cutscene/arrivalFilm.js plays them, in a page’s own video
// element): a ship flown down into a world and set down there, or brought down hard, drawn from the
// world itself with the ship set into its scene (lib/three/filmShip.js, through the world’s film face,
// lib/three/film.js). The films open on what was filmed before them, kept: their first `from` seconds
// of orbit, burn and cloud, and their sound; from there on, through a cross-fade at the cloud’s
// whitest, each frame is the world’s.
//
//   node scripts/arrival-film.mjs <world> [--film <id>] [--frames a-b] [--every n] [--hour h] [--shine k]
//
//   world   a table of scripts/films/ with `arrivals` (below)
//   film    one film, else all of them
//   frames  `a-b`: draw only those frames (the film’s own numbers, 24 a second) and encode nothing;
//           with --every n, only every nth of them, for a look over the whole film
//   hour    the world’s hour, for a look at another (the table’s own, else)
//   shine   how strongly the ship reflects the world, for a look at another (the table’s, else)
//
// The table’s `arrivals`: { shots, ship, file, env, shine, cloud }
//   shots   the module, as the dev server serves it, whose ARRIVALS are the films (each { id, from,
//           seconds, camera, ship, gear, glow, cloud, crashed? }) and which has trackAt, shakeAt,
//           smokeAt, dustAt and scarAt (src/components/cutscene/worlds/hogwarts/arrivals.js)
//   ship    the ship’s model, from the site’s root
//   file    (id) → the film’s path from the repository’s root: what is kept is read from it, and
//           what is made written over it
//   env     [x, y, z]: where the world is taken in a cube for the ship’s reflections
//   shine   (hour) → how strongly the ship reflects it (filmShip.js’s; 1 if none)
//   cloud   the cloud’s puffs’ scale (film.js’s kind 'cloud')
//
// Frames are kept in lab/films/<world>-arrival/<id>/ (git-ignored): `open/` the kept ones, as the
// film had them, `audio.m4a` its sound, `NNNNN.png` the world’s, `enc/` what was encoded. A run that
// stops is resumed from the frames there. The film is written as H.264 High at level 3.1
// (avc1.64001f, what arrivalFilm.js asks the browser for), 1280 × 720, 24 a second, with its sound
// as it was, moov first so it plays as it loads.
//
// How a frame is made is the entry films’ (scripts/cutscene-film.mjs): the world opened in headless
// Chromium on SwiftShader, its runtime held at the sharpest step, its clock faked and moved a frame
// at a time, and the canvas read back. The world’s clock is its T0 plus the film’s time.

import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { heldStill, openWorld, stepTo, warmOf, worldOf } from './cutscene-film.mjs';

const FPS = 24;
const [W, H] = [1280, 720];
// the cross-fade from the kept frames into the world’s: frames, from the first drawn
export const BLEND = 10;
// how many times a page that would not take the film's view is opened again
const AGAIN = 4;
const pad = (n) => String(n).padStart(5, '0');

// the film’s frames: the kept ones before `from`, the world’s from there to its end
export function framesOf(film, fps = FPS) {
  const first = Math.round(film.from * fps);
  const n = Math.round(film.seconds * fps);
  return { first, n, kept: first + BLEND };
}

// which of the world’s frames to draw: those not drawn yet, within `a-b`, every nth
export function todoOf({ first, n }, { has = () => false, frames = null, every = 1 } = {}) {
  const [a, b] = frames ? frames.split('-').map(Number) : [first, n - 1];
  const out = [];
  for (let i = Math.max(first, a); i <= Math.min(n - 1, b); i++) if ((i - first) % every === 0 && !has(i)) out.push(i);
  return out;
}

// the kept frames and the sound, read once from the film as it stands
function keep(file, dir, { kept }) {
  const open = join(dir, 'open');
  if (!existsSync(join(open, `${pad(kept - 1)}.png`))) {
    mkdirSync(open, { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-frames:v', String(kept), '-start_number', '0', join(open, '%05d.png')]);
  }
  const audio = join(dir, 'audio.m4a');
  if (!existsSync(audio)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-vn', '-c:a', 'copy', audio]);
  return { open, audio };
}

async function draw({ browser, base, world, arrivals, shots, shot, film, dir, todo, hour, shine }) {
  const w = { ...world, hour, acts: [...(world.acts ?? []), ['ship', { url: arrivals.ship }]] };
  const { ctx, page, spent } = await openWorld(browser, w, base, W, H);
  let taken = spent;
  const tick = async () => {
    await page.clock.fastForward(1000 / FPS);
    taken += 1 / FPS;
  };
  const t0 = Date.now();
  try {
    await page.evaluate(([e, k]) => window.__FILM__.act('ship', { env: e, shine: k }), [arrivals.env, shine]);
    // the cloud the camera comes out of, along its way
    const cloudFrom = shot.cameraAt(film, film.from).at;
    const cloudTo = shot.cameraAt(film, film.cloud.to).at;
    const frame = async (i) => {
      const t = i / FPS;
      const s = shot.shipAt(film, t);
      const cam = shot.cameraAt(film, t);
      const shake = shots.shakeAt(film, t);
      const at = cam.at.map((v, k) => v + shake[k]);
      const look = cam.look.map((v, k) => v + shake[k] * 0.6);
      const sets = [
        ['smoke', shots.smokeAt(film, t)],
        ['dust', shots.dustAt(film, t)],
      ];
      await page.evaluate(
        async ([pose, scar, cloud, puffSets, view]) => {
          const f = window.__FILM__;
          const { paintPuff } = await import('/src/components/jumps/cloudPuff.js');
          window.__puff ??= paintPuff();
          f.puffs(cloud.on, { kind: 'cloud', around: cloud.from, to: cloud.to, scale: cloud.scale, canvas: window.__puff });
          for (const [kind, list] of puffSets) f.puffs(list.length > 0, { kind, list, canvas: window.__puff });
          await f.act('ship', pose);
          await f.act('ship', { scar });
          f.view(view.at, view.look, view.fov);
          await f.settle();
          await window.__filmCompile();
        },
        [
          { ...s, gear: shots.trackAt(film.gear, t), glow: shots.trackAt(film.glow, t) },
          shots.scarAt(film, t),
          { on: t < film.cloud.to, from: cloudFrom, to: cloudTo, scale: arrivals.cloud ?? 1 },
          sets,
          { at, look, fov: cam.fov },
        ],
      );
      return at;
    };
    // (the camera drawn where the film put it, on the canvas it marked: else what is drawn is not the film)
    // (a page whose world never takes the film's view, now and then, is refused and opened again: main)
    const held = async (i, at) => {
      const was = await page.evaluate(() => ({ at: window.__FILM__.camera.position.toArray(), canvas: document.querySelector('canvas[data-film]') === window.__FILM__.canvas, frames: window.__filmFrames, status: window.__RUNTIME__?.status ?? null, faces: window.__filmFaces, live: window.__RUNTIME__?.current?.world ? window.__RUNTIME__.current.world === window.__HOGWARTS__?.world : null }));
      const off = Math.hypot(...was.at.map((v, k) => v - at[k]));
      if (was.canvas && off <= 1e-3) return;
      const e = new Error(`${film.id} ${pad(i)}: the camera drawn is not the film’s (${off.toFixed(1)} m off${was.canvas ? '' : ', another canvas'}; ${was.frames} frames run, the runtime ${was.status}, ${was.faces} faces set, the face’s world ${was.live === null ? 'unknown' : was.live ? 'the live one' : 'not the live one'})`);
      e.again = true;
      throw e;
    };
    // (the page's frames counted, to say whether its loop runs)
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.__filmFrames = 0;
      window.requestAnimationFrame = (cb) => raf((now) => {
        window.__filmFrames += 1;
        cb(now);
      });
    });
    // the clock to the first frame, warmed on frames not kept (cutscene-film.mjs’s warmOf)
    const first = todo[0] / FPS;
    const warm = warmOf(w.t0 + first, taken, FPS);
    await stepTo(page, taken, w.t0 + first - (1 + warm) / FPS);
    taken = w.t0 + first - (1 + warm) / FPS;
    for (let k = 0; k < warm; k++) {
      await frame(todo[0]);
      await tick();
    }
    for (const i of todo) {
      const want = w.t0 + i / FPS - 1 / FPS;
      if (want > taken + 1e-6) {
        await stepTo(page, taken, want);
        taken = want;
      }
      const at = await frame(i);
      await tick();
      await held(i, at);
      await heldStill(page, w);
      // (a page the dev server reloaded, a module it had not seen before found, is the world afresh: refused)
      if (!(await page.evaluate(() => Boolean(document.querySelector('canvas[data-film]'))))) throw new Error(`${film.id}: the page was reloaded under the film; run it again`);
      await page.locator('canvas[data-film]').screenshot({ path: join(dir, `${pad(i)}.png`) });
      if (i % 24 === 0) console.log(`  ${film.id} ${pad(i)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  } finally {
    await ctx.close();
  }
}

// the film in order: the kept frames, the cross-fade, the world’s
async function assemble(dir, open, { first, n }) {
  const enc = join(dir, 'enc');
  rmSync(enc, { recursive: true, force: true });
  mkdirSync(enc);
  for (let i = 0; i < n; i++) {
    const out = join(enc, `${pad(i)}.png`);
    if (i < first) symlinkSync(join(process.cwd(), open, `${pad(i)}.png`), out);
    else if (i >= first + BLEND) symlinkSync(join(process.cwd(), dir, `${pad(i)}.png`), out);
    else {
      const a = (i - first + 1) / (BLEND + 1);
      const [x, y] = await Promise.all([sharp(join(open, `${pad(i)}.png`)).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true }), sharp(join(dir, `${pad(i)}.png`)).removeAlpha().raw().toBuffer()]);
      const mix = Buffer.alloc(x.data.length);
      for (let p = 0; p < mix.length; p++) mix[p] = Math.round(x.data[p] * (1 - a) + y[p] * a);
      await sharp(mix, { raw: x.info }).png().toFile(out);
    }
  }
  return enc;
}

function encode(enc, audio, file) {
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(enc, '%05d.png'), '-i', audio, '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '3.1', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-b:v', '4M', '-maxrate', '5M', '-bufsize', '8M', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', file],
    { stdio: 'inherit' },
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [worldId] = args._;
  const world = await worldOf(worldId);
  if (!world?.arrivals) {
    const known = readdirSync(new URL('./films/', import.meta.url)).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
    console.error(`usage: node scripts/arrival-film.mjs <${known.join('|')}> [--film <id>] [--frames a-b] [--every n] [--hour h] [--shine k]  (a world with arrivals)`);
    process.exit(1);
  }
  world.id = world.face ?? worldId;
  const arrivals = world.arrivals;
  const hour = args.hour != null ? Number(args.hour) : world.hour;
  const shine = args.shine != null ? Number(args.shine) : (arrivals.shine?.(hour) ?? 1);
  const { createServer } = await import('vite');
  const port = Number(process.env.PORT ?? 5297);
  const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: launchArgs({ angle: angleFor(), uncapped: true }) });
  try {
    const shots = await server.ssrLoadModule(arrivals.shots);
    const shot = await server.ssrLoadModule('/src/lib/cutscene/shot.js');
    const films = Object.values(shots.ARRIVALS).filter((f) => typeof args.film !== 'string' || f.id === args.film);
    if (!films.length) throw new Error(`no film ${args.film}`);
    for (const film of films) {
      const look = [args.hour != null ? `h${args.hour}` : null, args.shine != null ? `s${args.shine}` : null].filter(Boolean).join('-');
      const dir = join('lab/films', `${worldId}-arrival`, look ? `${film.id}-${look}` : film.id);
      mkdirSync(dir, { recursive: true });
      const at = framesOf(film);
      const { open, audio } = keep(arrivals.file(film.id), join('lab/films', `${worldId}-arrival`, film.id), at);
      const todo = () => todoOf(at, { has: (i) => existsSync(join(dir, `${pad(i)}.png`)), frames: typeof args.frames === 'string' ? args.frames : null, every: Number(args.every ?? 1) });
      console.log(`${film.id}: ${todo().length} frames to draw, at ${hour}`);
      for (let tries = 1; todo().length; tries++) {
        try {
          await draw({ browser, base, world, arrivals, shots, shot, film, dir, todo: todo(), hour, shine });
        } catch (e) {
          if (!e.again || tries >= AGAIN) throw e;
          console.log(`  ${e.message}: opened again`);
        }
      }
      if (args.frames || look) continue;
      const enc = await assemble(dir, open, at);
      encode(enc, audio, arrivals.file(film.id));
      console.log(`${film.id}: written to ${arrivals.file(film.id)}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
