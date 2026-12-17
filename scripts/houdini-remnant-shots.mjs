/* global window */
// A remnant in the game, from three fixed cameras: the Veil (deep.js's `veil`)
// on the universe map, drawn on the graphics chip at the frame's real pixels,
// so a remnant is judged where a visitor sees it (the owner's rule, #3001)
// and every run of it, by anyone, is shot from the same places:
//
//   far     2.6 of its radii off its middle, the whole shell in the frame
//   near    just outside the shell (1.2 radii), looking at where its line of sight grazes the shell's mean
//           radius (0.85), 45 degrees round: the sheet edge on, its threads across the middle of the frame
//   inside  0.4 radii off its middle, looking through the hollow at the far wall
//
//   node scripts/houdini-remnant-shots.mjs [--quality ultra] [--size 3840x2160]
//     [--cameras far,near,inside] [--remnant <member>] (a solved shell in place of today's, remnant.js's switch)
//     [--tag before] [--out C:/houdini-space/remnants/shots] [--frames 20] [--url http://127.0.0.1:5173]
//
// Writes <out>/<tag>-<quality>-<camera>.png, a 100% crop of each from its
// middle (<...>-crop.png, 1280 x 720 of the frame's own pixels) and
// <out>/<tag>-<quality>.json: for each camera the frame's time (the mean of
// --frames, on the chip's own clock and the page's) with the nebulae shown and hidden, the frame's real
// sizes, and the renderer. A frame under --size, or drawn in software, fails.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { gpuArgs, isSoftware } from './desktop/proof-gpu.mjs';
import { parseArgs } from './lib/args.mjs';
import { hideAround } from './lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (name, or) => (typeof args[name] === 'string' ? args[name] : or);
const tier = text('quality', 'ultra');
const [W, H] = text('size', '3840x2160').split('x').map(Number);
const out = resolve(text('out', process.env.OUT || 'C:/houdini-space/remnants/shots'));
const tag = text('tag', 'before');
const remnant = text('remnant', '');
const timed = Math.max(1, Number(text('frames', '20')));
// (the cameras' line turned this far about the map's up from the pose's, degrees: at 0 a\n// system's sun stands in front of the Veil's middle from the far camera)
const turn = Number(text('turn', '120'));

// Each camera: the eye and where it looks, in the Veil's radii, on the line the
// pose `veil-side` sees it from (x toward the eye, y the map's up, z to the side).
const CAMERAS = Object.freeze({
  far: { eye: [2.6, 0, 0], look: [0, 0, 0] },
  // (the grazing point: cos 45 = 0.85 / 1.2; it looked at 60 degrees round before, past the limb, and missed the shell)
  near: { eye: [1.2, 0.08, 0], look: [0.6, 0, 0.6] },
  inside: { eye: [0.4, 0, 0], look: [-1, 0, 0] },
});
const cameras = text('cameras', 'far,near,inside').split(',').filter((c) => CAMERAS[c]);

async function serve() {
  const given = text('url', null);
  if (given) return { base: given.replace(/\/$/, ''), stop: () => {} };
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  const child = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) return { base, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error('the dev server did not come up');
}

async function browserPath() {
  if (args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM) return args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM;
  for (const root of [join(homedir(), 'AppData/Local/ms-playwright'), '/opt/pw-browsers']) {
    for (const n of (await readdir(root).catch(() => [])).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
      const exe = ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome'].map((p) => join(root, n, p)).find(existsSync);
      if (exe) return exe;
    }
  }
  throw new Error('no Chromium (pass --chromium)');
}

