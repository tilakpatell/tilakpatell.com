/* global window */
// Do the living cast's peoples load, move and read as many people? It opens
// scripts/peoples-check.html through a dev server of its own in headless
// Chromium: a row of a people's individuals, each drawn on the one model by
// lib/three/castLookNodes.js with castLook.js's look for the seed
// `<plan>-<i>`, playing a clip each at its own phase, the people's ship
// painted for four of them behind; and saves the picture. It fails when the
// model or its clip won't load, a figure is missing, or the page threw.
// Whether twelve read as different at a glance is for the eye: look at it.
//
//   node scripts/peoples-check.mjs [--plan biped] [--body /models/universe/peoples/biped.glb]
//     [--clip /models/universe/peoples/biped-walk.glb | idle] [--ship …-ship.glb] [--n 12]
//     [--role heavy] [--plain] [--out lab/peoples/biped-row.png] [--base http://127.0.0.1:5173] [--chrome PATH]
//
//   --clip own:<name>: a clip in the body's own file (a pack model's own Walk).
//   --body, --clip and --ship default to the plan's files under /models/universe/peoples/
//   (scripts/meshy-peoples.mjs makes them); --clip: a GLB, or a clip of the library by name
//   (lib/three/clipLibrary.js, on Meshy's skeleton); --plain: the model as it is, no looks.

import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserPath } from './anim-check.mjs';
import { devServer } from './rig/rig-check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const plan = opt('plan', 'biped');
const dir = '/models/universe/peoples';
const body = opt('body', `${dir}/${plan}.glb`);
const clip = opt('clip', plan === 'biped' || plan === 'quadruped' ? `${dir}/${plan}-walk.glb` : '');
const ship = opt('ship', `${dir}/${plan}-ship.glb`);
const n = Number(opt('n', 12));
const out = resolve(ROOT, opt('out', `lab/peoples/${plan}-row.png`));

const server = opt('base') ? null : await devServer();
const base = opt('base') ?? server.base;
const browser = await chromium.launch({ executablePath: browserPath(opt('chrome'), process.env, ['/opt/pw-browsers/chromium/chrome-linux/chrome', '/opt/pw-browsers/chromium']), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const q = new URLSearchParams({ plan, body, n: String(n) });
  if (clip && clip !== 'none') q.set('clip', clip);
  if (ship && ship !== 'none') q.set('ship', ship);
  if (opt('role')) q.set('role', opt('role'));
  if (args.includes('--plain')) q.set('plain', '1');
  await page.goto(`${base}/scripts/peoples-check.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__peoples, null, { timeout: 300000 });
  const r = await page.evaluate(() => window.__peoples);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await page.screenshot());
  const problems = [...r.errors, ...errors];
  if (r.figures !== n) problems.push(`${r.figures} figures drawn, not ${n}`);
  if (clip && clip !== 'none' && !r.clip) problems.push(`no clip from ${clip}`);
  const looks = new Set(r.looks.map((l) => JSON.stringify(l))).size;
  console.log(`box ${JSON.stringify(r.box)}`);
  console.log(`${plan}: ${r.figures} figures (${looks} looks), ${r.ships} ships, ${r.bones} bones, clip ${r.clip ?? 'none'} → ${out}`);
  for (const p of problems) console.log(`  problem: ${p.split('\n')[0]}`);
  failed = problems.length > 0;
} finally {
  await browser.close();
  await server?.close();
}
process.exit(failed ? 1 : 0);
