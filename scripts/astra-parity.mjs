/* global window, requestAnimationFrame */
// Astra against Astra: the yardstick every "is it Astra's picture?" claim is
// held to (the route study's pull request 3; docs/superpowers/evidence/
// astra-1to1/README.md). This is the reference leg alone: it shoots the
// shipped explorer (public/astra/explorer, the pinned build
// scripts/astra-explorer.mjs verifies) and measures how exactly that
// reference repeats itself, which sets the line a later leg (Astra's
// renderer hosted in the site) must clear.
//
// How a frame is held still. The page puts its handle on `window.astra` just
// before its first frame; a setter planted before the page's script runs
// stops the clock there (`setRate(0)`), so no simulated time has passed when
// the first frame is drawn and none passes after. Each camera is then: the
// body looked up by its address (`astra.lookup`), the page's own instant
// arrival (`astra.nav.select(body, preset, true)`), the graphics mode set
// (`state.graphics`), the page's own loop left to draw until two frames a
// few apart are the same picture (its maps are in; found at Eco first, where
// a draw is cheap, then at the mode asked for), and then Astra's frame
// object (`state.last`) drawn again by Astra's own draw (`view.draw(frame)`)
// and the canvas read in the same task. That redraw is the reference.
// (The window.astra / nav route is the orbit lane's; the clock trap and the
// settle are this script's.)
//
// What is measured, per camera and mode:
//   redraw: the same frame drawn twice in one page (does a draw repeat itself?)
//   rerun:  the same camera in a second page load (does a visit repeat itself?)
// each as PSNR over RGB, the share of pixels more than 16/255 off, and the
// worst pixel (scripts/astra-parity/line.mjs). The floor is the worst of
// them; the line is passLine(floor).
//
//   node scripts/astra-parity.mjs [--out lab/astra-parity] [--cameras a,b] [--modes Ultra,Eco]
//     [--runs 2] [--view 1280x720] [--ground-wait 600] [--evidence <folder>]
//   --evidence: also report.json, each camera's frame numbers, and a JPEG of each reference
//     (quality 88) into the folder, for the pages
//
// Through a dev server it starts itself (Vite, port 5194) and Chromium's
// software GL unless CHROME_ARGS says otherwise; lab/* is git-ignored.
// Exit codes: 0 measured, 1 a camera could not be shot, 2 could not run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { CAMERAS, MODES, presetOf } from './astra-parity/cameras.mjs';
import { floorOf, measure, passLine } from './astra-parity/line.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const OUT = arg('out', 'lab/astra-parity');
const RUNS = Number(arg('runs', 2));
const [W, H] = arg('view', '1280x720').split('x').map(Number);
const GROUND_WAIT = Number(arg('ground-wait', 600)) * 1000;
const EVIDENCE = arg('evidence', '');
const only = (list, key, all) => (arg(list, '') ? all.filter((x) => arg(list, '').split(',').includes(key(x))) : all);
const cameras = only('cameras', (c) => c.name, CAMERAS);
const modes = only('modes', (m) => m, MODES);
const PORT = Number(process.env.PORT ?? 5194);
const GL = (process.env.CHROME_ARGS ?? '--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --enable-webgl').split(' ');

// before the page's own script: the clock stopped the moment the page hands itself over
const TRAP = () => {
  Object.defineProperty(window, 'astra', {
    configurable: true,
    set(v) {
      Object.defineProperty(window, 'astra', { value: v, writable: true, configurable: true });
      v.setRate(0);
      window.__astraHeld = { date: v.state.date };
    },
  });
};

