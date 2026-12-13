/* global window, document */
// How sharp and how steady Dickansh's world draws, place by place and tier by
// tier: the same frame drawn twice with the clock held still (what moves by
// itself), then again with the camera turned half a pixel (what crawls as you
// look round: aliased edges, unfiltered textures, depth fighting), each
// measured in the page off the canvas.
//
//   node scripts/dickansh-frames.mjs [--tiers low,mid,high] [--places gate,island,...] [--shots <dir>] [--out <file.json>]
//   (places: gate, island, exhibit, island-foot, party, porch, party-foot, tiffin-hall, tiffin-station)
//
// For each place: `crawl`, the mean change in a pixel's lightness (0 to 255)
// between the frame half a pixel over and the first frame slid sideways by
// the part of a pixel that fits it best (`slide`), so what slides as it
// should isn't counted and what pops is, and `pops`, the share of pixels
// left out by more than a tenth (a pixel flipping between two surfaces, or a
// texel aliasing); `still`, the same between two frames of the
// same instant (should be 0: anything there is the scene's own noise); and
// `detail`, the mean size of the lightness's second difference over the
// lower half of the frame (the ground: higher is sharper, when crawl is not
// higher with it). With --shots, the frame as a PNG.
//
// It seals the same made-up museum as scripts/dickansh-cost.mjs (and puts
// the owner's sealed.json back), drives the scene through its dev hook
// (`window.__dickansh`: `hold`, `aim`, `nudge`, `render`), each frame drawn for the
// same instant (`render(0, T)`), all three in one task so no frame of the
// page's own comes between, so the frames compared differ only by the
// camera. Software GL: counts, not frame times.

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
const tiers = opt('tiers', 'low,mid,high').split(',');
const only = opt('places', null)?.split(',');
const shots = opt('shots', null);
const out = opt('out', null);
const PORT = 5198;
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
const plain = join(tmpdir(), `dickansh-frames-${process.pid}.json`);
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

// in the page: three frames of one instant (as it is, again, and turned
// `nudge` radians), their differences and the first frame's detail
const MEASURE = async ({ nudge, T, yaw, png }) => {
  const v = window.__dickansh;
  if (yaw != null) v.aim(yaw);
  const canvas = document.querySelector('canvas.scene-canvas') ?? document.querySelector('canvas');
  const w = canvas.width;
  const h = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = w;
  c2.height = h;
  const g = c2.getContext('2d', { willReadFrequently: true });
  const grab = (rad) => {
    v.nudge(rad);
    v.render(0, T);
    g.clearRect(0, 0, w, h);
    g.drawImage(canvas, 0, 0);
    v.nudge(0);
    const d = g.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return L;
  };
  // (a frame or two first, so anything held back by the frame guard is in)
  for (let k = 0; k < 3; k++) v.render(0, T);
  const a = grab(0);
  const shot = png ? (v.render(0, T), canvas.toDataURL('image/png')) : null;
  const b = grab(0);
  const c = grab(nudge);
  const diff = (x, y) => {
    let sum = 0;
    let pops = 0;
    for (let i = 0; i < x.length; i++) {
      const e = Math.abs(x[i] - y[i]);
      sum += e;
      if (e > 25.5) pops += 1;
    }
    return { mean: sum / x.length, pops: pops / x.length };
  };
  // (what a frame turned a hair should be: the first, slid sideways by a part
  // of a pixel; the part fitted, least squares, and only what's left over
  // counted, so a sharp texture that slides as it should isn't, and an edge or
  // a texel that pops is)
  const slid = (x, y) => {
    let num = 0;
    let den = 0;
    for (let r = 0; r < h; r++)
      for (let q = 1; q < w; q++) {
        const i = r * w + q;
        const dx = x[i - 1] - x[i];
        num += (y[i] - x[i]) * dx;
        den += dx * dx;
      }
    const k = den > 0 ? num / den : 0;
    let sum = 0;
    let pops = 0;
    for (let r = 0; r < h; r++)
      for (let q = 1; q < w; q++) {
        const i = r * w + q;
        const e = Math.abs(y[i] - x[i] - k * (x[i - 1] - x[i]));
        sum += e;
        if (e > 25.5) pops += 1;
      }
    const n = h * (w - 1);
    return { mean: sum / n, pops: pops / n, k };
  };
  let lap = 0;
  let n = 0;
  for (let y = Math.floor(h / 2) + 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap += Math.abs(4 * a[i] - a[i - 1] - a[i + 1] - a[i - w] - a[i + w]);
      n += 1;
    }
  const still = diff(a, b);
  const crawl = slid(a, c);
  return { w, h, still: +still.mean.toFixed(3), crawl: +crawl.mean.toFixed(3), pops: +(crawl.pops * 100).toFixed(3), slide: +crawl.k.toFixed(3), detail: +(lap / n).toFixed(3), shot };
};

