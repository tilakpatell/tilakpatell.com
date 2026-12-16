/* global window */
// A lava world's proof frames, old and new from the same cameras: Astra
// (src/astra, through scripts/astra-host/'s page with the `lava` switch on)
// on a volcanic world, from orbit, at flight height over a traced flow, at
// eye level beside a channel, and close over its crust, by day and by night.
// "Old" is Astra's src/astra at --old (default origin/main), "new" this
// checkout's. Ultra at --size; Low once, for the new picture.
//
//   node scripts/astra-lava-shots.mjs [--at u1:mw:0:0] [--old origin/main] [--size 3840x2160] [--views eye-day,eye-night] [--out lab/astra-lava/shots] [--no-old] [--no-low]
//
// For the owner's GPU (scripts/desktop/proof.mjs script --script astra-lava-shots …):
// OUT names the folder; the proof job's hook moves the browser onto the chip.
// Files: <out>/<old|new>-<ultra|low>-<view>-<day|night>.jpg and shots.json.
// The pictures come from the site's own files (public/astra/explorer's
// manifest), so no checkout of Astra's explorer is needed.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);
const OUT = arg('out') ? resolve(ROOT, arg('out')) : process.env.OUT || join(ROOT, 'lab/astra-lava/shots');
const [W, H] = arg('size', '3840x2160').split('x').map(Number);
const AT = arg('at', 'u1:mw:0:0');
const OLD = arg('old', 'origin/main');

// The cameras. A flow view stands beside the traced flow nearest the
// sub-star point (day) or the anti-star point (night): `along` of the way
// down it, `side` widths off its centre line, facing down it turned `turn`
// radians (positive turns toward the channel from where the camera stands:
// checked by frame, 2026-12-15), `km` up, pitched `look` radians. `top`
// stands on the centre line looking straight down.
export const VIEWS = {
  orbit: { round: 0.35, up: 0.1, off: 2.4 },
  flight: { ground: 1, km: 2, look: -0.32, along: 0.35, side: 2, turn: 0.35 },
  eye: { ground: 1, km: 0.0017, look: -0.12, along: 0.08, side: 0.9, turn: 0.5 },
  top: { ground: 1, km: 0.02, look: -1.5, along: 0.08, side: 0, turn: 0 },
  close: { ground: 1, km: 0.006, look: -0.95, along: 0.08, side: 0.65, turn: 1.45 },
};
export const TIMES = ['day', 'night'];
export function plan({ old = true, low = true, views = Object.keys(VIEWS) } = {}) {
  const out = [];
  for (const view of views) for (const time of TIMES) {
    if (old) out.push({ src: 'old', level: 'ultra', view, time });
    out.push({ src: 'new', level: 'ultra', view, time });
  }
  if (low) for (const view of views) out.push({ src: 'new', level: 'low', view, time: 'day' });
  return out;
}
export function query(shot) {
  const v = VIEWS[shot.view];
  const q = new URLSearchParams({ at: AT, elevate: 'lava', thing: '0', fov: '50' });
  if (shot.level === 'low') { q.set('quality', '0.22'); q.set('graphics', 'Eco'); }
  if (v.ground) {
    q.set('ground', '1');
    q.set('flow', shot.time);
    for (const k of ['km', 'look', 'along', 'side', 'turn']) q.set(k, String(v[k]));
  } else {
    q.set('round', String(shot.time === 'night' ? v.round + Math.PI : v.round));
    for (const k of ['up', 'off']) q.set(k, String(v[k]));
  }
  return q;
}

// Astra's src/astra at a git ref, file by file (no shell, no tar: the desktop is Windows)
function exportRef(ref, dir) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'buffer', maxBuffer: 1 << 28 });
  let at = ref;
  try { git('rev-parse', '--verify', `${ref}^{commit}`); } catch {
    git('fetch', '--depth=1', 'origin', ref.replace(/^origin\//, ''));
    at = 'FETCH_HEAD';
  }
  for (const f of git('ls-tree', '-r', '--name-only', at, 'src/astra').toString('utf8').split('\n').filter(Boolean)) {
    if (f.includes('/tests/')) continue;
    const to = join(dir, f.slice('src/astra/'.length));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, git('show', `${at}:${f}`));
  }
}

