/* global window */
// A hero ship's exhaust as a clip, the sparks it sheds (exhaustSparks.js)
// beside the same frames without them: cruising, boosting and let go, the
// ship weaving as a pilot does, drawn by scripts/preview/exhaust.html in
// software GL frame by frame (so it's smooth however slow the drawing is),
// then put together with ffmpeg.
// With the dev server up (npx vite --port 5173):
//   node scripts/exhaust-clips.mjs [kind] [out.mp4]
//     kind: falcon (the default), xwing, cruiser or rv
//   VIEW=quarter (exhaust.html's views)  LENGTH_S=6  FPS=30  W=640  H=400
//   WEAVE=0.22 (radians)  STEPS=18  BEFORE=1 (0: the sparks alone, no before)
//   PORT, WAIT
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const kind = process.argv[2] ?? 'falcon';
const out = process.argv[3] ?? `exhaust-${kind}.mp4`;
const PORT = process.env.PORT ?? '5173';
const W = Number(process.env.W ?? 640);
const H = Number(process.env.H ?? 400);
const FPS = Number(process.env.FPS ?? 30);
const SECONDS = Number(process.env.LENGTH_S ?? 6);
const VIEW = process.env.VIEW ?? 'quarter';
const WEAVE = Number(process.env.WEAVE ?? 0.22);
const BEFORE = process.env.BEFORE !== '0';
// cruising, then boosting from a quarter of the way in, let go at three quarters
const boostAt = (s) => (s >= SECONDS * 0.25 && s < SECONDS * 0.75 ? 1 : 0);

const dir = mkdtempSync(join(tmpdir(), 'exhaust-clip-'));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/scripts/preview/exhaust.html?kind=${kind}&w=${W}&h=${H}&steps=${process.env.STEPS ?? 18}`);
  const real = await page.waitForFunction(() => window.__exhaust?.ready, null, { timeout: Number(process.env.WAIT ?? 180000), polling: 250 }).then(
    () => true,
    () => false,
  );
  if (!real) console.log(`no ${kind} model: its built stand-in`);
  // (a second's run-in, so the clip opens on a flame already burning and sparks already out)
  for (let i = 0; i < FPS; i++) await page.evaluate((a) => window.__exhaust.frame(...a), [VIEW, 1, 0, { dt: 1 / FPS, weave: WEAVE }]);
  const frames = Math.round(SECONDS * FPS);
  for (let i = 0; i < frames; i++) {
    const s = i / FPS;
    await page.evaluate((a) => window.__exhaust.frame(...a), [VIEW, 1, boostAt(s), { dt: 1 / FPS, weave: WEAVE }]);
    const name = String(i).padStart(4, '0');
    writeFileSync(join(dir, `after-${name}.png`), await page.locator('canvas').screenshot());
    if (BEFORE) {
      await page.evaluate(() => window.__exhaust.redraw(false));
      writeFileSync(join(dir, `before-${name}.png`), await page.locator('canvas').screenshot());
    }
    if (i % FPS === 0) console.log(`${kind}: ${s.toFixed(0)} s of ${SECONDS}`);
  }
  const input = (which) => ['-framerate', String(FPS), '-i', join(dir, `${which}-%04d.png`)];
  const encode = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart'];
  if (BEFORE) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...input('before'), ...input('after'), '-filter_complex', 'hstack=inputs=2', ...encode, out]);
  else execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...input('after'), ...encode, out]);
  console.log(`${frames} frames of the ${kind}'s exhaust${BEFORE ? ', before | after' : ''}: ${out}`);
  if (errors.length) {
    console.log('page errors:', errors.slice(0, 5));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
