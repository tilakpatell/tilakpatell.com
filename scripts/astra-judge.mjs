/* global window, document */
// The photoreal judge's survey: every world in scripts/astra-judge/worlds.json
// drawn by Astra (src/astra, through scripts/astra-judge/'s host page, on the
// site's own pictures under public/astra/) from the same cameras every run:
// orbit, high (60 km), low flight (2 km) and on foot, at dawn, noon, dusk and
// night on Ultra; the four views at noon on Low; and at 2 km noon the shimmer
// triple, a frame (shimmer-a), the same camera a few frames later
// (shimmer-still) and a 0.23 degree turn (shimmer-moved). 23 shots a solid
// world, 10 a giant (scripts/lib/judge-run.mjs's plan, tested).
//
//   node scripts/astra-judge.mjs                       # all 30 worlds at the diagnostic size, 512x288
//   node scripts/astra-judge.mjs --jobs 1 --keep       # one world at a time; skip a world whose shots.json is there (resume)
//   node scripts/astra-judge.mjs --only pelara-taiga,pelara-forest --shots ultra-high-noon,low-high-noon
//   node scripts/astra-judge.mjs --only gazorpazorp --jobs 1          # a named world (worlds.json's `named` rows: never in the
//                                                                       default list; into lab/astra-judge/named, measured with
//                                                                       astra-judge-measure.mjs --shots lab/astra-judge/named --out lab/astra-judge/named-verdict)
//   node scripts/astra-judge.mjs --src ../other/src/astra --elevate air,clouds --out lab/astra-judge/after
//   node scripts/astra-judge.mjs --size 3840x2160 --only kora --shots ultra-low-noon --out lab/astra-judge/4k
//
//   --size WxH     the canvas, default 512x288: a DIAGNOSTIC size the measures are tuned to, never a proof
//                  frame. 3840x2160 is the owner's proof size (minutes a frame in software GL: name the shots).
//   --jobs n       worlds drawn at once (default 2; 1 on a shared machine)
//   --keep         leave a world whose <out>/<world>/shots.json exists as it is
//   --only a,b     these worlds (ids of worlds.json), in this order; given more than once, the lists join      --shots a,b   these shots (ultra-low-noon, shimmer-a, ...)
//   --src dir      another checkout's src/astra (a lane's worktree), read only
//   --elevate a,b  Astra's switches (src/astra/elevate.js) set for the run; by default the flight's own
//                  (hosted/levels.js: plants, sea-optics, air, clouds today); --elevate none for the baseline
//   --frames n     frames drawn after a camera is placed before its capture (default 3)
//   --plan water   the water's views in place of the survey's (judge-run.mjs's waterPlan: orbit, coast-1km, sea-20m, beach)
//   --minutes n    start no world n minutes after the run began (a desktop script stops at 40: --minutes 34,
//                  then the next run with --keep and the same --out resumes); no limit by default
//   --out dir      default lab/astra-judge/shots (git-ignored: pictures are remade, not committed)
//
// Writes <out>/<world>/<quality>-<view>-<time>.jpg (JPEG at 95; a PNG at 3840 wide or more, and for the shimmer triple) and
// <out>/<world>/shots.json: the size, the switches, and for every shot its spot, whether it settled
// (the frames drawn and the terrain ready before the capture) and its time. A shot that did not settle
// is kept and marked; scripts/astra-judge-measure.mjs leaves it out. Then:
//   node scripts/astra-judge-measure.mjs   # the ranked faults
//   node scripts/astra-judge-sheet.mjs     # the grouped sheets
// Software GL here: Astra is up in about two minutes a world, and a frame's time says nothing of a real chip.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findChromium } from './lib/chromium.mjs';
import { dirOf, mayStart, parseFrames, parseSize, plan, settleExpression, settleLimitMs, sizeLabel, surveyWorlds, waterPlan } from './lib/judge-run.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};

