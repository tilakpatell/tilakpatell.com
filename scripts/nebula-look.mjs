/* global window */
// The nebulae looked at: one nebula shot from outside at chosen distances and
// from inside, so a change to the march (src/components/universe/nebula/) has
// a before and an after of the same pictures, and a time for each:
//
//   node scripts/nebula-look.mjs [--quality high|mid|low|ultra] [--nebula cradle|veil]
//     [--radii 3,2,1.3] (how far off its middle each outside shot is, in its gas's radii)
//     [--side 120] (seen from that many degrees round it, about the map's up, from the side the pose sees it from; the shots are then <nebula>-<radii>r-<side>.png)
//     [--inside no] (leave out the shot from inside: the Cradle's, at the map's in-nebula pose)
//     [--time no] (the pictures alone, no frame timed: a 4K frame in software takes a minute and more)
//     [--size 3840x2160] (the frame, in real pixels; 1280x720 when left out, a working size and no picture to hand in)
//     [--out lab/universe/nebula-look/<quality>] [--frames 3] [--url http://127.0.0.1:5173] [--chromium /path]
//
// Each shot is <out>/<nebula>-<radii>r.png (or cradle-inside.png), the nebula's
// heart in the middle of the frame, and <out>.json holds for each the
// milliseconds a frame took (the mean of --frames, timed in the page), the
// frame's draw calls, and the same with the nebulae hidden: the difference is
// what they cost. Headless Chromium draws in software, so the times compare
// only with each other, never with a real GPU's.
//
// A shot is native or it fails (the owner, 2026-12-15: every picture at its real 3840 x 2160, never a smaller frame
// enlarged): before each one the canvas's drawing buffer and the target the scene is drawn into (the post's) are
// read in the page, the pace's softening taken off, and the PNG's own size read back; any of the three under
// --size ends the run. The near clouds' slots are a share of the frame on every level (budget.js's row): their
// size is written beside each shot.
//
// It starts the dev server (the poses are a DEV hook) unless --url names one.
// Exit 1 on a page error or a shader that did not compile.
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
const nebula = typeof args.nebula === 'string' ? args.nebula : 'cradle';
const radii = (typeof args.radii === 'string' ? args.radii : '3,2,1.3').split(',').map(Number).filter((n) => n > 0);
const inside = args.inside !== 'no';
const side = Number(args.side ?? 0);
const timed = Math.max(1, Number(args.frames ?? 3));
const untimed = args.time === 'no';
// (a desktop proof names where a script's pictures go: scripts/desktop/proof-run.mjs's OUT)
const out = typeof args.out === 'string' ? resolve(ROOT, args.out) : process.env.OUT ? join(process.env.OUT, `${nebula}-${tier}`) : resolve(ROOT, `lab/universe/nebula-look/${tier}`);
const [W, H] = (typeof args.size === 'string' ? args.size : '1280x720').split('x').map(Number);
if (!(W > 0 && H > 0)) throw new Error('--size is <width>x<height>');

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
// (reduced motion: the scene's clock stands still, so the gas is at the same breath in every shot)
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

const report = { tier, nebula, viewport: [W, H], shots: {}, errors };
// the frame's real sizes, read in the page: the canvas's buffer, the scene's target, the near clouds' slots
const sizes = () =>
  page.evaluate(async () => {
    const { renderer, post, scene, THREE } = window.__universeDebug;
    if (post) post.sharpness = 1; // (the pace softens a slow frame: a picture is drawn at the screen's own pixels)
    await window.__universe().frames(2);
    const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = post?.target;
    const slots = [0, 1].map((k) => scene.getObjectByName(`nebula-slot-${k}`)?.material.uniforms).filter(Boolean);
    const slot = scene.getObjectByName('nebula-clouds')?.material.uniforms;
    return {
      buffer: [buffer.x, buffer.y],
      scene: target ? [target.width, target.height] : [buffer.x, buffer.y],
      slots: slot ? ['uMarch0', 'uMarch1'].map((n) => slot[n]?.value?.image).filter((i) => i?.width).map((i) => [i.width, i.height]) : slots.length,
    };
  });
