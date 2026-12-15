/* global window, document */
// The marks that find a place (src/components/universe/finding.js), seen: the universe map at one of its poses
// (src/components/universe/poses.js), the pose's hold let go so the sky's names show, shot at 1280 × 720.
//
//   node scripts/markers-shots.mjs <repo root> <out dir> <suffix> <high|mid|low> <route|all|off|-> <pose,pose>
//
// <repo root> is the checkout to serve (another checkout for a "before"); `-` leaves the visitor's settings
// as they come. Starts that checkout's dev server (the poses are DEV hooks) and opens /universe in headless
// Chromium, which draws in software: the pictures are right, a frame time would mean nothing. Writes
// <out dir>/<pose>-<suffix>.jpg and prints the names and how many marks were on the glass.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
const [root, out, suffix, tier, markers, poseList] = process.argv.slice(2);
const require = createRequire(join(root, 'package.json'));
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const port = await new Promise((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const vite = join(dirname(require.resolve('vite/package.json')), 'bin/vite.js');
const server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (const t0 = Date.now(); ; ) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } if (Date.now() - t0 > 90000) throw new Error('no dev server'); await new Promise((r) => setTimeout(r, 300)); }
const exe = readdirSync('/opt/pw-browsers').filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find((e) => existsSync(e));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'] });
mkdirSync(out, { recursive: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([q, m]) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-quality', q);
    window.localStorage.setItem('tp-universe-ship', '"falcon"');
    if (m !== '-') window.localStorage.setItem('tp-universe-controls', JSON.stringify({ markers: m }));
    window.__tpKeepFrames = true;
  }, [tier, markers]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(2000);
  for (const name of poseList.split(',')) {
    await page.evaluate((n) => window.__universe().pose(n), name);
    await page.waitForTimeout(6000);
    await page.evaluate(() => { window.__universeDebug.post?.grain?.(0); window.__universeDebug.state.held = null; });
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.__universe().frames(8));
    const png = await page.screenshot({ type: 'png' });
    const tags = await page.evaluate(() => ({ tags: [...document.querySelectorAll('.universe-place-tag[data-on]')].map((e) => e.textContent), marks: document.querySelectorAll('.universe-place-mark[data-on]').length, stored: window.localStorage.getItem('tp-universe-controls') }));
    await sharp(png).jpeg({ quality: 84 }).toFile(join(out, `${name}-${suffix}.jpg`));
    console.log(name, suffix, JSON.stringify(tags));
  }
  if (errors.length) console.log('page errors:', errors.slice(0, 3));
} finally { await browser.close(); server.kill(); }
