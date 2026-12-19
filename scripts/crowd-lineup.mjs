/* global window */
// A station's crowd, a family a row, each body at its stated height against a
// ruler (places/crowdFolk.js's BODIES, stood as homeBody.js stands it still):
// the reference picture for what a family has and what it is to have more of.
// Through the dev server (npx vite --port 5188 --strictPort --host 127.0.0.1)
// and scripts/preview/crowd-lineup.html, in software GL. Prints each body's
// stated and drawn height, metres, so a body drawn off its row is a number.
//
//   node scripts/crowd-lineup.mjs <out.png> [--families own,sw,rm] [--px 90]

import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { parseArgs } from './lib/args.mjs';
import { findChromium } from './lib/chromium.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5188';
const CHROME = findChromium() ?? '/opt/pw-browsers/chromium';
const args = parseArgs(process.argv.slice(2));
const [out = 'lab/crowd-lineup.png'] = args._;
const families = typeof args.families === 'string' ? args.families : 'own,sw,rm';
const px = Number(args.px ?? 90);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: 2400, height: 1200 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/scripts/preview/crowd-lineup.html?families=${families}&px=${px}`);
  const ok = await page.waitForFunction(() => window.__done, null, { timeout: 600000 }).then(
    () => true,
    () => false,
  );
  if (!ok) throw new Error(errors[0] ?? 'timed out');
  await (await page.$('canvas')).screenshot({ path: out });
  const info = JSON.parse(await page.title());
  writeFileSync(out.replace(/\.png$/, '.json'), `${JSON.stringify(info, null, 2)}\n`);
  for (const [f, list] of Object.entries(info.rows)) console.log(f, list.map((b) => `${b.id} ${b.stated} → ${b.drawn}`).join(' · '));
} catch (e) {
  console.error(String(e));
  code = 1;
} finally {
  await browser.close();
}
process.exit(code);
