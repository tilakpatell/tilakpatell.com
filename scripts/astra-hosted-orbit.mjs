/* global window */
// Astra's orbit program drawn by a renderer it did not make: the first step
// of the hosted view (the route chosen on 2026-12-14: Astra draws a generated
// planet, the site plays on it). It proves the host patch and shoots the
// picture the owner judges the route by.
//
//   node scripts/astra-hosted-orbit.mjs --astra ../astra-universe [--at u1:mw:0:2] [--round 0.45] [--up 0.12] [--off 2.6] [--fov 43] [--no-thing] [--level high] [--out lab/universe/orbit-planet/hosted] [--name hosted]
//   … --ground --km 2 --look -0.3 --wait 40000      (Astra's ground program too: `km` over dry land near that sub-point, pitched `look` radians from level)
//
// What it does. It copies the checkout's src/ (Astra at a9405ee, the pin of
// scripts/astra-explorer.mjs) to lab/astra-host/src, applies
// scripts/astra-host/host.patch (render.js alone: take the host's renderer,
// do not resize its canvas, stand 1 x 1 maps in for the Earth grids, keep
// and give back the renderer's state, a hook before the edge resolve), and
// serves scripts/astra-host/'s page: the page makes a WebGLRenderer as the
// site's runtime does, hands it to Astra's renderer(), drives Astra's own
// nav to a literal address and a free camera (`round` radians from the
// star's side, `up` above the equator, `off` radii out), draws, and then
// draws a thing of its own into the same frame. window.hosted says what
// happened: frames drawn, the hook's calls, and the renderer's tone mapping,
// autoClear and target after Astra's draw (they must be the host's own).
//
// With --ground the page also runs Astra's prepareGround (the descent
// program and its materials), looks along a spiral for dry land near the
// camera's sub-point with Astra's own terrainHeight, and puts the camera
// --km over it: 2 for a low flight, 0.0017 for a walker's eye.
//
// --level names the site's level: the page sets globalThis.__ASTRA_ELEVATE__
// to that level's list of Astra's switches (scripts/astra-host/index.html's
// ELEVATE, empty for now) before Astra's modules load.
//
// The patch is the file the vendored copy's host.patch starts from. Textures
// come from the checkout's assets/ and the catalogues from the bundled
// build's .bin copies (a .gz would be inflated by the dev server).
// Software GL here: a frame's time says nothing of a real chip.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const ASTRA = resolve(arg('astra', '../astra-universe'));
const OUT = join(ROOT, arg('out', 'lab/universe/orbit-planet/hosted'));
const NAME = arg('name', 'hosted');
const HOST = join(ROOT, 'lab/astra-host');

// the patched copy, made afresh: what vendor/astra will hold once it lands
rmSync(HOST, { recursive: true, force: true });
mkdirSync(HOST, { recursive: true });
cpSync(join(ASTRA, 'src'), join(HOST, 'src'), { recursive: true });
execFileSync('patch', ['-p1', '--quiet', '-i', join(ROOT, 'scripts/astra-host/host.patch')], { cwd: HOST, stdio: 'inherit' });
cpSync(join(ROOT, 'scripts/astra-host/host.js'), join(HOST, 'host.js'));
writeFileSync(join(HOST, 'index.html'), readFileSync(join(ROOT, 'scripts/astra-host/index.html'), 'utf8').replaceAll('__ASTRA_ASSETS__', `/@fs${join(ASTRA, 'assets')}/`));

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const exe = findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
const query = new URLSearchParams({ at: arg('at', 'u1:mw:0:2'), round: arg('round', '0.45'), up: arg('up', '0.12'), off: arg('off', '2.6'), fov: arg('fov', '43'), thing: process.argv.includes('--no-thing') ? '0' : '1', level: arg('level', 'high') });
if (process.argv.includes('--ground')) {
  query.set('ground', '1');
  query.set('km', arg('km', '2'));
  query.set('look', arg('look', '-0.3'));
}
const t0 = Date.now();
await page.goto(`${base}/lab/astra-host/index.html?${query}`);
const up = await page.waitForFunction(() => window.hosted?.ready || window.hosted?.errors?.length, null, { timeout: 2400000, polling: 1000 }).then(() => true).catch(() => false);
const readyS = Math.round((Date.now() - t0) / 1000);
await page.waitForTimeout(Number(arg('wait', '15000')));
const row = await page.evaluate(() => ({ errors: window.hosted.errors, frames: window.hosted.frames, hook: window.hosted.hook, after: window.hosted.after, world: window.hosted.world, land: window.hosted.land ?? null }));
mkdirSync(OUT, { recursive: true });
const shot = await page.screenshot({ path: join(OUT, `${NAME}.jpg`), type: 'jpeg', quality: 90, timeout: 600000 }).then(() => true).catch(() => false);
const result = { up, readyS, shot, ...row, pageErrors: [...new Set(errors)].slice(0, 10) };
writeFileSync(join(OUT, `${NAME}.json`), `${JSON.stringify(result, null, 1)}\n`);
console.log(JSON.stringify(result));
await browser.close();
await server.close();
// the host's renderer must come back as it was lent: the site's tone mapping (7, Neutral), autoClear on, the screen as target
const lent = row.after && row.after.toneMapping === 7 && row.after.autoClear === true && row.after.target === true;
if (!up || !shot || row.errors.length || !row.frames || row.hook !== row.frames || !lent) process.exit(1);
