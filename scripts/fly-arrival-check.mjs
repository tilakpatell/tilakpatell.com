/* global window, document, requestAnimationFrame */
// A browser check of a generated planet's arrival in the planet flight (expanse/flight/arrive/):
// the seeded way in a flight flies when the page is asked for one, a crash, a smooth arrival or a skim,
// from the first frame to its hand-over. Not scripts/arrival-check.mjs, which checks the map-to-world
// way cover (jumps/WayCover.jsx) before any world draws; not scripts/landing-check.mjs, which sets the
// universe's ship down on a planet's foot scene (universe/landings/), or with --surface times a galaxy
// world's landing. This one flies the flight's own arrival on the flight's own ground.
//
// With the dev server up (npx vite --port 5173, or PORT=5188 for another). ?arrival= on the address
// is the dev server's alone, so it needs the dev server, not a build:
//   OUT=/tmp/arrivals node scripts/fly-arrival-check.mjs [--cases crash-slope,skim] [--sizes tablet] [--tiers low,mid,high]
//
// A manual check, not CI: Chromium draws in software here (SwiftShader). On the cloud container one
// run at mid, one case at one size, took 34 to 66 s, the page coming on in 22 to 50 of them, and
// the 13 runs at mid took 9 min 46 s (2026-12-14, before 'land'; 16 since); --tiers low,mid,high is three times that. The
// matrix (scripts/lib/fly-arrival.mjs's MATRIX):
//
//   case          planet, spot                         tablet  tablet-portrait  tablet-landscape  desktop
//   crash-slope   Biamiale e:1,0:256:2, the worst slope   ✓          ✓                ✓            ✓
//   crash-wood    Biadi e:1,0:82:0, among pines           ✓          ✓                ✓
//   land          Qaiquio e:-14,-18:1:0, set down         ✓          ✓                ✓
//   smooth        Biadi e:1,0:82:0, open sea, flown on    ✓          ✓                ✓
//   skim          Biadi e:1,0:82:0, open sea              ✓          ✓                ✓
//
// The tablets are 1024 × 768, 744 × 1133 and 1133 × 744, all by touch; the desktop 1280 × 800 by
// mouse. The desktop flies the notched crash alone: the plan and the ground are the same at any
// size, and what differs on a desktop is the HUD's, which one case shows. No phone: phones keep the
// Classic site.
//
// Gated (exit 1 on any fail; scripts/lib/fly-arrival.mjs's judge):
//   readied      the arrival made, of the kind asked (the skim's case asks a crash), never given up
//   no holes     the ground's stats().holes 0 at every 100 ms sample, the first frame to the hand-over
//   handed over  by HANDOVER_BY (1 s) after the plan's own moment, read from arrival(): a crash's
//                `still`, into 'down', and a calm dive set down's the same; a smooth arrival flown
//                on, its `T`, into 'fly'; a skim's stick (the
//                thumbs) shown while it still arrives, by its `still`
//   by touch     a crash's and a set-down's Get out at its rest; the stick back for a smooth arrival
//                flown on and a skim
//   the furrow   the ground over the furrow's 0.08 m lift at ≤ 1 % of the points read on its
//                triangles, a second after the hand-over (the probe of landed/entry-cutscenes.md's
//                "the furrow in the ground's colour": 44 % on this slope before the fix, 0.1 % after)
//   spray seen   a skim's spray at its bottom: at least SPRAY_SEEN (10) puffs a tenth opaque inside the
//                chase's view (the camera read off the renderer's render, wrapped by this check)
//   in frame    a crash's wreck, or a set-down's ship, seen at rest, a second after the hand-over and five on: the
//                flight's sight() (expanse/flight/scene.js) has the ship's place within ±0.9 of
//                the picture's middle, in front of the camera, and nothing the ground holds (the
//                ground, a rock, a tree) on the line between them past the hull. crash-wood fails
//                it (2026-12-14, #2391): its wreck rests inside a pine's crown (sight()'s `buried`),
//                so no camera sees it whole until the crash clears what it ploughs into
//   no page error
// Reported, not gated: frame times while it arrives (software GL: comparable run to run, not a
// chip's), and the leaves' depths under the furrow.
// Pictures, webp at the page's size, to OUT: <case>-<size>-<tier>-{1-out,2-strike,3-handover,4-after}.webp.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { judge, routeOf, runsOf, summary } from './lib/fly-arrival.mjs';

const opts = parseArgs(process.argv.slice(2));
const list = (v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : []);
const tiers = list(opts.tiers).length ? list(opts.tiers) : ['mid'];
const runs = runsOf({ cases: list(opts.cases), sizes: list(opts.sizes) });
const OUT = process.env.OUT ?? '.';
const BASE = `http://127.0.0.1:${process.env.PORT ?? 5173}`;
const WAIT = Number(process.env.WAIT_MS ?? 600000); // the page on: software GL, a cold dev server
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', args: launchArgs({ angle: angleFor() }) });

