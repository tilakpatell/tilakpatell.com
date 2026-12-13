/* global window, document, Image, ImageData */
// What flickers out of doors at the party at Granby Ct, place by place and
// tier by tier: a run of frames with the camera held still and the party's
// clock going on (`still`: what flickers by itself, the leaves in the wind,
// the lights, two surfaces fighting), and a run with the clock held and the
// camera turned a little each frame (`pan`: what crawls or pops as you look
// round: a cut-out edge shimmering, a model swapped for its lighter cut, a
// far line fighting the road). In each, a pixel counts when it changes one
// way and straight back (scripts/lib/flicker.mjs, tested); smooth motion,
// the dancers' and the camera's, doesn't.
//
//   node scripts/dickansh-flicker.mjs [--tiers low,mid,high] [--places party,foot,court,street] [--frames 16] [--shots <dir>] [--out <file.json>]
//
// For each place and run: `share`, the per cent of the frame's pixels that
// reversed at least once, and `mean`, reversals a pixel a frame (per
// thousand), and the worst eighth of the frame by cell. With --shots, the
// first frame and its heat map (the pixels that reversed, in red).
//
// It seals the same made-up museum as scripts/dickansh-cost.mjs (and puts the
// owner's sealed.json back), runs the scene's clock by hand (dev hooks
// `manual`, `step`, `render`, `nudge`, `aim`) and holds its sharpness and its
// watchdog. Software GL: counts and pictures, not frame times.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';
import { cells, heat, reversals } from './lib/flicker.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiers = opt('tiers', 'low,mid,high').split(',');
const only = opt('places', null)?.split(',');
const shots = opt('shots', null);
const out = opt('out', null);
const N = Number(opt('frames', 16));
const PORT = 5197;
let base = process.env.BASE;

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
const plain = join(tmpdir(), `dickansh-flicker-${process.pid}.json`);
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

// the places: the party's overview from its orbit, held at a yaw, and on foot (where, and facing which way: 0 is toward the house)
const PLACES = [
  { id: 'party', what: 'the overview, held', yaw: 0 },
  { id: 'side', what: 'the overview from the west lawn, the horizon behind', yaw: -1.2 },
  { id: 'foot', what: 'on foot on the carpet, toward the house', at: { x: 0, z: 30, yaw: 0 } },
  { id: 'lawn', what: 'on foot on the east lawn, toward the hedge and the palms', at: { x: 30, z: 20, yaw: -Math.PI / 2 } },
  { id: 'house', what: 'on foot in the court, before the west house’s door', at: { x: -21, z: 81.5, yaw: Math.PI / 2 } },
  { id: 'court', what: 'on foot in the court, toward the neighbours', at: { x: 0, z: 70, yaw: Math.PI } },
  { id: 'street', what: 'on foot in the street, toward the mela', at: { x: 2, z: 120, yaw: Math.PI } },
  { id: 'back', what: 'on foot in the street, back toward the gate', at: { x: 2, z: 140, yaw: 0 } },
];

// in the page: `n` frames, each its lightness, either with the clock going on (`still`) or the camera turned a hair more each (`pan`)
const RUN = async ({ n, kind, T, png }) => {
  const v = window.__dickansh;
  const canvas = document.querySelector('canvas.scene-canvas') ?? document.querySelector('canvas');
  const w = canvas.width;
  const h = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = w;
  c2.height = h;
  const g = c2.getContext('2d', { willReadFrequently: true });
  const frames = [];
  let first = null;
  let now = T;
  v.manual(true);
  try {
    for (let k = 0; k < 3; k++) v.step(16.7, (now += 16.7));
    for (let k = 0; k < n; k++) {
      if (kind === 'pan') {
        v.nudge(k * 0.0012);
        v.step(0, now);
      } else v.step(16.7, (now += 16.7));
      g.clearRect(0, 0, w, h);
      g.drawImage(canvas, 0, 0);
      v.nudge(0);
      const d = g.getImageData(0, 0, w, h).data;
      if (!first && png) first = c2.toDataURL('image/png');
      // (its lightness a byte a pixel, sent back as base64: a run is a few MB, not a list of millions)
      const L = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) L[i] = Math.round(0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]);
      let bin = '';
      for (let i = 0; i < L.length; i += 0x8000) bin += String.fromCharCode.apply(null, L.subarray(i, i + 0x8000));
      frames.push(btoa(bin));
    }
  } finally {
    v.nudge(0);
    v.manual(false);
  }
  return { w, h, frames, first };
};

