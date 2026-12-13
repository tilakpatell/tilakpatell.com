/* global window */
// The key star's light in the dust (src/lib/three/light/shafts.js,
// src/components/universe/dustLight.js), seen: each pose of the universe map
// shot twice in the same frame, the shafts held off and then as the place
// has them, side by side, with the gain, the dust round the ship and the
// frame's draw calls beside them.
//
//   node scripts/dust-light-shots.mjs [--quality high|mid|low] [--poses falcon-sun,belt,station]
//     [--out lab/dust-light] [--url http://127.0.0.1:5173] [--full] (a third picture, the gain held at 1:
//     a belt's dust wherever the pose is)
//     [--level 0] (the pace's step held at each pose, runtime/quality.js's setLevel: 0, the whole picture,
//     where a chip that draws in software would calibrate to its last step and draw no shafts)
//
// It starts the dev server (the poses and `window.__universeDebug.dust` are
// DEV hooks) unless --url names one, and opens /universe in headless Chromium
// at 1280 × 720. Headless Chromium draws in software: the pictures are right,
// the frame times mean nothing. Writes <out>/<tier>-<pose>.jpg (off | on) and
// <out>/<tier>.json.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
}
const tier = typeof args.quality === 'string' ? args.quality : 'high';
const poses = (typeof args.poses === 'string' ? args.poses : 'falcon-sun,belt,station').split(',');
const level = args.level === undefined ? 0 : Math.max(0, Math.floor(Number(args.level)));
const out = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/dust-light');

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) throw new Error('the dev server did not come up');
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find((e) => existsSync(e));
const browser = await chromium.launch({ ...(process.env.CHROMIUM || exe ? { executablePath: process.env.CHROMIUM ?? exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
await mkdir(out, { recursive: true });
const report = { tier, viewport: [1280, 720], level, poses: {} };
let failed = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
  page.on('console', (m) => m.type() === 'error' && /shader|WebGL|GLSL|program/i.test(m.text()) && errors.push(m.text()));
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(2000);
  // (the pace held at a step: a chip that draws in software calibrates to its last, where there are no shafts)
  const hold = async () => {
    for (let i = 0; i < 2; i++) {
      await page.evaluate((l) => {
        window.__RUNTIME__?.quality?.setLevel?.(l);
        window.__RUNTIME__?.current?.world?.lowerQuality?.(l);
      }, level);
      await page.evaluate(() => window.__universe().frames(2));
    }
  };
  const shoot = async (gain) => {
    await page.evaluate((h) => window.__universeDebug.dust(h), gain);
    await page.evaluate(() => window.__universe().frames(4));
    const calls = await page.evaluate(() => window.__universe().calls);
    return { png: await page.screenshot({ type: 'png' }), calls };
  };
  for (const name of poses) {
    try {
      await page.evaluate((n) => window.__universe().pose(n), name);
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      await hold();
      await page.evaluate(() => window.__universe().frames(6));
      const off = await shoot(0);
      const on = await shoot(null);
      const state = await page.evaluate(() => window.__universeDebug.dust());
      const shots = [off.png, on.png];
      if (args.full) shots.push((await shoot(1)).png);
      await page.evaluate(() => window.__universeDebug.dust(null));
      const w = 1280 * shots.length;
      await sharp({ create: { width: w, height: 720, channels: 3, background: '#000' } })
        .composite(shots.map((input, i) => ({ input, left: 1280 * i, top: 0 })))
        .jpeg({ quality: 82 })
        .toFile(join(out, `${tier}-${name}.jpg`));
      // how much light the shafts add, over the frame: the mean of the two pictures, 0 … 255
      const mean = async (png) => (await sharp(png).stats()).channels.slice(0, 3).reduce((s, c) => s + c.mean, 0) / 3;
      report.poses[name] = { gain: Number(state.gain.toFixed(3)), medium: state.medium === null ? null : Number(state.medium.toFixed(3)), colour: state.colour.map((c) => Number(c.toFixed(4))), calls: { off: off.calls, on: on.calls }, mean: { off: Number((await mean(off.png)).toFixed(2)), on: Number((await mean(on.png)).toFixed(2)) } };
      console.log(`ok   ${tier} ${name.padEnd(14)} gain ${report.poses[name].gain}  medium ${report.poses[name].medium}  calls ${off.calls} → ${on.calls}  mean ${report.poses[name].mean.off} → ${report.poses[name].mean.on}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${tier} ${name}: ${e.message}`);
    }
  }
  if (errors.length) {
    failed++;
    console.log(`FAIL ${tier}: page errors\n  ${errors.slice(0, 5).join('\n  ')}`);
  }
  report.errors = errors;
  await writeFile(join(out, `${tier}.json`), `${JSON.stringify(report, null, 2)}\n`);
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
