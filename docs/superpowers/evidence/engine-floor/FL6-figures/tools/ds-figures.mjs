// Lane FL6, Task 3: the Death Star's people drawn with their skin on the GPU
// (scene/figures.js's gpuSkin, lib/three/gpuFigures/) against as before, the
// same figure, the same seeded randomness and the same steps, on the
// classic renderer the station draws with: standing, walking, aiming a
// rifle, a helmet hung on the head bone (people.js's helmetOn, through
// fig.attach), faded (someone between you and the camera), and fallen as a
// ragdoll. Each pair's pictures and the pixels that differ.
//
//   node ds-figures.mjs [--out <dir>] [--kinds stormtrooper,luke] [--stages stand,walk,aim,helmet,fade,fall]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const out = resolve(arg('out', 'ds-figures'));
const kinds = String(arg('kinds', 'stormtrooper,luke')).split(',');
const stages = String(arg('stages', 'stand,walk,aim,helmet,fade,fall')).split(',');
mkdirSync(out, { recursive: true });

const sharp = (await import('sharp')).default;
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.js'), cacheDir: join(ROOT, 'node_modules/.vite-fl6'), server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const { chromium } = await import('playwright-core');
const { findChromium, angleFor, launchArgs } = await import(join(ROOT, 'scripts/lib/chromium.mjs'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false }) });
const rows = [];
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 520 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  await page.goto(`${base}/docs/superpowers/evidence/engine-floor/FL6-figures/tools/figures.html`, { timeout: 300000 });
  await page.waitForFunction(() => window.ready, null, { timeout: 300000 });
  const raw = async (dataUrl) => sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const kind of kinds) {
    for (const stage of stages) {
      const cpu = await page.evaluate(([k, s]) => window.shoot(false, k, s), [kind, stage]);
      const gpu = await page.evaluate(([k, s]) => window.shoot(true, k, s), [kind, stage]);
      writeFileSync(join(out, `${kind}-${stage}-cpu.png`), Buffer.from(cpu.png.split(',')[1], 'base64'));
      writeFileSync(join(out, `${kind}-${stage}-gpu.png`), Buffer.from(gpu.png.split(',')[1], 'base64'));
      const a = await raw(cpu.png);
      const b = await raw(gpu.png);
      let off = 0;
      let most = 0;
      let se = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        let d = 0;
        for (let c = 0; c < 3; c++) {
          const x = Math.abs(a.data[i + c] - b.data[i + c]);
          d = Math.max(d, x);
          se += x * x;
        }
        if (d) off++;
        most = Math.max(most, d);
      }
      const n = a.info.width * a.info.height;
      const mse = se / (n * 3);
      const psnr = mse ? 10 * Math.log10((255 * 255) / mse) : Infinity;
      rows.push({ kind, stage, off, pixels: n, most, psnr: Number.isFinite(psnr) ? +psnr.toFixed(1) : 'identical', gpuMeshes: gpu.gpuMeshes, cpuMeshes: cpu.gpuMeshes });
      console.log(kind, stage, `${off} px off of ${n}, by up to ${most}`, `PSNR ${rows.at(-1).psnr}`, `batches ${gpu.gpuMeshes} (off: ${cpu.gpuMeshes})`);
    }
  }
  if (errors.length) console.log('errors:', errors.slice(0, 8));
  writeFileSync(join(out, 'report.json'), JSON.stringify({ rows, errors }, null, 1));
} finally {
  await browser.close();
  await server.close();
}
