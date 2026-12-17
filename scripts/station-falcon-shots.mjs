/* global window */
// A station beside the Falcon, both at their true size on the map's one ruler: the Falcon (34.75 m) parked
// in front of the station's hangar mouth at the dock's field depth, its nose to the mouth, seen from behind
// and above it with the whole station beyond (scripts/preview/station-kit.html's &falcon=1 and falconView()).
// It runs the same on main, where a plan is still a unit box drawn at a middling size: there the Falcon keeps
// its true size and the station is what is out of scale, which is the picture before.
//
//   node scripts/station-falcon-shots.mjs [--models st-own-mining,…] [--levels low] [--tag after]
//     [--out scripts/.cache/falcon] [--port 5337]
//
// Each frame is 1,280 × 720 (--size 1920x1080 for another; --webp writes a WebP beside each), saved as <out>/falcon-<model>-<level>-<tag>.jpg, with -near.jpg beside it (the
// 160 × 90 pixels round the Falcon, enlarged four times), its numbers in
// <out>/falcon-numbers.json: the scene's own triangles and draw calls (the key's shadow included, before the
// film's passes), the textures and geometries held, the station's drawn length in map units (`size`) and the
// Falcon's box on the screen in pixels (`falconPx`). Software GL where there is no graphics chip: no time
// read here says anything of one.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const models = String(args.models ?? 'st-own-mining,st-own-frontier,st-sw-military,st-rm-research').split(',');
const levels = String(args.levels ?? 'low').split(',');
const tag = String(args.tag ?? 'after');
const out = resolve(ROOT, String(args.out ?? 'scripts/.cache/falcon'));
const port = Number(args.port ?? 5337);
const [W, H] = String(args.size ?? '1280x720').split('x').map(Number);

await mkdir(out, { recursive: true });
const numbersFile = join(out, 'falcon-numbers.json');
const numbers = await readFile(numbersFile, 'utf8').then(JSON.parse, () => ({}));
const { createServer } = await import('vite');
// (no reloads: a file saved elsewhere mid-run must not navigate the page away)
const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
try {
  for (const model of models) {
    for (const level of levels) {
      const t0 = Date.now();
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 600)));
      await page.goto(`http://127.0.0.1:${port}/scripts/preview/station-kit.html?model=${model}&level=${level}&falcon=1&w=${W}&h=${H}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 600000 });
      await page.waitForTimeout(2000); // (the maps' last uploads)
      // (twice: the first draw compiles and uploads, the second is the picture)
      const info = await page.evaluate(() => {
        if (!window.__kit.falconView() || !window.__kit.falconView()) return null;
        const f = window.__kit.falcon;
        return { ...window.__kit.info(), mouth: window.__kit.mouth, falconAt: f.position.toArray(), falconPx: window.__kit.falconPx(), size: window.__kit.size };
      });
      if (!info) throw new Error(`${model} has no mouth, or the page has no Falcon`);
      const png = Buffer.from((await page.evaluate(() => window.__kit.renderer.domElement.toDataURL('image/png'))).split(',')[1], 'base64');
      const file = `falcon-${model}-${level}-${tag}.jpg`;
      await sharp(png).jpeg({ quality: 88 }).toFile(join(out, file));
      if (args.webp) await sharp(png).webp({ quality: 90 }).toFile(join(out, file.replace(/\.jpg$/, '.webp')));
      // (and the Falcon's neighbourhood, 160 × 90 about it, four times larger, for a ship a few pixels long)
      const [cx, cy] = info.falconPx.at.map((v, i) => Math.min(Math.max(Math.round(v - [80, 45][i]), 0), [W - 160, H - 90][i]));
      await sharp(png).extract({ left: cx, top: cy, width: 160, height: 90 }).resize(640, 360, { kernel: 'nearest' }).jpeg({ quality: 88 }).toFile(join(out, file.replace(/\.jpg$/, '-near.jpg')));
      const seconds = Math.round((Date.now() - t0) / 1000);
      numbers[file] = { model, level, tag, triangles: info.scene?.triangles, calls: info.scene?.calls, textures: info.textures, geometries: info.geometries, built: info.built, size: info.size, falconPx: info.falconPx, mouth: info.mouth, falconAt: info.falconAt, seconds };
      console.log(file, JSON.stringify(numbers[file]));
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(numbersFile, `${JSON.stringify(Object.fromEntries(Object.entries(numbers).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