// in the page: one camera at one mode, settled, its frame redrawn twice and read
async function shootInPage({ camera, mode, groundWait, presetSrc }) {
  const a = window.astra;
  const s = a.state;
  const frames = (n) =>
    new Promise((done) => {
      let k = 0;
      const f = () => (++k >= n ? done() : requestAnimationFrame(f));
      requestAnimationFrame(f);
    });
  const body = a.lookup(camera.address);
  if (!body) return { skipped: `no body at ${camera.address}` };
  // (the page's own arrival first: where it would put the camera for this body)
  a.nav.select(body, null, true);
  const arrival = { a: s.a, b: s.b, h: s.h };
  const preset = new Function('camera', 'radius', 'arrival', `return (${presetSrc})(camera, radius, arrival);`)(camera, body.r, arrival);
  if (camera.ground) {
    const t0 = performance.now();
    while (!a.view.terrainReady && performance.now() - t0 < groundWait) await frames(4);
    if (!a.view.terrainReady) return { skipped: `the ground program was not ready after ${Math.round(groundWait / 1000)} s`, body: { id: body.id, name: body.name, kind: body.kind } };
  }
  const read = () => {
    a.view.draw(s.last);
    return a.canvas.toDataURL('image/png');
  };
  const here = () => s.last && s.last.obj === body && !s.jump && !s.last.preparing;
  // settled: the frame is this body's, nothing is being prepared, and two reads a few frames apart are one
  // picture. Found first at Eco, where a draw is cheap, so the body's maps are in before the mode asked
  // for is drawn at all; then again at that mode, where a draw under software GL can take a minute
  s.graphics = 'Eco';
  a.nav.select(body, preset, true);
  let last = null;
  let settled = false;
  let tries = 0;
  for (; tries < 40 && !settled; tries++) {
    await frames(3);
    if (!here()) continue;
    const now = read();
    settled = now === last;
    last = now;
  }
  if (settled && mode !== 'Eco') {
    s.graphics = mode;
    settled = false;
    last = null;
    for (let k = 0; k < 6 && !settled; k++, tries++) {
      await frames(2);
      if (!here() || s.last.quality !== s.quality || s.last.dpr !== s.dpr) continue;
      const now = read();
      settled = now === last;
      last = now;
    }
  }
  if (!settled) return { skipped: 'the picture never stood still', body: { id: body.id, name: body.name, kind: body.kind } };
  const t0 = performance.now();
  const one = read();
  const ms = performance.now() - t0;
  const two = read();
  const f = s.last;
  const arr = (v) => (v?.toArray ? v.toArray() : v?.elements ? [...v.elements] : v);
  return {
    one,
    two,
    ms,
    tries,
    body: { id: body.id, name: body.name, kind: body.kind, radius: body.r },
    frame: { w: f.w, h: f.h, dpr: f.dpr, quality: f.quality, exposure: f.exposure, starPower: f.starPower, clouds: f.clouds, time: f.time, dayNumber: f.dayNumber, clearance: f.clearance, shift: f.shift, day: f.day, eye: arr(f.eye), view: arr(f.view), local: arr(f.local), scale: arr(f.scale), light: arr(f.light), pos: arr(f.pos) },
    state: { date: s.date, rate: s.rate, a: s.a, b: s.b, h: s.h, heading: s.heading, look: s.look, graphics: s.graphics, fov: s.fov },
    canvas: [a.canvas.width, a.canvas.height],
  };
}

const png = (url) => Buffer.from(url.split(',')[1], 'base64');
const raw = async (buf) => {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
};
const round = (m) => ({ psnr: Number.isFinite(m.psnr) ? Number(m.psnr.toFixed(2)) : 'identical', off: Number(m.off.toFixed(6)), worst: m.worst });

let vite;
let browser;
let bad = 0;
try {
  const { createServer } = await import('vite');
  vite = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1', watch: null }, logLevel: 'error' });
  await vite.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: GL });
} catch (e) {
  console.error(`could not run: ${e.message}`);
  await vite?.close();
  process.exit(2);
}