const native = async (name, png, real) => {
  const meta = await sharp(png).metadata();
  const under = [['the canvas’s buffer', real.buffer], ['the scene’s target', real.scene], ['the picture', [meta.width, meta.height]]].filter(([, [w, h]]) => w < W || h < H);
  if (under.length) throw new Error(`${name}: ${under.map(([what, [w, h]]) => `${what} is ${w} × ${h}`).join(', ')}, under ${W} × ${H}`);
};
// a frame's time and draw calls, the mean of `timed` frames, with the nebulae shown or hidden
const measure = (shown) =>
  page.evaluate(
    async ([on, n]) => {
      const { scene, renderer } = window.__universeDebug;
      const g = scene.getObjectByName('nebulae');
      g.visible = on;
      await window.__universe().frames(2);
      const t0 = performance.now();
      await window.__universe().frames(n);
      const ms = (performance.now() - t0) / n;
      g.visible = true;
      return { ms: Math.round(ms), calls: renderer.info.render.calls };
    },
    [shown, timed],
  );
const take = async (name) => {
  const withThem = untimed ? null : await measure(true);
  const real = await sizes();
  const png = await page.screenshot({ type: 'png', timeout: 1800000 });
  await native(name, png, real);
  await writeFile(join(out, `${name}.png`), png);
  const without = untimed ? null : await measure(false);
  report.shots[name] = { ...(untimed ? {} : { ms: withThem.ms, calls: withThem.calls, msWithout: without.ms, callsWithout: without.calls }), ...real };
  console.log(`${name.padEnd(18)} ${JSON.stringify(report.shots[name])}`);
};

let failed = 0;
try {
  await mkdir(out, { recursive: true });
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(2000);
  await hideAround(page);
  // (a pose first, so the view is held; then the held view moved to where the shot is from)
  await page.evaluate(() => window.__universe().pose('veil-side'));
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  let warm = false;
  for (const r of radii) {
    await page.evaluate(
      async ([id, k, turn]) => {
        const { state, scene, THREE } = window.__universeDebug;
        const g = scene.getObjectByName(`deep-${id}`);
        if (!g) throw new Error(`no deep-${id} in the scene`);
        // (its gas's radius is the map's own: deep.js's cloud, the module the page already holds)
        const { WONDERS } = await import('/src/components/universe/deep.js');
        const cloud = WONDERS.find((w) => w.id === id).cloud;
        const at = g.position.clone();
        const v = state.held.view;
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
        const eye = v.target.clone().addScaledVector(fwd, -v.dist);
        // from the side it was seen from, level with it, that many radii off its middle, its heart in the middle of the frame
        // (the side is taken once, from the pose: every shot of a run is on one line)
        window.__lookFrom ??= eye.sub(at).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (turn * Math.PI) / 180);
        const from = at.clone().addScaledVector(window.__lookFrom, cloud * k);
        v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, at, new THREE.Vector3(0, 1, 0)));
        v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
      },
      [nebula, r, side],
    );
    if (!warm) {
      // (the first view, untimed: the gas's volume is made in a worker and the slots' program compiled as a cloud first comes near)
      warm = true;
      await page.waitForFunction(() => window.__universe().frames(2).then(() => window.__universeDebug.scene.getObjectByName('nebula-clouds')?.material.uniforms.uNurseryReady?.value !== 0), null, { timeout: 300000, polling: 1000 });
      await page.evaluate(() => window.__universe().frames(4));
    }
    await take(side ? `${nebula}-${r}r-${side}` : `${nebula}-${r}r`);
  }
  if (inside) {
    await page.evaluate(() => window.__universe().pose('in-nebula'));
    await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
    await take('cradle-inside');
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
await writeFile(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
