/* global window */
// Runs the shell lab (sheets.html) on the graphics chip: every method from
// every camera at 3840 x 2160, the method's own pass timed by the GPU's
// timer, a frame and a 100% crop of each written.
//
//   node scripts/houdini/space/remnants/lab/run.mjs [--out C:/houdini-space/remnants/lab]
//     [--methods ray,volume,mesh] [--cameras far,near,inside] [--extra "&n=1024"]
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
import { gpuArgs } from '../../../../desktop/proof-gpu.mjs';
import { parseArgs } from '../../../../lib/args.mjs';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (k, or) => (typeof args[k] === 'string' ? args[k] : or);
const out = resolve(text('out', 'C:/houdini-space/remnants/lab'));
const methods = text('methods', 'ray,volume,mesh').split(',');
const cameras = text('cameras', 'far,near,inside').split(',');
const runs = text('runs', '') ? text('runs', '').split(';') : methods.flatMap((m) => cameras.map((c) => `method=${m}&camera=${c}${text('extra', '')}`));

const port = await new Promise((res) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
const server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 240 && !(await fetch(base).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));

let exe = null;
for (const n of (await readdir(join(homedir(), 'AppData/Local/ms-playwright')).catch(() => [])).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
  exe ??= ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe'].map((p) => join(homedir(), 'AppData/Local/ms-playwright', n, p)).find(existsSync);
}
const browser = await chromium.launch({ executablePath: exe, args: gpuArgs([], { uncapped: true }) });
await mkdir(out, { recursive: true });
const report = {};
for (const run of runs) {
  const page = await browser.newPage({ viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 2000)));
  const name = run.replace(/method=|camera=/g, '').replace(/[&=]/g, '-');
  try {
    await page.goto(`${base}/scripts/houdini/space/remnants/lab/sheets.html?${run}`, { timeout: 120000 });
    await page.waitForFunction(() => window.__lab?.ready, null, { timeout: 300000 });
    const timed = await page.evaluate(() => window.__lab.time(15));
    const png = await page.screenshot({ type: 'png' });
    await writeFile(join(out, `${name}.png`), png);
    await sharp(png).extract({ left: 1280, top: 720, width: 1280, height: 720 }).png().toFile(join(out, `${name}-crop.png`));
    report[name] = { ...timed, errors };
  } catch (e) {
    report[name] = { error: String(e?.message ?? e), errors };
  }
  console.log(name, JSON.stringify(report[name]).slice(0, 600));
  await page.close();
}
await writeFile(join(out, 'lab.json'), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
server.kill();