const toPng = async (page, rgba, w, h) =>
  page.evaluate(
    ({ px, w, h }) => {
      const bin = atob(px);
      const a = new Uint8ClampedArray(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').putImageData(new ImageData(a, w, h), 0, 0);
      return c.toDataURL('image/png');
    },
    { px: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).toString('base64'), w, h },
  );

// a PNG's pixels, read back in the page
const rgbaOf = async (page, url) =>
  Buffer.from(
    await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let bin = '';
      for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
      return btoa(bin);
    }, url),
    'base64',
  );

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ uncapped: true }) });
if (shots) mkdirSync(shots, { recursive: true });
const results = {};
try {
  for (const tier of tiers) {
    // (small enough that a run's frames come back from the page in one piece)
    const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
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
    console.log(`at ${tier}`);
    await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 240000 });
    await settle(8000);
    await d(() => {
      window.__gateScene = window.__dickansh.scene;
      window.__dickansh.hero(true);
    });
    await page.waitForFunction(() => window.__dickansh.mode === 'party', null, { timeout: 120000 });
    await page.waitForFunction(() => window.__dickansh.scene && window.__dickansh.scene !== window.__gateScene, null, { timeout: 240000 });
    await settle(25000);
    // (no flashing: the strobe and the drops would be counted as flicker, and they're meant)
    await d(() => window.__dickansh.party.calm(true));
    for (const place of PLACES) {
      if (only && !only.includes(place.id)) continue;
      if (place.at) {
        await d((at) => window.__dickansh.party.walk(true, at), place.at);
        await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
        await settle(10000);
      } else {
        await d(() => window.__dickansh.party.walk(false));
        await d((yaw) => window.__dickansh.aim(yaw), place.yaw);
        await settle(6000);
      }
      for (const kind of ['still', 'pan']) {
        const r = await d(RUN, { n: N, kind, T: 600000, png: Boolean(shots) && kind === 'still' });
        const frames = r.frames.map((f) => Float32Array.from(Buffer.from(f, 'base64')));
        const firstPx = r.first ? await rgbaOf(page, r.first) : null;
        const rev = reversals(frames);
        const worst = cells(rev.count, r.w, r.h, 8).slice(0, 8);
        const row = { share: +(rev.share * 100).toFixed(3), mean: +(rev.mean * 1000).toFixed(3), worst: worst.map((c) => [c.x, c.y, +(c.share * 100).toFixed(1)]) };
        ((results[tier] ??= {})[place.id] ??= { what: place.what })[kind] = row;
        console.log(`  ${tier} ${place.id.padEnd(7)} ${kind.padEnd(5)} share ${String(row.share).padStart(7)}%  mean ${String(row.mean).padStart(7)}‰  worst ${row.worst.slice(0, 3).map((c) => c.join(',')).join(' ')}`);
        if (shots) {
          const save = async (name, rgba) => writeFileSync(join(shots, `${tier}-${place.id}-${name}.png`), Buffer.from((await toPng(page, rgba, r.w, r.h)).split(',')[1], 'base64'));
          if (r.first) writeFileSync(join(shots, `${tier}-${place.id}-frame.png`), Buffer.from(r.first.split(',')[1], 'base64'));
          // (the heat map over the first frame of the still run, for both)
          results[tier][place.id].first ??= firstPx;
          const under = results[tier][place.id].first;
          if (under) await save(`${kind}-heat`, heat(under, rev.count, r.w, r.h));
        }
      }
      delete results[tier][place.id].first;
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  restore();
}
if (out) writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
process.exit(0);
