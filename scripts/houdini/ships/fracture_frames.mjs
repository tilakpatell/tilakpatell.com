/* global window */
// A ship's break, drawn frame by frame in the machine's own browser: the
// whole ship before, then its pieces as breakup.js throws them
// (fracture_view.html), at 3840 by 2160 by default, on a fixed clock.
//
//   node scripts/houdini/ships/fracture_frames.mjs --kind tie --cut ultra [--frames -1,0,6,12,24,48,90]
//     [--w 3840 --h 2160] [--out dir] [--sheet] [--view x,y,z --tag close] [--pull 0.5]
//
// Serves the repository's three, models and rules on a port of its own, opens
// the page in Chromium on the graphics chip (scripts/lib/chromium.mjs), takes
// each frame, and with --sheet a contact sheet of them. Close it all when done:
// the queue's rule (C:\houdini-space\QUEUE.md).

import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { angleFor, findChromium, launchArgs } from '../../lib/chromium.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const kind = arg('kind', 'tie');
const cut = arg('cut', 'ultra');
const W = Number(arg('w', 3840)), H = Number(arg('h', 2160));
const frames = arg('frames', '-1,0,6,12,24,48,90').split(',').map(Number);
const out = arg('out', join(HERE, '.work', kind, 'frames'));
const view = arg('view', '');
const pull = arg('pull', '');
// a second view's frames are named apart: tie-ultra-close-f024.png
const tag = arg('tag', '') ? `-${arg('tag', '')}` : '';
const ship = arg('ship', cut === 'lo' ? '/models/imperial/tie-fighter.lo.glb' : '/models/imperial/tie-fighter.glb');
mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json' };
const MOUNTS = [['/three/', join(ROOT, 'node_modules', 'three')], ['/models/', join(ROOT, 'public', 'models')], ['/src/', join(ROOT, 'src')]];
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  let file = path === '/' ? join(HERE, 'fracture_view.html') : null;
  for (const [prefix, dir] of MOUNTS) if (!file && path.startsWith(prefix)) file = normalize(join(dir, path.slice(prefix.length)));
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

console.log(`serving on ${port}; opening the browser`);
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text(), m.location()?.url ?? ''));
  page.on('pageerror', (e) => console.error('page:', e.message));
  page.on('response', (r) => r.status() >= 400 && console.error('page: missing', r.status(), r.url()));
  // a shared machine is slow: the page and its models get minutes, not Playwright's 30 s
  page.setDefaultTimeout(600_000);
  await page.goto(`http://127.0.0.1:${port}/?kind=${kind}&cut=${cut}&w=${W}&h=${H}&ship=${encodeURIComponent(ship)}${view ? `&view=${view}` : ''}${pull ? `&pull=${pull}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
  await page.waitForFunction(() => window.__frac, null, { timeout: 300_000 });
  const info = await page.evaluate(() => window.__frac.ready);
  console.log(JSON.stringify(info));
  const shots = [];
  for (const n of frames) {
    await page.evaluate((f) => window.__frac.frame(f), n);
    const file = join(out, `${kind}-${cut}${tag}-f${String(n).padStart(3, '0')}.png`);
    await page.locator('canvas').screenshot({ path: file });
    shots.push(file);
    console.log(file);
  }
  if (process.argv.includes('--sheet')) {
    const cols = Math.min(4, shots.length), rows = Math.ceil(shots.length / cols);
    const tw = 960, th = Math.round((tw * H) / W);
    const tiles = await Promise.all(shots.map((s) => sharp(s).resize(tw, th).toBuffer()));
    const sheet = join(out, `${kind}-${cut}${tag}-sheet.jpg`);
    await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: '#000' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * tw, top: Math.floor(i / cols) * th })))
      .jpeg({ quality: 90 })
      .toFile(sheet);
    console.log(sheet);
  }
} finally {
  await browser.close();
  server.close();
}
