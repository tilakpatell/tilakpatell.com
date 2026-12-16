/* global window */
// The nebulae measured in the browser: that a nebula is a place, not a
// picture riding the camera (the endless universe's design, section D and
// "What done looks like" 5):
//
//   node scripts/nebula-check.mjs [--url http://127.0.0.1:5173] [--quality high] [--out lab/universe/nebula-check.json] [--shots <dir>] [--chromium /path]
//
// 1. Parallax: the Veil seen from ten of its bounding radii, shot with the nebulae on and off (the difference is
//    the cloud), then again with the eye moved three tenths of that distance to its right. The cloud's largest part
//    must move as its middle's projection says (at least 100 px predicted, measured within max(8 px, 10 %)): from
//    ten radii every sheet of a remnant is within a tenth of its middle's distance.
// 2. Roll: the Veil 30,000 off, centred, the view turned 30° about its own
//    axis. The picture's turn is read from two of the map's points
//    projected before and after; the cloud must turn within 3° of it (on
//    main the landmark's picture didn't turn at all).
// 3. Inside: at the in-nebula pose, the gas covers at least 60 % of the frame.
// 4. Edge: the Cradle flown into from its bounding radius to 0.3 of it in even steps; no step changes the picture more
//    than one and a half times the middle step does (no jump where the renderer hands over).
// 5. Round: the Veil and the Cradle seen whole from five distances, twelve radii to two; no outline within 0.035 of
//    an ellipse, and the Veil, a remnant, neither a filled figure nor a ring (its bright gas under 0.45 of its own
//    hull, its reaches spread by 0.3 of their mean), with under 2 % of its pixels clipped and its hue spread by 0.6
//    radians or more (its red and its teal apart).
// 6. Heart: the frame at 0.3 of the Cradle's radius keeps a third of the dark pixels it has with the nebulae hidden
//    (nothing lifting the blacks), and 0.6 of the contrast of the frame a quarter deep in its gas.
//
// It starts the dev server (the poses are a DEV hook) unless --url names
// one. Exit 1 on a failed measure or a page error. No threshold moves to
// pass: a failure is the renderer's (src/components/universe/nebula/).
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { hideAround, measureNebulae } from './lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const tier = typeof args.quality === 'string' ? args.quality : 'high';
const outPath = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/universe/nebula-check.json');
const W = 1280, H = 720;

// ── the server: the dev server, as universe-check.mjs starts it ──
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    if (Date.now() - up > 120000) throw new Error('the dev server did not come up');
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const exe = args.chromium ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
// (reduced motion: the scene's clock stands still, so the gas's breathing and
// drift and the living sky don't move between two shots minutes apart in
// software GL; what's measured is where the cloud is, not how it breathes)
const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: 'reduce' });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-quality', q);
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.__tpKeepFrames = true;
}, tier);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => {
  if (m.type() === 'error' && /shader|program|GLSL|WebGL/i.test(m.text())) errors.push(m.text().slice(0, 400));
});

const report = { tier, viewport: [W, H], measures: {}, errors };
let failed = 0;
const verdict = (name, ok, detail) => {
  report.measures[name] = { ok, ...detail };
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(9)} ${JSON.stringify(detail)}`);
};

// (--shots <dir>: each shot kept, numbered, to look at)
const shotsDir = typeof args.shots === 'string' ? resolve(ROOT, args.shots) : null;
let shotN = 0;
const keep = shotsDir && (async (png) => {
  await mkdir(shotsDir, { recursive: true });
  await writeFile(join(shotsDir, `${String(++shotN).padStart(2, '0')}.png`), png);
});

try {
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(2000);
  // the picture alone: the page's bar, panel and HUD hidden
  await hideAround(page);
  // the three measures (lib/nebula-shots.mjs, shared with the endless check's nebula step)
  await measureNebulae(page, { width: W, height: H, verdict, keep });
} catch (e) {
  failed++;
  errors.push(String(e?.message ?? e));
  console.log(`FAIL ${e?.message ?? e}`);
}
if (errors.length) {
  failed++;
  console.log(`FAIL page errors: ${errors.join(' | ').slice(0, 800)}`);
}
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