const SIZE = parseSize(arg('size'));
const { width: W, height: H } = SIZE;
const JOBS = Number(arg('jobs', '2'));
const FRAMES = parseFrames(arg('frames')); // frames drawn after a camera is placed (and its ground is ready) before the capture
// --only may be given more than once (the desktop's runner takes an argument of at most 200 characters): the lists join in order
const only = process.argv.flatMap((a, i) => (a === '--only' ? (process.argv[i + 1] ?? '').split(',') : [])).filter(Boolean);
const PLAN = arg('plan', 'survey');
if (!['survey', 'water'].includes(PLAN)) throw new Error(`--plan: survey or water, not ${PLAN}`);
const shotsOnly = arg('shots', '')?.split(',').filter(Boolean); // e.g. ultra-low-noon, for a timing run
const { worlds } = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/worlds.json'), 'utf8'));
// --only keeps its own order (the worlds wanted first, when a long run may be stopped); an id that is not a world is refused
const unknown = only.filter((id) => !worlds.some((w) => w.id === id));
if (unknown.length) throw new Error(`--only: no such world in scripts/astra-judge/worlds.json: ${unknown.join(', ')}`);
// (a named world, `named`, is judged only when asked for by --only: the survey's thirty stay the same list every run)
const list = only.length ? only.map((id) => worlds.find((w) => w.id === id)) : surveyWorlds(worlds);
// (named worlds alone go into a folder of their own, so their faults never enter the survey's)
// the desktop proof job (scripts/desktop/proof-run.mjs) names its folder in OUT; its hook moves the browser onto the GPU
const OUT = arg('out') ? dirOf(ROOT, arg('out')) : process.env.OUT || join(ROOT, only.length && only.every((id) => worlds.find((w) => w.id === id)?.named) ? 'lab/astra-judge/named' : 'lab/astra-judge/shots');

// the page and its copy of Astra, a folder a run (two runs at once, a survey and a lane's branch, do not share one)
const HOST_AT = `lab/astra-judge/host/${process.pid}`;
const HOST = join(ROOT, HOST_AT);
rmSync(HOST, { recursive: true, force: true });
mkdirSync(HOST, { recursive: true });
// --src judges another checkout's Astra (a lane's branch, e.g. a worktree's src/astra); --elevate names its switches (src/astra/elevate.js)
const SRC = arg('src') ? dirOf(process.cwd(), arg('src')) : join(ROOT, 'src/astra');
// by default the switches a visitor's flight draws with (hosted/levels.js: the same list at every level), so the judge
// scores the ground that is flown; --elevate names another set, --elevate none the baseline
let FLIGHT_ELEVATE = [];
// planet flight: begin (scripts/flight-island.mjs removes this block: with no flight, the judge draws Astra's baseline)
FLIGHT_ELEVATE = [...(await import('../src/components/expanse/flight/hosted/levels.js')).LEVEL.ultra.elevate];
// planet flight: end
const ELEVATE = arg('elevate') === 'none' ? [] : arg('elevate') ? arg('elevate').split(',').filter(Boolean) : FLIGHT_ELEVATE;
cpSync(SRC, join(HOST, 'src'), { recursive: true, filter: (f) => !f.includes('/tests') });
cpSync(join(ROOT, 'scripts/astra-judge/host.js'), join(HOST, 'host.js'));
writeFileSync(join(HOST, 'index.html'), readFileSync(join(ROOT, 'scripts/astra-judge/index.html'), 'utf8').replace('globalThis.__ASTRA_ELEVATE__ = [];', `globalThis.__ASTRA_ELEVATE__ = ${JSON.stringify(ELEVATE)};`));

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

// A placed camera is settled once FRAMES more frames are drawn and, over the ground, the terrain's tiles are ready
// (scripts/lib/judge-run.mjs's isSettled, sent to the page as an expression with its numbers written in).
// A wait that ends any other way (the limit, an error in the page) is not settled, and is recorded so.
const LIMIT = settleLimitMs(SIZE);
const settle = async (page, ground) => {
  const start = await page.evaluate(() => window.judge.frames);
  const settled = await page.waitForFunction(settleExpression(start, ground, FRAMES), null, { timeout: LIMIT, polling: 500 }).then(() => true).catch(() => false);
  return { settled, frames: (await page.evaluate(() => window.judge.frames)) - start };
};

