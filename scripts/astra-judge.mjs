/* global window, document */
// The photoreal judge's survey: every world in scripts/astra-judge/worlds.json
// shot by Astra (src/astra, through scripts/astra-judge/'s host page) from the
// same cameras every run: orbit, high (60 km), low flight (2 km) and on foot,
// at dawn, noon, dusk and night on Ultra, the four views at noon on Low, and
// a still recapture and a short camera move at noon low flight for shimmer.
// --keep leaves a world whose shots.json is there as it is.
//   node scripts/astra-judge.mjs [--src <a checkout>/src/astra] [--elevate air,clouds] [--only id,id] [--out lab/astra-judge/shots] [--size 512x288] [--jobs 2]
// Writes <out>/<world>/<quality>-<view>-<time>.jpg and <out>/<world>/shots.json.
// Software GL here: Astra is up in about two minutes a world.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
// the desktop proof job (scripts/desktop/proof-run.mjs) names its folder in OUT; its hook moves the browser onto the GPU
const OUT = arg('out') ? join(ROOT, arg('out')) : process.env.OUT || join(ROOT, 'lab/astra-judge/shots');
const [W, H] = arg('size', '512x288').split('x').map(Number);
const JOBS = Number(arg('jobs', '2'));
const FRAMES = Number(arg('frames', '3')); // frames drawn after a camera is placed (and its ground is ready) before the capture
const only = arg('only', '')?.split(',').filter(Boolean);
const shotsOnly = arg('shots', '')?.split(',').filter(Boolean); // e.g. ultra-low-noon, for a timing run
const { worlds } = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/worlds.json'), 'utf8'));
const list = worlds.filter((w) => !only.length || only.includes(w.id));

export const VIEWS = ['orbit', 'high', 'low', 'foot'];
export const TIMES = ['dawn', 'noon', 'dusk', 'night'];
const plan = (giant) => [
  ...VIEWS.filter((v) => !giant || v === 'orbit' || v === 'high').flatMap((view) => TIMES.map((time) => ({ quality: 'ultra', view, time }))),
  ...VIEWS.filter((v) => !giant || v === 'orbit' || v === 'high').map((view) => ({ quality: 'low', view, time: 'noon' })),
  // shimmer: a frame, the same camera a few frames later (what moves by itself: wind, water), and a turn of 0.23 degrees
  ...(giant ? [] : [
    { quality: 'ultra', view: 'low', time: 'noon', name: 'shimmer-a' },
    { quality: 'ultra', view: 'low', time: 'noon', name: 'shimmer-still', again: true },
    { quality: 'ultra', view: 'low', time: 'noon', heading: 0.004, name: 'shimmer-moved' },
  ]),
];

const HOST = join(ROOT, 'lab/astra-judge/host');
rmSync(HOST, { recursive: true, force: true });
mkdirSync(HOST, { recursive: true });
// --src judges another checkout's Astra (a lane's branch, e.g. a worktree's src/astra); --elevate names its switches (src/astra/elevate.js)
const SRC = arg('src') ? join(process.cwd(), arg('src')) : join(ROOT, 'src/astra');
const ELEVATE = (arg('elevate', '') ?? '').split(',').filter(Boolean);
cpSync(SRC, join(HOST, 'src'), { recursive: true, filter: (f) => !f.includes('/tests') });
cpSync(join(ROOT, 'scripts/astra-judge/host.js'), join(HOST, 'host.js'));
writeFileSync(join(HOST, 'index.html'), readFileSync(join(ROOT, 'scripts/astra-judge/index.html'), 'utf8').replace('globalThis.__ASTRA_ELEVATE__ = [];', `globalThis.__ASTRA_ELEVATE__ = ${JSON.stringify(ELEVATE)};`));

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

const settle = async (page, ground) => {
  const start = await page.evaluate(() => window.judge.frames);
  // a few frames for the camera and the clouds; on the ground, the terrain's tiles too (capped)
  // (the predicate runs in the page: everything it reads comes in as an argument)
  const settled = await page.waitForFunction(([f0, g, n]) => window.judge.frames >= f0 + n && (!g || window.judge.terrain !== false), [start, ground, FRAMES], { timeout: 180000, polling: 500 }).then(() => true).catch(() => false);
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
  const t0 = Date.now();
  // under three jobs the first load can pass playwright's 30 s default (pelara-grassland, 2026-12-15)
  await page.goto(`${base}/lab/astra-judge/host/index.html?${q}`, { timeout: 600000 });
  const up = await page.waitForFunction(() => window.judge?.ready || window.judge?.errors?.length, null, { timeout: 1200000, polling: 1000 }).then(() => true).catch(() => false);
  const info = await page.evaluate(() => ({ world: window.judge.world, errors: window.judge.errors })).catch(() => ({}));
  const rows = [];
  const giant = info.world && ![0, 1, 2, 6].includes(info.world.k);
  if (up && !info.errors?.length) {
    for (const shot of plan(giant)) {
      const name = shot.name ?? `${shot.quality}-${shot.view}-${shot.time}`;
      if (shotsOnly.length && !shotsOnly.includes(name)) continue;
      const t = Date.now();
      const spot = shot.again ? await page.evaluate(() => window.judge.spot) : await page.evaluate((s) => window.judge.place(s), shot).catch((e) => ({ error: String(e) }));
      const settled = await settle(page, shot.view !== 'orbit' && !giant);
      const url = await page.evaluate(() => document.getElementById('host').toDataURL('image/png')).catch(() => null);
      const ok = !!url && url.length > 1000;
      if (ok) await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')).jpeg({ quality: 95 }).toFile(join(dir, `${name}.jpg`));
      rows.push({ name, ...shot, spot, ...settled, frameMs: await page.evaluate(() => window.judge.frameMs).catch(() => null), terrain: await page.evaluate(() => window.judge.terrain).catch(() => null), ok, ms: Date.now() - t });
      console.log(w.id, name, ok, Date.now() - t, 'ms');
    }
  }
  const record = { id: w.id, type: w.type, src: SRC, elevate: ELEVATE, at: w.at, site: w.site ?? null, size: [W, H], up, readyS: Math.round((Date.now() - t0) / 1000), ...info, pageErrors: [...new Set(errors)].slice(0, 8), shots: rows };
  writeFileSync(join(dir, 'shots.json'), `${JSON.stringify(record, null, 1)}\n`);
  await page.context().close();
  return record;
}

const queue = list.filter((w) => !process.argv.includes('--keep') || !existsSync(join(OUT, w.id, 'shots.json')));
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (queue.length) await survey(queue.shift()).catch((e) => console.error('world failed', e));
}));
await browser.close();
await server.close();
