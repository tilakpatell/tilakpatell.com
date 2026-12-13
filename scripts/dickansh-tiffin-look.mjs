/* global window, document */
// The Tiffin House as a visitor meets it, and whether anything in it flickers:
// pictures from fixed spots on the court, at its step, at its doors, through its
// glass, from the mansion's side and inside its hall and kitchen, and at each
// spot the frame drawn again and again for one instant (the clock held, `render(0, T)`):
// anything that changes between those frames changes with no time passing, a
// flicker by definition (a shadow drawn one frame in three, a light or a
// transparent's order that flips, surfaces fighting in depth). Then a walk
// through the front doors and back, a frame each 1/30 s on the clock by hand,
// the mean lightness of each frame and the biggest jump between two.
//
//   node scripts/dickansh-tiffin-look.mjs [--tiers low,mid,high] [--size 1280x720]
//     [--spots across,step,doors,glass,mansion,hall,kitchen] [--walk] [--swing] [--calm] [--shots <dir>] [--out <file.json>]
//
// For each spot: `still`, the mean change in a pixel's lightness (0 to 255)
// over six frames of one instant against the first, `pops` the share of
// pixels that changed by more than a tenth in any of them, and `where`, the
// box on the screen (in tenths of the frame) the changed pixels fall in; then
// `flips`, with the camera still and the clock running (ten frames 1/30 s
// apart), the share of pixels that jump by more than a tenth and straight
// back the next frame, up then down or down then up: a flicker, where what
// moves smoothly (people, a fan) moves on and doesn't come back, and
// `flipsAt` their box. With --shots the picture and, where anything changed
// or flipped, a map of where. It seals
// the same made-up museum as scripts/dickansh-cost.mjs and puts the owner's
// sealed.json back. Software GL: pictures and counts, not frame times.
//
// With --swing: from the step, the front doors shut, you walk up to them out
// of your own eyes and the frame is drawn every 1/30 s for 1.6 s as they open:
// `flips` in each 0.4 s of it (a leaf still creeping to its stop crawls its
// stiles across the pixels, up and back), and `rest`, the seconds until the
// leaves last moved. A measure at the doors with the leaves at rest is the
// spots' `doors`; this one is the swing's own.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiers = opt('tiers', 'mid').split(',');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const shots = opt('shots', null);
const out = opt('out', null);
const walkThrough = args.includes('--walk');
const swing = args.includes('--swing');
const calm = args.includes('--calm'); // (the party's no-flashing switch on: its beat no longer kicks the glow)
const PORT = 5197;
let base = process.env.BASE;

// where a visitor stands, and which way they look (the walk's yaw: π/2 down −x,
// −π/2 down +x, at the house), `first` out of their own eyes, `pitch` the look up (−) or down
const SPOTS = {
  across: { x: 8, z: 77, yaw: -Math.PI / 2 },
  step: { x: 20.5, z: 76.2, yaw: -Math.PI / 2 },
  doors: { x: 22.4, z: 78, yaw: -Math.PI / 2, first: true },
  glass: { x: 22.6, z: 73, yaw: -Math.PI / 2, first: true },
  mansion: { x: 12, z: 60, yaw: -2.25 },
  hall: { x: 31.5, z: 77.2, yaw: Math.PI / 2, first: true },
  kitchen: { x: 34.2, z: 76.5, yaw: -Math.PI / 2, first: true },
};
const only = opt('spots', Object.keys(SPOTS).join(',')).split(',');

