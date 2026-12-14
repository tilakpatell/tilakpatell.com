/* global window */
// The built kit, shot (src/lib/three/built/): its test bay
// (scripts/fixtures/built-kit.html) on the classic renderer and on the node
// renderer, from the same fixed cameras, and the two held to each other: no
// more than `--most` per cent of a view’s pixels further apart than 8 in 255,
// and the two pictures’ mean light within `--mean` of each other. Each of
// the kit’s parts can be left out (`--off`) to see what it gives.
//
//   node scripts/built-kit-check.mjs [--out lab/built-kit] [--tier high] [--views door,deck,shelf,wall,hall,high]
//     [--renderers classic,nodes] [--off mirror,cube,shade,bloom,grain] [--most 6] [--mean 0.03] [--size 1280x720]
//     [--gpu]   the node renderer on WebGPU (Chromium’s software adapter here) in place of WebGL 2
//
// Through a dev server it starts itself (Vite) and Chromium’s software GL: nothing here says what a real
// graphics chip draws or how fast. Writes <out>/<renderer>-<view>-<tier>.png and report.json; lab/ is
// git-ignored. Exits 1 where the twins disagree or a page throws.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? true) : fallback;
};
const OUT = arg('out', 'lab/built-kit');
const TIER = arg('tier', 'high');
const VIEWS = String(arg('views', 'door,deck,shelf,wall,hall,high')).split(',');
const RENDERERS = String(arg('renderers', 'classic,nodes')).split(',');
const OFF = arg('off', '');
const MOST = Number(arg('most', 6));
const MEAN = Number(arg('mean', 0.03));
const [W, H] = String(arg('size', '1280x720')).split('x').map(Number);
const GPU = process.argv.includes('--gpu');
const PORT = Number(process.env.PORT ?? 5197);

const { createServer } = await import('vite');
process.chdir(ROOT);
const vite = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
let browser;
let bad = 0;
const rows = [];
try {
  mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: GPU, adapter: adapterFor(), uncapped: false }) });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => {
    bad += 1;
    console.error(`page error: ${String(e).slice(0, 600)}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.error(`[${m.type()}] ${m.text().slice(0, 400)}`);
  });
  const shoot = async (renderer, view) => {
    const url = `http://127.0.0.1:${PORT}/scripts/fixtures/built-kit.html?renderer=${renderer}&view=${view}&tier=${TIER}&w=${W}&h=${H}${OFF ? `&off=${OFF}` : ''}${GPU ? '&gpu=1' : ''}`;
    await page.goto(url);
    await page.waitForFunction(() => window.__BUILT__?.ready, null, { timeout: 600000 });
    const info = await page.evaluate(() => window.__BUILT__);
    if (info.failed) throw new Error(`${renderer} ${view}: ${info.failed.slice(0, 600)}`);
    const file = `${OUT}/${renderer}-${view}-${TIER}${OFF ? `-no-${OFF.replaceAll(',', '-')}` : ''}.png`;
    await page.locator('#c').screenshot({ path: file });
    return { info, file };
  };
  for (const view of VIEWS) {
    const shots = {};
    for (const r of RENDERERS) {
      shots[r] = await shoot(r, view);
      const { info } = shots[r];
      console.log(`     ${r.padEnd(8)} ${view.padEnd(6)} ${info.calls} calls, ${info.triangles} triangles, ${info.textures} textures; ms ${JSON.stringify(info.ms)}${info.backend ? `; ${info.backend}` : ''}`);
      rows.push({ view, renderer: r, tier: TIER, calls: info.calls, triangles: info.triangles, textures: info.textures, ms: info.ms, backend: info.backend ?? 'webgl2', shot: shots[r].file });
    }
    if (shots.classic && shots.nodes) {
      const [pa, pb] = await Promise.all([shots.classic, shots.nodes].map((s) => sharp(s.file).removeAlpha().raw().toBuffer()));
      let far = 0;
      let sa = 0;
      let sb = 0;
      for (let i = 0; i < pa.length; i += 3) {
        if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > 8) far += 1;
        sa += pa[i] + pa[i + 1] + pa[i + 2];
        sb += pb[i] + pb[i + 1] + pb[i + 2];
      }
      const share = (100 * far) / (pa.length / 3);
      const mean = Math.abs(sa - sb) / Math.max(sa, sb, 1);
      const ok = share <= MOST && mean <= MEAN;
      if (!ok) bad += 1;
      rows.push({ view, tier: TIER, apart: Number(share.toFixed(2)), mean: Number(mean.toFixed(4)), ok });
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${view.padEnd(6)} apart ${share.toFixed(2)}% of pixels, mean light ${(mean * 100).toFixed(2)}% apart`);
    }
  }
} catch (e) {
  bad += 1;
  console.error(String(e?.message ?? e));
} finally {
  await browser?.close();
  await vite.close();
}
writeFileSync(`${OUT}/report-${TIER}.json`, `${JSON.stringify({ size: [W, H], renderer: 'software (SwiftShader): no real graphics chip', rows }, null, 2)}\n`);
process.exit(bad ? 1 : 0);