// in the page: every 100 ms the holes, the phase and the arrival's moment, and each frame's time
// while it arrives; when the stick and the wreck's buttons first show
const SAMPLER = () => {
  const f = window.__FLIGHT__;
  const s = { holes: { max: 0, samples: 0 }, frames: [], lastArriveT: null, handover: null, takeAt: null, thumbsAt: null, getOutAt: null, beats: [] };
  const shown = (el) => Boolean(el && el.offsetParent !== null && el.getBoundingClientRect().height > 0);
  let last = performance.now();
  const frame = (now) => {
    if (f.landing.phase === 'arrive') s.frames.push(now - last);
    last = now;
    if (!s.done) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  s.timer = setInterval(() => {
    const phase = f.landing.phase;
    const a = f.landing.arriving?.();
    if (!s.handover) {
      const h = f.stats().holes ?? 0;
      s.holes.max = Math.max(s.holes.max, h);
      s.holes.samples++;
    }
    if (phase === 'arrive' && a) {
      s.lastArriveT = a.t;
      if (!s.beats.length || s.beats[s.beats.length - 1].beat !== a.beat) s.beats.push({ beat: a.beat, t: +a.t.toFixed(2) });
      // (a skim's stick handed back while it still arrives: the thumbs shown, by touch)
      if (s.takeAt == null && shown(document.querySelector('.fly-thumbs'))) s.takeAt = a.t;
    } else if (!s.handover && s.lastArriveT != null) s.handover = { phase, t: s.lastArriveT };
    const t = s.handover ? s.handover.t : s.lastArriveT;
    if (s.thumbsAt == null && shown(document.querySelector('.fly-thumbs'))) s.thumbsAt = t;
    if (s.getOutAt == null && [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Get out' && shown(b))) s.getOutAt = t;
  }, 100);
  window.__ARRIVAL_CHECK__ = s;
};

// a skim's spray in the chase's view: the camera the flight last drew its scene with (the renderer's
// render wrapped, in the page, by this check), each puff of `landing:puffs` at least a tenth opaque
// put through its view and lens
const CAMERA = () => {
  const r = window.__RUNTIME__?.gfx?.renderer;
  if (!r || r.__arrivalCheck) return;
  const draw = r.render.bind(r);
  r.render = (scene, camera) => {
    if (scene === window.__FLIGHT__?.scene) window.__ARRIVAL_CAMERA__ = camera;
    return draw(scene, camera);
  };
  r.__arrivalCheck = true;
};
const SPRAY = () => {
  const f = window.__FLIGHT__;
  const cam = window.__ARRIVAL_CAMERA__;
  const m = f.scene.getObjectByName('landing:puffs');
  if (!m || !cam) return { seen: 0, live: m ? m.count : 0 };
  const mul = (e, v) => [0, 1, 2, 3].map((i) => e[i] * v[0] + e[4 + i] * v[1] + e[8 + i] * v[2] + e[12 + i] * v[3]);
  const at = m.geometry.attributes.aAt.array;
  const look = m.geometry.attributes.aLook.array;
  let seen = 0;
  for (let i = 0; i < m.count; i++) {
    if (look[i * 4] < 0.1) continue;
    const w = mul(m.matrixWorld.elements, [at[i * 4], at[i * 4 + 1], at[i * 4 + 2], 1]);
    const c = mul(cam.projectionMatrix.elements, mul(cam.matrixWorldInverse.elements, w));
    if (c[3] <= 0) continue;
    const [x, y, z] = [c[0] / c[3], c[1] / c[3], c[2] / c[3]];
    if (Math.abs(x) <= 1 && Math.abs(y) <= 1 && z >= -1 && z <= 1) seen++;
  }
  return { seen, live: m.count };
};

// the furrow against the ground drawn: points on each of its triangles shown, the ground under each
// (the ship moved under it for the read, put back before the next frame)
const FURROW = () => {
  const f = window.__FLIGHT__;
  const m = f.scene.getObjectByName('landing:furrow');
  if (!m) return null;
  const p = m.geometry.attributes.position.array;
  const ix = m.geometry.index.array;
  const was = { ...f.ship };
  let over = 0;
  let all = 0;
  let worst = -Infinity;
  const depths = {};
  const tris = Math.min(ix.length, m.geometry.drawRange.count);
  for (let t = 0; t < tris; t += 3) {
    const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
    for (const [u, v] of [[0, 0], [1 / 3, 1 / 3], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      const q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
      f.ship = { x: q[0], z: q[2] };
      const rise = f.groundUnder() - q[1];
      const d = f.landing.walker.depth();
      depths[d] = (depths[d] ?? 0) + 1;
      if (!Number.isFinite(rise)) continue;
      all++;
      if (rise > 0.08) over++;
      worst = Math.max(worst, rise);
    }
  }
  f.ship = was;
  return { over, all, worst: +worst.toFixed(2), depths };
};

const until = (page, fn, arg, timeout) => page.waitForFunction(fn, arg, { timeout, polling: 100 }).then(() => true).catch(() => false);

async function fly(c, size, tier) {
  const tag = `${c.id}-${size.id}-${tier}`;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch });
  await ctx.addInitScript(() => {
    for (const [k, v] of [['tp-intro', '1'], ['tp-tour', 'skipped'], ['tp-sound', 'off'], ['tp-worlds', '"load"']]) window.localStorage.setItem(k, v);
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const shot = async (name) => {
    const png = await page.screenshot();
    writeFileSync(join(OUT, `${tag}-${name}.webp`), await sharp(png).webp({ quality: 80 }).toBuffer());
  };
  const began = Date.now();
  await page.goto(`${BASE}/?quality=${tier}${routeOf(c)}`, { waitUntil: 'domcontentloaded' });
  const on = await until(page, () => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on', null, WAIT);
  if (!on) {
    await ctx.close();
    return { tag, run: { arrival: null, holes: { max: 0, samples: 0 }, handover: null, takeAt: null, buttons: {}, furrow: null, errors: [...errors, 'the flight never came on'] } };
  }
  const pageOn = (Date.now() - began) / 1000;
  await page.evaluate(SAMPLER);
  await page.evaluate(CAMERA);
  const arrival = await page.evaluate(() => window.__FLIGHT__.landing.arrival?.() ?? null);
  const T = arrival?.T ?? 0;
  const still = arrival?.still ?? T;
  // (the moments, in the arrival's own seconds: out of the cloud, the strike or the halfway or the
  // skim's bottom, the hand-over, five seconds on)
  const mid = c.kind === 'smooth' ? T / 2 : c.kind === 'skim' ? still : null;
  const read = () => page.evaluate(() => {
    const s = window.__ARRIVAL_CHECK__;
    return { t: s.lastArriveT, beat: s.beats.at(-1)?.beat ?? null, handover: s.handover, takeAt: s.takeAt };
  });
  const end = Date.now() + 300000;
  const took = { out: false, strike: false };
  let spray = null;
  for (;;) {
    const s = await read();
    if (!took.out && s.t != null && s.t >= 0.5) {
      await shot('1-out');
      took.out = true;
    }
    if (!took.strike && s.t != null && (mid == null ? s.beat === (c.kind === 'land' ? 'hover' : 'plough') : s.t >= mid)) {
      if (c.kind === 'skim') spray = await page.evaluate(SPRAY);
      await shot('2-strike');
      took.strike = true;
    }
    if (s.handover || (c.kind === 'skim' && s.takeAt != null) || Date.now() > end) break;
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(1000);
  await shot('3-handover');
  const sight = () => page.evaluate(() => window.__FLIGHT__.sight?.() ?? null);
  const sights = [await sight()];
  const furrow = c.kind === 'crash' ? await page.evaluate(FURROW) : null;
  await page.waitForTimeout(4000);
  await shot('4-after');
  sights.push(await sight());
  const s = await page.evaluate(() => {
    const x = window.__ARRIVAL_CHECK__;
    x.done = true;
    clearInterval(x.timer);
    return { holes: x.holes, frames: x.frames, handover: x.handover, takeAt: x.takeAt, thumbsAt: x.thumbsAt, getOutAt: x.getOutAt, beats: x.beats };
  });
  await ctx.close();
  return {
    tag,
    pageOn,
    wall: (Date.now() - began) / 1000,
    run: {
      arrival,
      holes: s.holes,
      handover: s.handover,
      takeAt: s.takeAt,
      buttons: { getOut: s.getOutAt != null, thumbs: s.thumbsAt != null },
      furrow,
      spray,
      sights: c.kind === 'crash' || c.kind === 'land' ? sights : null,
      errors,
    },
    frames: summary(s.frames),
    beats: s.beats,
  };
}

let failed = 0;
const report = [];
for (const tier of tiers) {
  for (const { case: c, size } of runs) {
    const r = await fly(c, size, tier);
    const gates = judge(r.run, c, size);
    const bad = gates.filter((g) => !g.ok);
    failed += bad.length ? 1 : 0;
    report.push({ tag: r.tag, ok: !bad.length, gates, frames: r.frames, pageOn: r.pageOn, wall: r.wall, beats: r.beats, furrow: r.run.furrow, sights: r.run.sights, arrival: r.run.arrival });
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${r.tag}  page on ${r.pageOn?.toFixed(1) ?? '?'} s, run ${r.wall?.toFixed(0) ?? '?'} s, frames ${r.frames ? `p50 ${r.frames.p50} p95 ${r.frames.p95} max ${r.frames.max} ms (${r.frames.n})` : 'none'}`);
    for (const g of gates) console.log(`     ${g.ok ? '·' : '✗'} ${g.gate}: ${g.got} (want ${g.want})`);
    if (r.run.furrow) console.log(`     furrow: worst ${r.run.furrow.worst} m, depths ${JSON.stringify(r.run.furrow.depths)}`);
  }
}
writeFileSync(join(OUT, 'fly-arrival-check.json'), JSON.stringify(report, null, 2));
console.log(`${report.length - failed} of ${report.length} runs passed; the report and pictures in ${OUT}`);
await browser.close();
process.exit(failed ? 1 : 0);
