/* global window */
// What flickers in a nebula's gas when the eye does not come in: the eye held at one distance from a nebula, and
// each frame-to-frame reversal counted (lib/flicker.mjs: a pixel that changes past the threshold and straight back),
// so a flicker that is not the approach's (scripts/nebula-approach.mjs) is put down to its cause:
//
//   node scripts/nebula-steady.mjs [--quality low|mid|high|ultra] [--nebula veil|cradle|maelstrom|curve-rift|all]
//     [--mode still|turn|drift|pace|pace2|sharp] [--at 2] (radii off its middle) [--rate …] [--frames 24]
//     [--size 480x270] [--step 0…4] [--threshold 12] [--motion] (the scene's clock runs: the gas breathes)
//     [--off] (the nebulae hidden: what the rest of the scene reverses alone) [--keep] (every frame's PNG)
//     [--out lab/universe/nebula-steady/<quality>] [--url …] [--chromium …]
//
// still: the eye held. turn: it turns `rate` degrees a frame about the up axis. drift: it comes in `rate` of its
// distance a frame. pace: the nebulae alone are set a pace step apart each frame (0, `rate`, 0, …), as
// lib/three/pace sets them stepping back and forth as it tries to climb; sharp: the post's sharpness alone, the
// same way; pace2: both, as the scene's paceTo sets them. Per nebula, <out>/<id>-<mode>-<at>.json holds each
// frame's reversals and mean light and the mean change between frames; the line printed is its summary. Exit 1 on
// a page error; the numbers are for reading, not a verdict.
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { hideAround } from './lib/nebula-shots.mjs';
import { reversals } from './lib/flicker.mjs';
import { reversalsAt } from './lib/nebula-approach.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const tier = typeof args.quality === 'string' ? args.quality : 'low';
const which = typeof args.nebula === 'string' ? args.nebula : 'all';
const N = Math.max(3, Number(args.frames ?? 24));
const hold = args.step === undefined ? null : Number(args.step);
const SHARP = [1, 0.85, 0.72, 0.6, 0.5]; // (lib/three/pace's STEPS, which ../src/components/universe/qualityStep.js's sharpness is)
const threshold = Number(args.threshold ?? 12);
const [W, H] = (typeof args.size === 'string' ? args.size : '480x270').split('x').map(Number);
const out = resolve(ROOT, process.env.OUT ?? (typeof args.out === 'string' ? args.out : `lab/universe/nebula-steady/${tier}`));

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
const exe = args.chromium ?? process.env.CHROME ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROME or CHROMIUM to its path)');
const gpu = Boolean(process.env.CHROME);
const browser = await chromium.launch({ executablePath: exe, args: gpu ? ['--ignore-gpu-blocklist', '--enable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: args.motion ? 'no-preference' : 'reduce' });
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
  if (m.type() === 'error' && /shader|program|GLSL|WebGL/i.test(m.text())) errors.push(m.text().slice(0, 600));
});

let failed = 0;
try {
  await mkdir(out, { recursive: true });
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(2000);
  await hideAround(page);
  await page.evaluate(() => window.__universe().pose('veil-side'));
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  const clouds = await page.evaluate(() => window.__universeDebug.scene.getObjectByName('nebulae').userData.list());
  const chosen = which === 'all' ? clouds.filter((c) => !c.id.startsWith('E:')) : clouds.filter((c) => c.id === which);
  if (!chosen.length) throw new Error(`no nebula ${which} (there are ${clouds.map((c) => c.id).join(', ')})`);
  if (args.off) await page.evaluate(() => (window.__off = true));
  const MODE = typeof args.mode === 'string' ? args.mode : 'still';
  const K = Number(args.at ?? 2);
  const RATE = Number(args.rate ?? 0.05); // degrees a frame (turn) or share a frame (drift)
  for (const c of chosen) {
    const frames = [];
    const rows = [];
    for (let i = 0; i < N; i++) {
      const row = await page.evaluate(
        async ([at, r, kk, flat, step, first, mode, rate, i, sharpSteps]) => {
          const { state, scene, THREE } = window.__universeDebug;
          const g = scene.getObjectByName('nebulae');
          const v = state.held.view;
          const centre = new THREE.Vector3(...at);
          if (first || !window.__approachDir) {
            const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
            const eye = v.target.clone().addScaledVector(fwd, -v.dist);
            const side = eye.sub(centre).setY(0);
            if (side.lengthSq() < 1) side.set(1, 0, 0);
            const lift = flat ? (55 * Math.PI) / 180 : 0;
            window.__approachDir = side.normalize().multiplyScalar(Math.cos(lift)).add(new THREE.Vector3(0, Math.sin(lift), 0)).normalize();
          }
          const k2 = mode === 'drift' ? kk * (1 - rate) ** i : kk;
          const from = centre.clone().addScaledVector(window.__approachDir, r * k2);
          v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, centre, new THREE.Vector3(0, 1, 0)));
          if (mode === 'turn') v.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (rate * i * Math.PI) / 180));
          v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
          if (mode === 'pace' || mode === 'pace2') g.userData.setLevel(i % 2 ? rate : 0);
          if (mode === 'pace2' || mode === 'sharp') window.__universeDebug.post.sharpness = sharpSteps[i % 2 ? rate : 0];
          else if (step != null) g.userData.setLevel(step);
          if (window.__off) g.visible = false;
          await window.__universe().frames(first ? 6 : 2);
          return { k: k2, step: g.userData.level() };
        },
        [c.at, c.r, K, c.form === 'vortex' || c.form === 'rift', hold, i === 0, MODE, RATE, i, SHARP],
      );
      const png = await page.screenshot({ type: 'png', timeout: 600000 });
      const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const lum = new Uint8Array(info.width * info.height);
      let sum = 0;
      for (let p = 0, q = 0; p < lum.length; p++, q += 3) {
        lum[p] = Math.round(0.2126 * data[q] + 0.7152 * data[q + 1] + 0.0722 * data[q + 2]);
        sum += lum[p];
      }
      frames.push(lum);
      rows.push({ ...row, mean: sum / lum.length });
      if (args.keep) await sharp(png).toFile(join(out, `${c.id}-${MODE}-f${String(i).padStart(3, '0')}.png`));
    }
    const at = reversalsAt(frames, threshold);
    rows.forEach((r, i) => (r.reversed = at[i]));
    const { share } = reversals(frames, { threshold });
    // mean absolute frame-to-frame change
    const diffs = frames.slice(1).map((f, i) => { let s = 0; for (let p = 0; p < f.length; p++) s += Math.abs(f[p] - frames[i][p]); return s / f.length; });
    const tot = at.reduce((a, b) => a + b, 0);
    console.log(`${c.id.padEnd(12)} ${MODE} at ${K}r: ever-reversed ${(share * 100).toFixed(2)} %, reversals/frame ${(tot / Math.max(1, N - 2)).toFixed(0)}, mean |d| ${(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(3)}, max rev ${Math.max(...at)}`);
    await writeFile(join(out, `${c.id.replace(/[^\w-]+/g, '_')}-${MODE}-${K}.json`), JSON.stringify({ rows, diffs }, null, 1));
  }
} catch (e) {
  failed++;
  errors.push(String(e?.message ?? e));
  console.log(`FAIL ${e?.message ?? e}`);
}
if (errors.length) {
  failed++;
  console.log(`FAIL page errors: ${errors.join(' | ').slice(0, 1200)}`);
}
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
