/* global window */
// What flickers as a ship comes in to a nebula: the eye carried in a straight line from far off to inside its gas,
// a frame at each small step, and every frame-to-frame reversal counted (lib/flicker.mjs: a pixel that changes past
// the threshold and straight back), beside what the renderer was told at that step, so a burst of flicker is put
// down to its cause rather than guessed at:
//
//   node scripts/nebula-approach.mjs [--quality low|mid|high|ultra] [--nebula veil|cradle|maelstrom|curve-rift|all]
//     [--from 12] [--to 0.3] (radii off its middle, first and last) [--frames 160] [--size 480x270]
//     [--step 0|1|2|3] (hold the nebulae at this quality step; left out, whatever the pace sets)
//     [--threshold 12] [--out lab/universe/nebula-approach/<quality>] [--url …] [--chromium …]
//
// The eye is at from · (to / from)^(i / (n − 1)) radii at frame i: each frame the same share nearer, so a smooth
// approach changes every pixel one way for many frames and only a flicker turns straight back. Spirals (vortex,
// rift) are come at from 55° over their disc, the rest level, from the side the veil-side pose looks from. The
// scene's clock stands still (reduced motion), so the gas does not breathe between frames: only the eye moves.
//
// Per nebula, <out>/<id>.json: for each frame the distance in radii, the reversals there (pixels whose change into
// it and out of it both pass the threshold, opposite ways), the frame's mean light, and the renderer's own numbers
// at that distance from nebula/rules.js and ../budget.js (detail, steps, the slot's share, the painting's share,
// the eye's gain) with the quality step read from the page; and the frames where any of those changes step.
// <out>/<id>-strip.jpg is every tenth frame in a row, <out>/<id>-heat.jpg the last frame with each pixel that
// reversed in red. Exit 1 on a page error; the numbers are for reading, not a verdict (nebula-check holds those).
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
import { heat, reversals } from './lib/flicker.mjs';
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
const FROM = Number(args.from ?? 12);
const TO = Number(args.to ?? 0.3);
const N = Math.max(3, Number(args.frames ?? 160));
const hold = args.step === undefined ? null : Number(args.step);
const threshold = Number(args.threshold ?? 12);
const [W, H] = (typeof args.size === 'string' ? args.size : '480x270').split('x').map(Number);
const out = resolve(ROOT, process.env.OUT ?? (typeof args.out === 'string' ? args.out : `lab/universe/nebula-approach/${tier}${hold == null ? '' : `-step${hold}`}`));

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
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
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
  // (the eye's direction to each held once, from where the pose looks: every frame of one approach is on one line)
  const summary = {};
  for (const c of chosen) {
    const frames = [];
    const rows = [];
    let last = null;
    for (let i = 0; i < N; i++) {
      const k = FROM * (TO / FROM) ** (i / (N - 1));
      const row = await page.evaluate(
        async ([at, r, kk, flat, step, first]) => {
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
          const from = centre.clone().addScaledVector(window.__approachDir, r * kk);
          // (looking a little past the middle, so the eye never looks straight down its own line once inside)
          v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, centre, new THREE.Vector3(0, 1, 0)));
          v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
          if (step != null) g.userData.setLevel(step);
          await window.__universe().frames(first ? 6 : 2);
          const R = await import('/src/components/universe/nebula/rules.js');
          const B = await import('/src/components/universe/budget.js');
          const lvl = g.userData.level();
          const paced = B.nebulaAtStep(B.nebulaBudget(window.localStorage.getItem('tp-quality')), lvl);
          const dist = r * kk;
          const detail = R.detailAt(dist, r);
          const ionised = !flat; // (index.js: forms up to the nursery; a spiral is not)
          const size = ionised ? 1 - THREE.MathUtils.smoothstep(dist / r, R.MID_IN, R.MID_OUT) : 0;
          const slotted = detail > 0 || size > 0;
          const minimum = THREE.MathUtils.lerp(paced.farSteps, R.midSteps(paced, slotted), size);
          const row = B.nebulaBudget(window.localStorage.getItem('tp-quality'));
          const steps = slotted ? row.nearSteps : Math.max(R.stepsAt(detail, paced), Math.round(minimum)); // (index.js: a slotted cloud at the row's near steps, whatever the step)
          return { k: kk, step: lvl, detail, steps, share: R.slotShare(row, steps) * (slotted ? R.slotFit(row, paced) : 1), paint: R.paintAt(dist, r), gain: R.adaptGain(R.skyShare(dist, r)), inside: g.userData.inside()?.id ?? null };
        },
        [c.at, c.r, k, c.form === 'vortex' || c.form === 'rift', hold, i === 0],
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
      if (i % 10 === 0 || i === N - 1) await sharp(png).resize(160, 90).toFile(join(out, `${c.id}-f${String(i).padStart(3, '0')}.png`));
      last = { data, info };
    }
    const at = reversalsAt(frames, threshold);
    rows.forEach((r, i) => (r.reversed = at[i]));
    const { count, share } = reversals(frames, { threshold });
    // where any of the renderer's numbers steps
    const changes = [];
    for (let i = 1; i < rows.length; i++) {
      for (const key of ['step', 'steps', 'inside']) if (rows[i][key] !== rows[i - 1][key]) changes.push({ frame: i, k: +rows[i].k.toFixed(3), what: key, from: rows[i - 1][key], to: rows[i][key] });
    }
    const worst = rows.map((r, i) => ({ frame: i, k: +r.k.toFixed(3), reversed: r.reversed, steps: r.steps, share: +r.share.toFixed(3), paint: +r.paint.toFixed(3), detail: +r.detail.toFixed(3) })).sort((a, b) => b.reversed - a.reversed).slice(0, 12);
    const rgba = Buffer.alloc(last.info.width * last.info.height * 4);
    for (let p = 0, q = 0; q < last.data.length; p += 4, q += 3) {
      rgba[p] = last.data[q];
      rgba[p + 1] = last.data[q + 1];
      rgba[p + 2] = last.data[q + 2];
      rgba[p + 3] = 255;
    }
    await sharp(heat(rgba, count, W, H), { raw: { width: W, height: H, channels: 4 } }).jpeg().toFile(join(out, `${c.id}-heat.jpg`));
    const thumbs = (await readdir(out)).filter((f) => f.startsWith(`${c.id}-f`) && f.endsWith('.png')).sort();
    await sharp({ create: { width: 160 * thumbs.length, height: 90, channels: 3, background: '#000' } })
      .composite(thumbs.map((f, i) => ({ input: join(out, f), left: 160 * i, top: 0 })))
      .jpeg({ quality: 88 })
      .toFile(join(out, `${c.id}-strip.jpg`));
    summary[c.id] = { share, worst, changes };
    await writeFile(join(out, `${c.id.replace(/[^\w-]+/g, '_')}.json`), `${JSON.stringify({ tier, hold, threshold, from: FROM, to: TO, frames: N, size: [W, H], share, worst, changes, rows }, null, 2)}\n`);
    console.log(`${c.id.padEnd(12)} pixels that ever reversed ${(share * 100).toFixed(2)} %; worst frames ${worst.slice(0, 5).map((w) => `${w.frame}@${w.k}r:${w.reversed}`).join(' ')}; steps change at ${changes.filter((x) => x.what === 'steps').length} frames`);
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