const SEALED = 'src/components/dickansh/sealed.json';
const PROPS = 'glasses snacks reel speech cereal laptop shoe clapper briefcase bag heart tv question'.split(' ');
const PASS = 'test pass';
const museum = () => {
  const wings = ['Early days', 'The films', 'The friends'];
  const exhibits = PROPS.map((prop, i) => ({ id: `ex${i}`, wing: wings[i % 3], title: `Exhibit ${i + 1}, the ${prop}`, blurb: `A made-up plaque for the ${prop}.`, items: ['The first thing'], prop }));
  return { museum: 'The Measuring Museum', motto: 'Counted, not guessed', exhibits, doc: { title: 'The list', lines: exhibits.map((e, i) => ({ t: `${i + 1}. ${e.title}`, x: i })) }, tribute: { title: 'For a friend', lines: ['A line'], from: 'The measure' } };
};
const original = readFileSync(SEALED);
const restore = () => writeFileSync(SEALED, original);
process.on('exit', restore);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));
const plain = join(tmpdir(), `dickansh-tiffin-look-${process.pid}.json`);
writeFileSync(plain, JSON.stringify(museum()));
if (spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', plain, PASS], { stdio: 'inherit' }).status !== 0) throw new Error('the test museum would not seal');

let vite = null;
if (!base) {
  base = `http://localhost:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

// in the page: the frame drawn `n` times for one instant; what changed between them, and where
const STILL = async ({ T, n, png }) => {
  const v = window.__dickansh;
  const canvas = document.querySelector('canvas.scene-canvas') ?? document.querySelector('canvas');
  const w = canvas.width;
  const h = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = w;
  c2.height = h;
  const g = c2.getContext('2d', { willReadFrequently: true });
  const grab = () => {
    v.render(0, T);
    g.clearRect(0, 0, w, h);
    g.drawImage(canvas, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return L;
  };
  for (let k = 0; k < 3; k++) v.render(0, T);
  const shot = png ? (v.render(0, T), canvas.toDataURL('image/png')) : null;
  const a = grab();
  const most = new Float32Array(w * h);
  let sum = 0;
  for (let k = 1; k < n; k++) {
    const b = grab();
    for (let i = 0; i < a.length; i++) {
      const e = Math.abs(a[i] - b[i]);
      sum += e;
      if (e > most[i]) most[i] = e;
    }
  }
  let pops = 0;
  const box = [w, 0, h, 0];
  for (let i = 0; i < most.length; i++)
    if (most[i] > 25.5) {
      pops += 1;
      const x = i % w;
      const y = Math.floor(i / w);
      box[0] = Math.min(box[0], x);
      box[1] = Math.max(box[1], x);
      box[2] = Math.min(box[2], y);
      box[3] = Math.max(box[3], y);
    }
  let map = null;
  if (png && pops > 0) {
    const img = g.createImageData(w, h);
    for (let i = 0; i < most.length; i++) {
      const m = Math.min(255, most[i] * 4);
      img.data[i * 4] = m;
      img.data[i * 4 + 1] = a[i] * 0.3;
      img.data[i * 4 + 2] = a[i] * 0.3;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    map = c2.toDataURL('image/png');
  }
  // the clock running, the camera where it is: what jumps and comes straight back
  const T1 = T + 1000;
  const run = [];
  for (let k = 0; k < 10; k++) {
    v.render(1000 / 30, T1 + (k * 1000) / 30);
    g.clearRect(0, 0, w, h);
    g.drawImage(canvas, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    run.push(L);
  }
  const flip = new Uint8Array(w * h);
  for (let k = 1; k < run.length - 1; k++)
    for (let i = 0; i < flip.length; i++) {
      const a1 = run[k][i] - run[k - 1][i];
      const a2 = run[k + 1][i] - run[k][i];
      if (Math.abs(a1) > 25.5 && Math.abs(a2) > 25.5 && Math.sign(a1) !== Math.sign(a2)) flip[i] = 1;
    }
  let flips = 0;
  const fbox = [w, 0, h, 0];
  for (let i = 0; i < flip.length; i++)
    if (flip[i]) {
      flips += 1;
      const x = i % w;
      const y = Math.floor(i / w);
      fbox[0] = Math.min(fbox[0], x);
      fbox[1] = Math.max(fbox[1], x);
      fbox[2] = Math.min(fbox[2], y);
      fbox[3] = Math.max(fbox[3], y);
    }
  let flipMap = null;
  if (png && flips > 0) {
    const img = g.createImageData(w, h);
    for (let i = 0; i < flip.length; i++) {
      img.data[i * 4] = flip[i] ? 255 : run[0][i] * 0.3;
      img.data[i * 4 + 1] = run[0][i] * 0.3;
      img.data[i * 4 + 2] = run[0][i] * 0.3;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    flipMap = c2.toDataURL('image/png');
  }
  const tenth = (p, s) => +((p / s) * 10).toFixed(1);
  return {
    w,
    h,
    still: +(sum / (a.length * (n - 1))).toFixed(3),
    pops: +((pops / a.length) * 100).toFixed(3),
    where: pops ? [tenth(box[0], w), tenth(box[1], w), tenth(box[2], h), tenth(box[3], h)] : null,
    flips: +((flips / flip.length) * 100).toFixed(3),
    flipsAt: flips ? [tenth(fbox[0], w), tenth(fbox[1], w), tenth(fbox[2], h), tenth(fbox[3], h)] : null,
    shot,
    map,
    flipMap,
  };
};

// in the page: walk `secs` with the stick pushed, a frame each `ms` on the clock by hand; each frame's mean lightness
const WALK = async ({ secs, ms, T0 }) => {
  const v = window.__dickansh;
  const canvas = document.querySelector('canvas.scene-canvas') ?? document.querySelector('canvas');
  const c2 = document.createElement('canvas');
  const w = 160;
  const h = Math.round((canvas.height / canvas.width) * 160);
  c2.width = w;
  c2.height = h;
  const g = c2.getContext('2d', { willReadFrequently: true });
  const mean = () => {
    g.drawImage(canvas, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let s = 0;
    for (let i = 0; i < w * h; i++) s += 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return s / (w * h);
  };
  v.manual(true);
  const rows = [];
  let T = T0;
  v.party.stick(0, 1);
  for (let k = 0; k < Math.round((secs * 1000) / ms); k++) {
    T += ms;
    v.step(ms, T);
    const at = v.party.where();
    rows.push({ x: +(at?.x ?? 0).toFixed(2), L: +mean().toFixed(2) });
  }
  v.party.stick(0, 0);
  v.manual(false);
  let jump = { d: 0, at: null };
  for (let k = 1; k < rows.length; k++) {
    const d = Math.abs(rows[k].L - rows[k - 1].L);
    if (d > jump.d) jump = { d: +d.toFixed(2), at: rows[k].x };
  }
  return { rows, jump };
};

// in the page: the doors opening as you come up to them, a frame each 1/30 s; flips a window of `win`
// frames, and when the leaves last moved
const SWING = async ({ T, frames, win }) => {
  const v = window.__dickansh;
  const canvas = document.querySelector('canvas.scene-canvas') ?? document.querySelector('canvas');
  const w = canvas.width;
  const h = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = w;
  c2.height = h;
  const g = c2.getContext('2d', { willReadFrequently: true });
  const leaves = [];
  v.scene.traverse((o) => o.isInstancedMesh && o.name === 'tiffin-door' && leaves.push(o));
  const pose = () => leaves.map((o) => Array.from(o.instanceMatrix.array).join(',')).join('|');
  let was = pose();
  let rest = 0;
  const L = [null, null];
  const flips = [];
  let flip = new Uint8Array(w * h);
  for (let k = 0; k < frames; k++) {
    v.step(1000 / 30, T + (k * 1000) / 30);
    const now = pose();
    if (now !== was) rest = ((k + 1) * 1) / 30;
    was = now;
    g.clearRect(0, 0, w, h);
    g.drawImage(canvas, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    const cur = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) cur[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    if (L[0] && L[1] && k % win !== 0 && k % win !== 1)
      for (let i = 0; i < cur.length; i++) {
        const a1 = L[1][i] - L[0][i];
        const a2 = cur[i] - L[1][i];
        if (Math.abs(a1) > 25.5 && Math.abs(a2) > 25.5 && Math.sign(a1) !== Math.sign(a2)) flip[i] = 1;
      }
    [L[0], L[1]] = [L[1], cur];
    if ((k + 1) % win === 0) {
      let n = 0;
      for (let i = 0; i < flip.length; i++) n += flip[i];
      flips.push(+((n / flip.length) * 100).toFixed(3));
      flip = new Uint8Array(w * h);
    }
  }
  return { flips, rest: +rest.toFixed(2), leaves: leaves.length };
};

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ uncapped: true }) });
if (shots) mkdirSync(shots, { recursive: true });
const results = {};
try {
  for (const tier of tiers) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript((pass) => {
      sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
      let view = null;
      Object.defineProperty(window, '__dickansh', {
        configurable: true,
        get: () => view,
        set(x) {
          if (x) x.lowerQuality = () => {};
          if (x) queueMicrotask(() => x.hold?.());
          view = x;
        },
      });
    }, PASS);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`  (page error: ${String(e.message).slice(0, 300)})`));
    page.on('console', (m) => m.type() === 'error' && console.log(`  (console: ${m.text().slice(0, 400)})`));
    const d = (fn, arg) => page.evaluate(fn, arg);
    const settle = async (ms = 6000) => {
      await page.waitForTimeout(ms);
      await d(async () => {
        const v = window.__dickansh;
        const count = () => {
          let n = 0;
          v.scene.traverse((o) => (n += o.visible ? 1 : 0));
          return n;
        };
        let was = -1;
        let since = performance.now();
        const t0 = performance.now();
        while (performance.now() - since < 4000 && performance.now() - t0 < 120000) {
          const n = count();
          if (n !== was) [was, since] = [n, performance.now()];
          await new Promise((r) => setTimeout(r, 250));
        }
      });
      await d(async () => {
        const t0 = performance.now();
        while ((window.__tpGuardPending?.() ?? 0) > 0 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 250));
      });
    };
    console.log(`at ${tier}, ${W} × ${H}`);
    await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 240000 });
    await settle(8000);
    await d(() => {
      window.__gateScene = window.__dickansh.scene;
      window.__dickansh.hero(true);
    });
    await page.waitForFunction(() => window.__dickansh.mode === 'party', null, { timeout: 120000 });
    await page.waitForFunction(() => window.__dickansh.scene && window.__dickansh.scene !== window.__gateScene, null, { timeout: 240000 });
    await settle(15000);
    // (up to the house first, as a visitor comes: its life is built within 45 m)
    await d(() => window.__dickansh.party.walk(true, { x: 10, z: 70, yaw: -Math.PI / 2 }));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek(), null, { timeout: 240000 }).catch(() => {});
    await settle(10000);
    if (calm) await d(() => window.__dickansh.party.calm(true));
    let first = false;
    for (const id of only) {
      const s = SPOTS[id];
      if (!s) continue;
      await d((at) => window.__dickansh.party.walk(true, at), { x: s.x, z: s.z, yaw: s.yaw });
      if (Boolean(s.first) !== first) first = await d(() => window.__dickansh.party.first());
      await settle(5000);
      const r = await d(STILL, { T: 600000, n: 6, png: Boolean(shots) });
      if (shots && r.shot) writeFileSync(join(shots, `${tier}-${W}-${id}.png`), Buffer.from(r.shot.split(',')[1], 'base64'));
      if (shots && r.map) writeFileSync(join(shots, `${tier}-${W}-${id}-flicker.png`), Buffer.from(r.map.split(',')[1], 'base64'));
      if (shots && r.flipMap) writeFileSync(join(shots, `${tier}-${W}-${id}-flips.png`), Buffer.from(r.flipMap.split(',')[1], 'base64'));
      delete r.shot;
      delete r.map;
      delete r.flipMap;
      (results[tier] ??= {})[id] = r;
      console.log(`  ${id.padEnd(8)} still ${String(r.still).padStart(7)}  pops ${String(r.pops).padStart(7)}%  where ${JSON.stringify(r.where)}  flips ${String(r.flips).padStart(7)}%  at ${JSON.stringify(r.flipsAt)}`);
    }
    if (swing) {
      // (from the step, the doors let shut, then up to them out of your own eyes)
      if (first) first = await d(() => window.__dickansh.party.first());
      await d(() => window.__dickansh.party.walk(true, { x: 19.6, z: 78, yaw: -Math.PI / 2 }));
      await settle(3000);
      await d(() => {
        const v = window.__dickansh;
        for (let k = 0; k < 120; k++) v.render(1000 / 30, 700000 + (k * 1000) / 30);
      });
      if (!first) first = await d(() => window.__dickansh.party.first());
      // (the loop's own frames stopped, so the swing starts on the first frame drawn)
      await d(() => window.__dickansh.manual(true));
      await d((at) => window.__dickansh.party.walk(true, at), { x: SPOTS.doors.x, z: SPOTS.doors.z, yaw: SPOTS.doors.yaw });
      const r = await d(SWING, { T: 705000, frames: 48, win: 12 });
      await d(() => window.__dickansh.manual(false));
      (results[tier] ??= {}).swing = r;
      console.log(`  swing    flips each 0.4 s ${JSON.stringify(r.flips)}%  the leaves last moved at ${r.rest} s`);
    }
    if (first) await d(() => window.__dickansh.party.first());
    if (walkThrough) {
      // through the front doors and on into the hall, then back out the way you came
      for (const [name, at] of [
        ['in', { x: 19.5, z: 78, yaw: -Math.PI / 2 }],
        ['out', { x: 29, z: 78, yaw: Math.PI / 2 }],
      ]) {
        await d((a) => window.__dickansh.party.walk(true, a), at);
        await settle(4000);
        const r = await d(WALK, { secs: 3, ms: 1000 / 30, T0: 700000 });
        (results[tier] ??= {})[`walk-${name}`] = r;
        console.log(`  walk ${name.padEnd(4)} biggest jump in mean lightness ${r.jump.d} at x ${r.jump.at}`);
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  restore();
}
if (out) writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
process.exit(0);
