/* global window */
// A home station’s visitors as the station has them (places/homeBody.js’s
// template, lib/three/bakePose.js’s still copy, lib/three/animator.js’s
// clips), a row a pose and four columns (front and side, two moments), for
// judging a body on its rig: a belly pushed out, a T-pose, feet through the
// floor. Through the dev server (npx vite --port 5188 --strictPort --host
// 127.0.0.1) and scripts/preview/folk-shot.html. Prints, for each row, how
// far the skin reaches forward and back of the feet and how low and high it
// goes (metres), so a bulge or a sunk foot is a number as well as a picture.
//
//   node scripts/folk-shot.mjs <who[,who…]> <out-dir> [--rows rest,still,idle,idle2,walk,talk,listen,wave,reach,sit] [--tier mid] [--cell 200x300] [--body /path/to/homeBody.js]
//
// who: places/homeCast.js’s FOLK ids, or `own` for the universe’s eight aliens. The pictures are
// <out-dir>/<who>.png; the numbers <out-dir>/<who>.json. --body: another homeBody.js to stand them by (a
// copy of an earlier one, for a picture of before). Software GL (SwiftShader), always.

import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { findChromium } from './lib/chromium.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5188';
const CHROME = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const OWN = ['lumen', 'brakk', 'quill', 'mossa', 'vex', 'orrin', 'tikk', 'sable'];
const args = parseArgs(process.argv.slice(2));
const [list = 'own', out = 'lab/folk-shot'] = args._;
const whos = list === 'own' ? OWN : list.split(',');
const [w, h] = typeof args.cell === 'string' ? args.cell.split('x').map(Number) : [200, 300];
const rows = typeof args.rows === 'string' ? args.rows : 'rest,still,idle,idle2,walk,talk,listen,wave,reach,sit';
const tier = typeof args.tier === 'string' ? args.tier : 'mid';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
try {
  for (const who of whos) {
    const page = await browser.newPage({ viewport: { width: w * 4, height: h * rows.split(',').length } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/scripts/preview/folk-shot.html?who=${who}&tier=${tier}&rows=${rows}&w=${w}&h=${h}${typeof args.body === 'string' ? `&body=${encodeURIComponent(args.body)}` : ''}`);
    const ok = await page.waitForFunction(() => window.__done, null, { timeout: 300000 }).then(
      () => true,
      () => false,
    );
    if (!ok) {
      failed++;
      console.error(`${who}: ${errors[0] ?? 'timed out'}`);
      await page.close();
      continue;
    }
    await (await page.$('canvas')).screenshot({ path: join(out, `${who}.png`) });
    const info = JSON.parse(await page.title());
    writeFileSync(join(out, `${who}.json`), `${JSON.stringify(info, null, 2)}\n`);
    console.log(who, info.rig, `wide ${info.wide}`, Object.entries(info.rows).map(([k, v]) => `${k} arch ${v.arch} lean ${v.lean} lo ${v.low}`).join(' | '));
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