const { base, stop } = await serve();
const browser = await chromium.launch({ executablePath: await browserPath(), args: gpuArgs([], { uncapped: true }) });
const errors = [];
const report = { tier, size: [W, H], turn, remnant: remnant || null, cameras: {}, at: new Date().toISOString() };
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-quality', q);
    window.localStorage.setItem('tp-universe-ship', '"falcon"');
    window.__tpKeepFrames = true;
  }, tier);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  page.on('console', (m) => m.type() === 'error' && /shader|program|GLSL|WebGL/i.test(m.text()) && errors.push(m.text().slice(0, 1500)));
  const switches = remnant ? `&remnant=${encodeURIComponent(remnant)}` : '';
  await page.goto(`${base}/?quality=${tier}&calibrate=off${switches}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  report.renderer = await page.evaluate(() => {
    const gl = window.__universeDebug.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });
  if (isSoftware(report.renderer)) throw new Error(`drawn in software (${report.renderer}): these frames are the chip's`);
  await page.waitForTimeout(2000);
  await hideAround(page);
  await page.evaluate(() => window.__universe().pose('veil-side'));
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  let warm = false;
  for (const name of cameras) {
    await page.evaluate(async ({ eye, look, turn }) => {
      const { state, scene, THREE } = window.__universeDebug;
      const { WONDERS } = await import('/src/components/universe/deep.js');
      const cloud = WONDERS.find((w) => w.id === 'veil').cloud;
      const at = scene.getObjectByName('deep-veil').position.clone();
      const v = state.held.view;
      const up = new THREE.Vector3(0, 1, 0);
      if (!window.__remnantAxes) {
        const seen = v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
        const x = seen.sub(at).setY(0).normalize().applyAxisAngle(up, (turn * Math.PI) / 180);
        window.__remnantAxes = { x, z: new THREE.Vector3().crossVectors(x, up).normalize() };
      }
      const { x, z } = window.__remnantAxes;
      const point = ([a, b, c]) => at.clone().addScaledVector(x, a * cloud).addScaledVector(up, b * cloud).addScaledVector(z, c * cloud);
      const from = point(eye);
      v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, point(look), up));
      v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
    }, { ...CAMERAS[name], turn });
    if (!warm) {
      warm = true;
      await page.waitForFunction(() => window.__universe().frames(2).then(() => window.__universeDebug.scene.getObjectByName('nebula-clouds')?.material.uniforms.uNurseryReady?.value !== 0), null, { timeout: 300000, polling: 1000 });
      await page.evaluate(() => window.__universe().frames(8));
    }
    // a frame's time on the chip: every draw of the renderer between two frames timed by the GPU's own clock
    // (EXT_disjoint_timer_query_webgl2), summed, the mean over the frames; the page's own clock beside it
    const time = (shown) =>
      page.evaluate(
        async ([on, n]) => {
          const { scene, renderer } = window.__universeDebug;
          const gl = renderer.getContext();
          const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
          if (ext && !renderer.__timed) {
            const draw = renderer.render.bind(renderer);
            renderer.__timed = { queries: [], busy: false, on: false };
            const t = renderer.__timed;
            renderer.render = (s, c) => {
              if (!t.on || t.busy) return draw(s, c);
              t.busy = true;
              const q = gl.createQuery();
              gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
              try {
                return draw(s, c);
              } finally {
                gl.endQuery(ext.TIME_ELAPSED_EXT);
                t.busy = false;
                t.queries.push(q);
              }
            };
          }
          const g = scene.getObjectByName('nebulae');
          g.visible = on;
          await window.__universe().frames(6);
          const t = renderer.__timed;
          if (t) {
            t.queries = [];
            t.on = true;
          }
          const t0 = performance.now();
          await window.__universe().frames(n);
          const ms = (performance.now() - t0) / n;
          let gpu = null;
          if (t) {
            t.on = false;
            let sum = 0;
            for (const q of t.queries) {
              for (let k = 0; k < 400 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 5));
              sum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
              gl.deleteQuery(q);
            }
            gpu = gl.getParameter(ext.GPU_DISJOINT_EXT) ? null : sum / n;
          }
          g.visible = true;
          return { ms: Math.round(ms * 100) / 100, gpu: gpu === null ? null : Math.round(gpu * 100) / 100 };
        },
        [shown, timed],
      );
    const hidden = await time(false);
    const shown = await time(true);
    const real = await page.evaluate(async () => {
      const { renderer, post, THREE } = window.__universeDebug;
      if (post) post.sharpness = 1; // (the pace softens a slow frame: a picture is drawn at the screen's own pixels)
      await window.__universe().frames(4);
      const b = renderer.getDrawingBufferSize(new THREE.Vector2());
      return { buffer: [b.x, b.y], scene: post?.target ? [post.target.width, post.target.height] : [b.x, b.y] };
    });
    const png = await page.screenshot({ type: 'png', timeout: 600000 });
    const meta = await sharp(png).metadata();
    if (meta.width < W || meta.height < H || real.buffer[0] < W || real.buffer[1] < H || real.scene[0] < W) throw new Error(`${name}: the frame is ${real.buffer}, its scene ${real.scene} and the picture ${meta.width} × ${meta.height}, under ${W} × ${H}`);
    const file = `${tag}-${tier}-${name}`;
    await mkdir(out, { recursive: true });
    await writeFile(join(out, `${file}.png`), png);
    const cw = Math.min(1280, W);
    const ch = Math.min(720, H);
    await sharp(png).extract({ left: Math.round((W - cw) / 2), top: Math.round((H - ch) / 2), width: cw, height: ch }).png().toFile(join(out, `${file}-crop.png`));
    await sharp(png).resize(1920).jpeg({ quality: 90 }).toFile(join(out, `${file}.jpg`));
    report.cameras[name] = { gpuMs: shown.gpu, gpuMsHidden: hidden.gpu, nebulaGpuMs: shown.gpu === null || hidden.gpu === null ? null : Math.round((shown.gpu - hidden.gpu) * 100) / 100, ms: shown.ms, msHidden: hidden.ms, ...real };
    console.log(file, JSON.stringify(report.cameras[name]));
  }
} catch (e) {
  errors.push(String(e?.message ?? e));
}
report.errors = errors;
await mkdir(out, { recursive: true });
await writeFile(join(out, `${tag}-${tier}.json`), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
stop();
if (errors.length) console.log(`FAIL ${errors.join(' | ').slice(0, 3000)}`);
process.exit(errors.length ? 1 : 0);
