// Two models side by side in the same neutral light, for judging a
// replacement against the file it would replace: the old on the top row, the
// new below, each from the same views at the same size, with its triangles,
// its size in metres and its file's weight written under it. The pictures are
// scripts/glb-shot.mjs's (the dev server, npx vite --port 5188, and
// scripts/preview/glb-shot.html, on SwiftShader, so a sheet is the same
// picture wherever it is made).
//
//   node scripts/model-compare.mjs <old.glb> <new.glb> <out.png> [three,front,side,back,close]
//
//   label(name, stat, bytes) → the line under a row                     (pure)
//   sheetSize(views, w, h, bar) → { width, height }: two rows and bars  (pure)

import sharp from 'sharp';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BAR = 36;
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export function label(name, stat = {}, bytes = 0) {
  const size = Array.isArray(stat.size) ? `${stat.size.map((v) => Number(v).toFixed(2)).join(' × ')} m` : null;
  const tris = Number.isFinite(stat.tris) ? `${Math.round(stat.tris).toLocaleString('en-GB')} triangles` : null;
  const kb = bytes > 0 ? `${Math.round(bytes / 1024).toLocaleString('en-GB')} KB` : null;
  return [name, tris, size, kb].filter(Boolean).join(' · ');
}

export const sheetSize = (views, w, h, bar = BAR) => ({ width: w * views, height: 2 * (h + bar) });

const bar = (text, width) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BAR}"><rect width="100%" height="100%" fill="#1b1d22"/><text x="12" y="24" font-family="monospace" font-size="16" fill="#e8eaee">${esc(text)}</text></svg>`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [before, after, out, views = 'three,front,side,back,close'] = process.argv.slice(2);
  if (!before || !after || !out) {
    console.error('node scripts/model-compare.mjs <old.glb> <new.glb> <out.png> [views]');
    process.exit(2);
  }
  const { shoot } = await import('./glb-shot.mjs');
  const list = views.split(',');
  const W = 480;
  const H = 480;
  const browser = await shoot.launch();
  const rows = [];
  try {
    for (const [tag, file] of [
      ['old', before],
      ['new', after],
    ]) {
      const shots = await shoot(join(process.cwd(), file), list, { browser, w: W, h: H });
      rows.push({ shots, text: label(`${tag}: ${file}`, shoot.last, statSync(file).size), errors: shoot.last.errors });
    }
  } finally {
    await browser.close();
  }
  const { width, height } = sheetSize(list.length, W, H);
  const layers = rows.flatMap((r, i) => [...r.shots.map((input, k) => ({ input, left: k * W, top: i * (H + BAR) })), { input: bar(r.text, width), left: 0, top: i * (H + BAR) + H }]);
  await sharp({ create: { width, height, channels: 3, background: '#111' } })
    .composite(layers)
    .png()
    .toFile(out);
  for (const r of rows) console.log(r.text, r.errors.length ? `(${r.errors.length} page errors: ${r.errors[0]})` : '');
  console.log(out);
}