async function main() {
  const shots = plan({ old: !flag('no-old'), low: !flag('no-low'), views: arg('views') ? [...new Set(arg('views').split(',').map((s) => s.replace(/-(day|night)$/, '')))] : undefined })
    .filter((s) => !arg('views') || arg('views').split(',').some((v) => v === s.view || v === `${s.view}-${s.time}`));
  const LAB = join(ROOT, 'lab/astra-lava');
  const page = readFileSync(join(ROOT, 'scripts/astra-host/index.html'), 'utf8');
  // the site's own pictures by name, as the hosted flight maps them (the explorer's manifest)
  const manifest = JSON.parse(readFileSync(join(ROOT, 'public/astra/explorer/manifest.json'), 'utf8'));
  const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
  const under = (u) => (/^[a-z]+:|^\//.test(u) ? u : `/astra/explorer/${u}`);
  const assets = Object.fromEntries(manifest.assets.map(({ path, url }) => [nameOf(path), Array.isArray(url) ? url.map(under) : under(url)]));
  const html = page.replace(/window\.ASSETS = new Proxy[^\n]*\n/, `window.ASSETS = Object.assign(${JSON.stringify(assets)}, {});\n`);
  if (html === page) throw new Error('scripts/astra-host/index.html: its ASSETS line has changed');
  for (const src of new Set(shots.map((s) => s.src))) {
    const dir = join(LAB, src);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, 'src'), { recursive: true });
    if (src === 'new') cpSync(join(ROOT, 'src/astra'), join(dir, 'src'), { recursive: true, filter: (f) => !f.replaceAll('\\', '/').includes('/tests') });
    else exportRef(OLD, join(dir, 'src'));
    cpSync(join(ROOT, 'scripts/astra-host/host.js'), join(dir, 'host.js'));
    writeFileSync(join(dir, 'index.html'), html);
  }
  mkdirSync(OUT, { recursive: true });
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const exe = process.env.CHROMIUM || findChromium() || ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const rows = [];
  for (const shot of shots) {
    const name = `${shot.src}-${shot.level}-${shot.view}-${shot.time}`;
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    const t0 = Date.now();
    await p.goto(`${base}/lab/astra-lava/${shot.src}/index.html?${query(shot)}`, { timeout: 180000 });
    const up = await p.waitForFunction(() => window.hosted?.ready || window.hosted?.errors?.length, null, { timeout: 900000, polling: 1000 }).then(() => true, () => false);
    // the ground's tiles and the flow raster come in over a few seconds of frames
    const f0 = await p.evaluate(() => window.hosted.frames);
    await p.waitForFunction((n) => window.hosted.frames >= n, f0 + 30, { timeout: 300000, polling: 500 }).catch(() => {});
    await p.waitForTimeout(Number(arg('wait', '6000')));
    const row = await p.evaluate(() => ({ errors: window.hosted.errors, frames: window.hosted.frames, land: window.hosted.land ?? null, world: window.hosted.world ?? null, elevate: globalThis.__ASTRA_ELEVATE__ ?? null }));
    const shotOk = await p.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 92, timeout: 600000 }).then(() => true, () => false);
    rows.push({ name, ...shot, query: String(query(shot)), up, shot: shotOk, seconds: Math.round((Date.now() - t0) / 1000), ...row, pageErrors: [...new Set(errors)].slice(0, 5) });
    console.log(JSON.stringify(rows.at(-1)));
    writeFileSync(join(OUT, 'shots.json'), `${JSON.stringify({ at: AT, old: OLD, size: `${W}x${H}`, shots: rows }, null, 1)}\n`);
    await ctx.close();
  }
  await browser.close();
  await server.close();
  if (rows.some((r) => !r.up || !r.shot || r.errors.length)) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
