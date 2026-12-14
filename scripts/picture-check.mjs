/* global window */
// The one picture, shot (docs/superpowers/HANDOFF-one-picture.md): its test
// scene (scripts/fixtures/picture-check.js) on the classic renderer and on
// the node renderer, from the lit side, the unlit side and far off through
// the air, and in space from the lit and the unlit side, and the two
// renderers held to each other: the sky's measure the same, and no more
// than `--most` of a frame's pixels further apart than 8/255 (the two
// filter a shadow's edge differently, and nothing else).
//
//   node scripts/picture-check.mjs [--out lab/picture] [--tier high] [--most 2.5] [--pairs <folder>]
//     --pairs: also the before and after pictures, <folder>/<view>-before.jpg (the same scene the
//     old way: the house look, a hemisphere light, Neutral) and <view>-after.jpg (the picture)
//
// Through a dev server it starts itself (Vite, port 5196) and Chromium's
// software GL; writes <out>/<renderer>-<side>.png. lab/* is git-ignored.
// Exits 1 where the twins disagree or a page throws.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const OUT = arg('out', 'lab/picture');
const TIER = arg('tier', 'high');
const MOST = Number(arg('most', 2.5));
const PAIRS = arg('pairs', '');
const PORT = Number(process.env.PORT ?? 5196);
const SIDES = [
  ['lit', ''],
  ['unlit', ''],
  ['far', '&vis=6000'],
  ['space-lit', ''],
  ['space-unlit', ''],
];

const { createServer } = await import('vite');
const vite = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1', watch: null }, logLevel: 'error' });
await vite.listen();
let browser;
let bad = 0;
try {
  mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => {
    bad += 1;
    console.error(`page error: ${String(e).slice(0, 300)}`);
  });
  const shoot = async (renderer, side, more, name = `${renderer}-${side}`) => {
    await page.goto(`http://127.0.0.1:${PORT}/scripts/fixtures/picture-check.html?renderer=${renderer}&side=${side}&tier=${TIER}${more}`);
    await page.waitForFunction(() => window.__PICTURE__, null, { timeout: 120000 });
    const file = `${OUT}/${name}.png`;
    await page.locator('#c').screenshot({ path: file });
    return { info: await page.evaluate(() => window.__PICTURE__), file };
  };
  for (const [side, more] of SIDES) {
    const a = await shoot('classic', side, more);
    const b = await shoot('nodes', side, more);
    const [pa, pb] = await Promise.all([a, b].map((s) => sharp(s.file).removeAlpha().raw().toBuffer()));
    let far = 0;
    for (let i = 0; i < pa.length; i += 3) if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > 8) far += 1;
    const share = (100 * far) / (pa.length / 3);
    const up = (m) => m?.up?.map((v) => v.toFixed(4)).join(' ') ?? 'none';
    const skyOff = a.info.measure && b.info.measure ? Math.max(...a.info.measure.up.map((v, i) => Math.abs(v - b.info.measure.up[i]))) : Infinity;
    // (the node renderer's measure comes a frame or two late: wait for it in the fixture, as here)
    const ok = share <= MOST && skyOff < 1e-3 && a.info.film && b.info.film;
    if (!ok) bad += 1;
    if (PAIRS && !side.startsWith('space')) {
      mkdirSync(PAIRS, { recursive: true });
      const before = await shoot('classic', side, `${more}&look=house`, `house-${side}`);
      await sharp(before.file).jpeg({ quality: 88 }).toFile(`${PAIRS}/${side}-before.jpg`);
      await sharp(a.file).jpeg({ quality: 88 }).toFile(`${PAIRS}/${side}-after.jpg`);
    }
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${side.padEnd(11)} key ${a.info.key.toFixed(3)} | sky up, classic ${up(a.info.measure)} | nodes ${up(b.info.measure)} | apart ${share.toFixed(2)}% of pixels`);
  }
} finally {
  await browser?.close();
  await vite.close();
}
process.exit(bad ? 1 : 0);