const rows = [];
const shots = new Map(); // `${camera}-${mode}` → [{ one, two, result }] a run
let renderer = '';
try {
  for (let run = 0; run < RUNS; run++) {
    const dir = `${OUT}/run-${run + 1}`;
    mkdirSync(dir, { recursive: true });
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error(`page error: ${String(e).slice(0, 300)}`));
    await page.addInitScript(TRAP);
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${PORT}/astra/explorer/index.html`);
    await page.waitForFunction(() => window.astra?.ready, null, { timeout: 600000, polling: 1000 });
    renderer = await page.evaluate(() => {
      const gl = window.astra.canvas.getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    console.log(`run ${run + 1}: the explorer ready in ${Math.round((Date.now() - t0) / 1000)} s`);
    for (const camera of cameras)
      for (const mode of modes) {
        const key = `${camera.name}-${mode}`;
        const result = await page.evaluate(shootInPage, { camera, mode, groundWait: GROUND_WAIT, presetSrc: presetOf.toString() });
        if (result.skipped) {
          console.log(`skip ${key}: ${result.skipped}`);
          if (run === 0) rows.push({ camera: camera.name, mode, skipped: result.skipped, body: result.body ?? null });
          continue;
        }
        const [one, two] = [png(result.one), png(result.two)];
        writeFileSync(`${dir}/${key}.png`, one);
        delete result.one;
        delete result.two;
        shots.set(key, [...(shots.get(key) ?? []), { one, two, result }]);
        console.log(`shot ${key} (run ${run + 1}): ${result.body.name}, ${result.canvas.join(' × ')}, a draw ${Math.round(result.ms)} ms, settled in ${result.tries} tries`);
      }
    await page.close();
  }

  for (const camera of cameras)
    for (const mode of modes) {
      const key = `${camera.name}-${mode}`;
      const runs = shots.get(key);
      if (!runs?.length) continue;
      const first = runs[0];
      const redraw = round(measure(await raw(first.one), await raw(first.two)));
      const rerun = runs[1] ? round(measure(await raw(first.one), await raw(runs[1].one))) : null;
      // (the same state both times, or the rerun measured two cameras, not one)
      const sameState = runs[1] ? JSON.stringify(first.result.state) === JSON.stringify(runs[1].result.state) && JSON.stringify(first.result.frame) === JSON.stringify(runs[1].result.frame) : null;
      rows.push({ camera: camera.name, mode, what: camera.what, body: first.result.body, canvas: first.result.canvas, drawMs: Math.round(first.result.ms), redraw, rerun, sameState, state: first.result.state, frame: first.result.frame });
      console.log(`${key.padEnd(22)} redraw ${JSON.stringify(redraw)} | rerun ${JSON.stringify(rerun)} | same frame numbers ${sameState}`);
      if (EVIDENCE) {
        mkdirSync(EVIDENCE, { recursive: true });
        await sharp(first.one).jpeg({ quality: 88 }).toFile(`${EVIDENCE}/${key}.jpg`);
      }
    }
} catch (e) {
  bad += 1;
  console.error(e);
} finally {
  await browser?.close();
  await vite?.close();
}

const num = (m) => ({ psnr: m.psnr === 'identical' ? Infinity : m.psnr, off: m.off, worst: m.worst });
const measured = rows.filter((r) => !r.skipped);
const pairs = measured.flatMap((r) => [r.redraw, r.rerun].filter(Boolean).map(num));
const floor = floorOf(pairs);
const line = passLine(floor);
const show = (v) => (Number.isFinite(v) ? Number(v.toFixed(2)) : 'identical');
const report = {
  made: new Date().toISOString(),
  explorer: 'public/astra/explorer (scripts/astra-explorer.mjs --verify)',
  renderer,
  view: [W, H],
  runs: RUNS,
  floor: { psnr: show(floor.psnr), off: floor.off, worst: floor.worst },
  line: { psnr: Number(line.psnr.toFixed(2)), off: line.off },
  rows,
};
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/report.json`, `${JSON.stringify(report, null, 1)}\n`);
if (EVIDENCE) writeFileSync(`${EVIDENCE}/report.json`, `${JSON.stringify(report, null, 1)}\n`);
console.log(`floor ${JSON.stringify(report.floor)} → line: PSNR ≥ ${report.line.psnr} dB, no more than ${(100 * line.off).toFixed(2)}% of pixels over 16/255`);
if (rows.some((r) => r.skipped)) bad += 1;
process.exit(bad ? 1 : 0);