// the orbit's yaw for each place drawn from it (the island turns by itself while idle)
const AIM = { gate: 0, island: 0.6, exhibit: null };

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ uncapped: true }) });
if (shots) mkdirSync(shots, { recursive: true });
const results = {};
try {
  for (const tier of tiers) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript((pass) => {
      sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
      let view = null;
      Object.defineProperty(window, '__dickansh', {
        configurable: true,
        get: () => view,
        set(x) {
          // (the watchdog held off, as the cost measure holds it: software GL would trip it part way)
          if (x) x.lowerQuality = () => {};
          // (and its sharpness held where it starts: lower, the frames compared wouldn't be the same size)
          if (x) queueMicrotask(() => x.hold?.());
          view = x;
        },
      });
    }, PASS);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`  (page error: ${String(e.message).slice(0, 300)})`));
    page.on('console', (m) => m.type() === 'error' && console.log(`  (console: ${m.text().slice(0, 300)})`));
    const d = (fn, arg) => page.evaluate(fn, arg);
    const settle = async (ms = 6000) => {
      await page.waitForTimeout(ms);
      // (until the scene holds still: what's built after its files arrive, the walkers and the props)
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
    const want = (id) => !only || only.includes(id);
    const take = async (id) => {
      if (!want(id)) return;
      const r = await d(MEASURE, { nudge: 0.0005, T: 600000, yaw: AIM[id], png: Boolean(shots) });
      if (r.shot && shots) writeFileSync(join(shots, `${tier}-${id}.png`), Buffer.from(r.shot.split(',')[1], 'base64'));
      delete r.shot;
      (results[tier] ??= {})[id] = r;
      console.log(`  ${tier} ${id.padEnd(12)} crawl ${String(r.crawl).padStart(7)}  pops ${String(r.pops).padStart(7)}%  slide ${r.slide}  still ${String(r.still).padStart(6)}  detail ${r.detail}`);
    };
    console.log(`at ${tier}`);
    await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 }); // (a dev server's first load can take a while)
    await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 240000 });
    await settle(15000);
    await d(() => window.__dickansh.snap());
    await take('gate');
    await d(() => window.__dickansh.enter());
    await page.waitForFunction(() => window.__dickansh.mode === 'universe', null, { timeout: 120000 });
    await settle(8000);
    await d(() => window.__dickansh.snap());
    await take('island');
    await d(() => {
      window.__dickansh.focus(0);
    });
    await settle(3000);
    await d(() => window.__dickansh.snap());
    await take('exhibit');
    await d(() => {
      const v = window.__dickansh;
      v.walk(false);
      v.focus(-1);
      v.walk('island');
    });
    await settle(8000);
    await take('island-foot');
    await d(() => window.__dickansh.walk(false));
    if (['party', 'party-foot', 'porch', 'tiffin-hall', 'tiffin-station'].some(want)) {
      await d(() => window.__dickansh.leave());
      await page.waitForFunction(() => window.__dickansh.mode === 'gate', null, { timeout: 60000 });
      await d(() => {
        window.__gateScene = window.__dickansh.scene;
        window.__dickansh.hero(true);
      });
      await page.waitForFunction(() => window.__dickansh.mode === 'party', null, { timeout: 120000 });
      // (the party's own scene drawn, not the gate's still under it while the venue builds)
      await page.waitForFunction(() => window.__dickansh.scene && window.__dickansh.scene !== window.__gateScene, null, { timeout: 240000 });
      await settle(25000);
      await take('party');
      if (want('porch')) {
        // (on foot before the mansion's front, ten metres off: the façade's plaster, close)
        await d(() => window.__dickansh.party.walk(true, { x: 6, z: -22, yaw: 0 }));
        await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
        await settle(12000);
        await take('porch');
        await d(() => window.__dickansh.party.walk(false));
      }
        if (want('party-foot')) {
        await d(() => window.__dickansh.party.walk(true));
        await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
        await settle(15000);
        await take('party-foot');
          }
      // the Tiffin House: up to it first, as a visitor comes (its life is built within 45 m), then
      // on foot in its hall, then at the tawa's close-up on a day as the Owner (the cost script's)
      if (want('tiffin-hall') || want('tiffin-station')) {
        await d(() => window.__dickansh.party.walk(true, { x: 10, z: 60, yaw: -Math.PI / 2 }));
        await page.waitForFunction(() => window.__dickansh.party.tiffin.peek(), null, { timeout: 240000 }).catch(() => {});
        await d(() => window.__dickansh.party.walk(true, { x: 28.5, z: 76.5, yaw: -Math.PI / 2 }));
        await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'walk', null, { timeout: 120000 }).catch(() => {});
        await settle(15000);
        await take('tiffin-hall');
        if (want('tiffin-station')) {
          await d(() => {
            window.__dickansh.party.tiffin.act('owner');
            window.__dickansh.party.tiffin.act('station:tawa');
          });
          await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'station', null, { timeout: 120000 }).catch(() => {});
          await settle(12000); // (and the camera's ease over the worktop)
          await take('tiffin-station');
          await d(() => {
            window.__dickansh.party.tiffin.back();
            window.__dickansh.party.tiffin.act('quit');
          });
        }
        await d(() => window.__dickansh.party.walk(false));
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
