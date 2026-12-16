/* global window */
// A film of a nebula flown at: the eye carried along one straight line toward
// its middle, a frame drawn and kept at each step, and the frames encoded as
// H.264 in BT.709:
//
//   node scripts/nebula-film.mjs [--quality ultra|high|mid|low] [--nebula veil|cradle]
//     [--from 6] [--to 0.9] (how far off its middle the first and the last frame are, in its gas's bounding radii)
//     [--frames 120] [--fps 24] [--size 3840x2160] [--out lab/universe/nebula-film/<nebula>-<quality>]
//     [--keep] (leave the frames' PNGs beside the film) [--url http://127.0.0.1:5173] [--chromium /path]
//
// Never a recording of the screen: this is stepped. Frame i of n is drawn with
// the eye at from · (to / from)^(s(i / (n − 1))) radii, s the smoothstep, so
// the approach is at an even rate of closing (each second the same share
// nearer) and eases in and out; the scene's clock stands still (reduced
// motion), so the gas is at one breath and only the eye moves, by the same
// rule at any frame rate and on any machine. A frame is native or the run
// ends: the canvas's buffer, the scene's target and the PNG are each held to
// --size, as scripts/nebula-look.mjs holds a shot. ffprobe then reads the
// film back: its codec, size, frame count, rate and colour tags must be the
// ones asked for. <out>.mp4 is the film, <out>.json what was drawn and probed,
// and <out>-frame-<n>.png its first, middle and last frames.
//
// It starts the dev server (the poses are a DEV hook) unless --url names one.
// Exit 1 on a page error, a frame under size or a film that probes wrong.
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { hideAround } from './lib/nebula-shots.mjs';
import { filmRadii, probeFaults } from './lib/nebula-film.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const tier = typeof args.quality === 'string' ? args.quality : 'ultra';
const nebula = typeof args.nebula === 'string' ? args.nebula : 'veil';
const [W, H] = (typeof args.size === 'string' ? args.size : '3840x2160').split('x').map(Number);
const count = Math.max(2, Number(args.frames ?? 120));
const fps = Number(args.fps ?? 24);
const radii = filmRadii(Number(args.from ?? 6), Number(args.to ?? 0.9), count);
// (a desktop proof names where a script's pictures go: scripts/desktop/proof-run.mjs's OUT)
const out = typeof args.out === 'string' ? resolve(ROOT, args.out) : process.env.OUT ? join(process.env.OUT, `${nebula}-${tier}`) : resolve(ROOT, `lab/universe/nebula-film/${nebula}-${tier}`);
const framesDir = `${out}-frames`;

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
// (with no Chromium of Playwright's own, the machine's: a desktop with a graphics chip draws with it)
const browser = await chromium.launch(exe ? { executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] } : { args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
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

const report = { tier, nebula, size: [W, H], frames: count, fps, radii: [radii[0], radii.at(-1)], errors };
let failed = 0;
try {
  await rm(framesDir, { recursive: true, force: true });
  await mkdir(dirname(out), { recursive: true });
  await mkdir(framesDir, { recursive: true });
  await page.goto(`${base}/?quality=${tier}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 900000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(2000);
  await hideAround(page);
  await page.evaluate(() => window.__universe().pose('veil-side'));
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  report.renderer = await page.evaluate(() => {
    const gl = window.__universeDebug.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  for (let i = 0; i < count; i++) {
    const real = await page.evaluate(
      async ([id, k, first]) => {
        const { state, scene, renderer, post, THREE } = window.__universeDebug;
        const g = scene.getObjectByName(`deep-${id}`);
        if (!g) throw new Error(`no deep-${id} in the scene`);
        const { WONDERS } = await import('/src/components/universe/deep.js');
        const cloud = WONDERS.find((w) => w.id === id).cloud;
        const at = g.position.clone();
        const v = state.held.view;
        // (one line for the whole film: the side the pose sees it from, level with it)
        window.__filmFrom ??= v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist).sub(at).setY(0).normalize();
        const from = at.clone().addScaledVector(window.__filmFrom, cloud * k);
        v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, at, new THREE.Vector3(0, 1, 0)));
        v.target.copy(from).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), v.dist);
        if (post) post.sharpness = 1;
        // (the first frame waits for the gas's volume, made in a worker, and for the sky behind to arrive)
        if (first) {
          for (let n = 0; n < 200 && scene.getObjectByName('nebula-clouds')?.material.uniforms.uNurseryReady?.value === 0; n++) await window.__universe().frames(2);
          await window.__universe().frames(12);
        }
        await window.__universe().frames(2);
        const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
        const target = post?.target;
        return { buffer: [buffer.x, buffer.y], scene: target ? [target.width, target.height] : [buffer.x, buffer.y] };
      },
      [nebula, radii[i], i === 0],
    );
    const png = await page.screenshot({ type: 'png', timeout: 1800000 });
    const meta = await sharp(png).metadata();
    const under = [['the canvas’s buffer', real.buffer], ['the scene’s target', real.scene], ['the frame', [meta.width, meta.height]]].filter(([, [w, h]]) => w < W || h < H);
    if (under.length) throw new Error(`frame ${i + 1}: ${under.map(([what, [w, h]]) => `${what} is ${w} × ${h}`).join(', ')}, under ${W} × ${H}`);
    await writeFile(join(framesDir, `${String(i + 1).padStart(5, '0')}.png`), png);
    // (three of its frames kept as pictures beside the film: the first, the middle and the last)
    if (i === 0 || i === Math.floor(count / 2) || i === count - 1) await writeFile(`${out}-frame-${String(i + 1).padStart(5, '0')}.png`, png);
    if (i === 0) Object.assign(report, real);
    if (i % 12 === 0 || i === count - 1) console.log(`frame ${i + 1} of ${count}, ${radii[i].toFixed(2)} radii`);
  }
} catch (e) {
  failed++;
  errors.push(String(e?.message ?? e));
  console.log(`FAIL ${e?.message ?? e}`);
}
await browser.close();
server?.kill();

if (!failed) {
  // H.264, BT.709 from full-range RGB, 4:2:0 at limited range as every player expects, the tags written
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(framesDir, '%05d.png'), '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(args.crf ?? 16), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', `${out}.mp4`], { stdio: 'inherit' });
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_read_frames,color_space,color_primaries,color_transfer,color_range', '-of', 'json', `${out}.mp4`], { encoding: 'utf8' })).streams[0];
  report.film = probe;
  const faults = probeFaults(probe, { width: W, height: H, frames: count, fps });
  if (faults.length) {
    failed++;
    console.log(`FAIL the film: ${faults.join('; ')}`);
  } else console.log(`ok   ${out}.mp4 ${probe.codec_name} ${probe.width}x${probe.height} ${probe.nb_read_frames} frames at ${probe.r_frame_rate}, ${probe.color_space}`);
  if (!args.keep) await rm(framesDir, { recursive: true, force: true });
}
if (errors.length) {
  failed++;
  console.log(`FAIL page errors: ${errors.join(' | ').slice(0, 1200)}`);
}
await writeFile(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`);
process.exit(failed ? 1 : 0);