async function survey(w) {
  const dir = join(OUT, w.id);
  mkdirSync(dir, { recursive: true });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  const q = new URLSearchParams({ at: w.at, level: 'ultra' });
  if (w.site) q.set('site', w.site.join(','));
  if (w.named) q.set('named', w.named);
  const t0 = Date.now();
  // under three jobs the first load can pass playwright's 30 s default (pelara-grassland, 2026-12-15)
  await page.goto(`${base}/${HOST_AT}/index.html?${q}`, { timeout: 600000 });
  const up = await page.waitForFunction(() => window.judge?.ready || window.judge?.errors?.length, null, { timeout: 1200000, polling: 1000 }).then(() => true).catch(() => false);
  const info = await page.evaluate(() => ({ world: window.judge.world, errors: window.judge.errors })).catch(() => ({}));
  const rows = [];
  const giant = info.world && ![0, 1, 2, 6].includes(info.world.k);
  if (up && !info.errors?.length) {
    for (const shot of PLAN === 'water' ? waterPlan() : plan(giant)) {
      const name = shot.name ?? `${shot.quality}-${shot.view}-${shot.time}`;
      if (shotsOnly.length && !shotsOnly.includes(name)) continue;
      const t = Date.now();
      // kept as the canvas gave it: a proof frame, and the shimmer triple (its measure compares detail a level or two deep, which a JPEG's own noise would drown)
      const ext = W >= 3840 || name.startsWith('shimmer') ? 'png' : 'jpg';
      const spot = shot.again ? await page.evaluate(() => window.judge.spot) : await page.evaluate((s) => window.judge.place(s), shot).catch((e) => ({ error: String(e) }));
      const settled = await settle(page, shot.view !== 'orbit' && !giant);
      const url = await page.evaluate(() => document.getElementById('host').toDataURL('image/png')).catch(() => null);
      const ok = !!url && url.length > 1000;
      if (ok) {
        const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
        // a proof frame is kept as the canvas gave it; a diagnostic shot as a small JPEG
        if (ext === 'png') writeFileSync(join(dir, `${name}.png`), png);
        else await sharp(png).jpeg({ quality: 95 }).toFile(join(dir, `${name}.jpg`));
      }
      rows.push({ name, file: `${name}.${ext}`, ...shot, spot, ...settled, frameMs: await page.evaluate(() => window.judge.frameMs).catch(() => null), terrain: await page.evaluate(() => window.judge.terrain).catch(() => null), camera: await page.evaluate(() => window.judge.camera).catch(() => null), ok, ms: Date.now() - t });
      console.log(w.id, name, ok ? 'ok' : 'NOT CAPTURED', settled.settled ? 'settled' : 'NOT SETTLED', `${settled.frames} frames`, Date.now() - t, 'ms');
    }
  }
  const record = { id: w.id, type: w.type, src: SRC, elevate: ELEVATE, at: w.at, site: w.site ?? null, size: [W, H], sizeLabel: sizeLabel(SIZE), frames: FRAMES, up, readyS: Math.round((Date.now() - t0) / 1000), ...info, pageErrors: [...new Set(errors)].slice(0, 8), shots: rows };
  writeFileSync(join(dir, 'shots.json'), `${JSON.stringify(record, null, 1)}\n`);
  await page.context().close();
  return record;
}

console.log(`astra-judge: ${list.length} worlds at ${sizeLabel(SIZE)}, ${JOBS} at a time, ${FRAMES} frames a settle (limit ${Math.round(LIMIT / 1000)} s)`);
const queue = list.filter((w) => !process.argv.includes('--keep') || !existsSync(join(OUT, w.id, 'shots.json')));
const began = Date.now();
const MINUTES = arg('minutes');
mayStart(began, began, MINUTES); // a bad --minutes is refused before any world
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (queue.length && mayStart(began, Date.now(), MINUTES)) await survey(queue.shift()).catch((e) => console.error('world failed', e));
}));
// what the budget left: the same command with --keep and the same --out draws these next
const left = queue.map((w) => w.id);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'left.json'), `${JSON.stringify({ minutes: MINUTES ?? null, left }, null, 1)}\n`);
if (left.length) console.log(`astra-judge: the budget of ${MINUTES} minutes left ${left.length} worlds: ${left.join(',')}`);
await browser.close();
await server.close();
rmSync(HOST, { recursive: true, force: true });
