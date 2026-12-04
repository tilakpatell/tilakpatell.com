/* global document */
// The castle’s pictures painted alone, without the world: each subject asked
// for (or every one in the catalogue, rules/paintings.js) painted in a
// browser at the size the high tier paints it, laid out on a contact sheet,
// and written out as a PNG, for looking at a painter’s work closely (and for
// the evidence’s arm’s-length close-ups).
//
//   node scripts/hogwarts-paintings-preview.mjs [id ...]   (OUT=lab/paintings/sheet.png PX=512 COLS=4)
//   node scripts/hogwarts-paintings-preview.mjs --kind landscape
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { findChromium } from './lib/chromium.mjs';

const args = process.argv.slice(2);
const kindAt = args.indexOf('--kind');
const kind = kindAt >= 0 ? args[kindAt + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && (kindAt < 0 || i !== kindAt + 1));
const out = process.env.OUT ?? 'lab/paintings/sheet.png';
const px = Number(process.env.PX ?? 512);
const cols = Number(process.env.COLS ?? 4);
mkdirSync(dirname(out), { recursive: true });
const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5298);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(`page error: ${e}`));
  page.on('console', (m) => m.type() === 'error' && console.log(`console: ${m.text()}`));
  await page.goto(`http://127.0.0.1:${port}/src/components/hogwarts/rules/paintings.js`);
  const data = await page.evaluate(
    async ({ ids, kind, px, cols }) => {
      const { CATALOGUE } = await import('/src/components/hogwarts/rules/paintings.js');
      const { paintSubject } = await import('/src/components/hogwarts/rooms/paintings/paint.js');
      const list = CATALOGUE.filter((s) => (ids.length ? ids.includes(s.id) : kind ? s.kind === kind : true));
      const rows = Math.ceil(list.length / cols);
      const c = document.createElement('canvas');
      c.width = cols * px;
      c.height = rows * px;
      const g = c.getContext('2d');
      g.fillStyle = '#222';
      g.fillRect(0, 0, c.width, c.height);
      const t0 = performance.now();
      list.forEach((s, i) => {
        const a = s.aspect ?? 1;
        const w = a >= 1 ? px : px * a;
        const h = a >= 1 ? px / a : px;
        paintSubject(g, s, { x: (i % cols) * px + (px - w) / 2, y: Math.floor(i / cols) * px + (px - h) / 2, w, h });
      });
      return { url: c.toDataURL('image/png'), ms: performance.now() - t0, n: list.length };
    },
    { ids, kind, px, cols },
  );
  writeFileSync(out, Buffer.from(data.url.split(',')[1], 'base64'));
  console.log(`${data.n} pictures in ${Math.round(data.ms)} ms → ${out}`);
} finally {
  await browser.close();
  await server.close();
}
