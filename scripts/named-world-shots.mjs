/* global window */
// A named world's picture set, old and new from the same places: the world as Astra draws it (`?named=1`, before
// its switch is on: src/lib/land/flight/namedAstra.js) and as its hand-made ground draws it, each from flight height
// looking four ways from the world's own spot, and set down on the ground. For the owner's desktop
// (scripts/desktop/proof.mjs script --script named-world-shots), where a frame is the graphics chip's; in a
// container it draws in software and each picture takes minutes.
//
//   node scripts/named-world-shots.mjs WORLD=tatooine [LEVELS=ultra,low] [SIZE=3840x2160] [VIEWS=north,east,south,west,ground]
//     [ELEVATE=cover+relief+air]   Astra's lifted picture for the new world's shots (its switches, src/astra/elevate.js,
//     joined by +: no level has them on yet), so a world is judged with the ground Astra can already draw
//   (settings as NAME=value arguments or in the environment; BASE the page's server, OUT the folder, CHROME the browser)
//
// Writes <OUT>/<world>-astra.<view>.<level>.png and <OUT>/<world>-old.<view>.<level>.png. Low is shot for the first
// view alone: it is the same picture made cheaper, and one frame says whether it is.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { namedRow } from '../src/lib/land/flight/namedAstra.js';

const set = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split(/=(.*)/s).slice(0, 2)));
const opt = (k, d) => set[k] ?? process.env[k] ?? d;
const world = opt('WORLD', 'tatooine');
const row = namedRow(world);
if (!row) throw new Error(`no named row for ${world}`);
const levels = opt('LEVELS', 'ultra,low').split(',');
const [width, height] = opt('SIZE', '3840x2160').split('x').map(Number);
const views = opt('VIEWS', 'north,east,south,west,ground').split(',');
const base = opt('BASE', 'http://127.0.0.1:5173');
const out = opt('OUT', 'lab/named-world-shots');
const elevate = opt('ELEVATE', '').split('+').filter(Boolean);
mkdirSync(out, { recursive: true });

const BEARING = { north: 0, east: 90, south: 180, west: 270, ground: 0 };
const spot = (view) => `at=${row.spot.lat.toFixed(4)},${row.spot.lon.toFixed(4)},${BEARING[view].toFixed(4)}`;

const exe = opt('CHROME', '/opt/pw-browsers/chromium');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const [li, level] of levels.entries()) {
  for (const view of li === 0 ? views : views.slice(0, 1)) {
    // (a world new to the site, its row carrying its own `site`, has no hand-made ground to set beside Astra's)
    for (const kind of elevate.length || row.site ? ['astra'] : ['astra', 'old']) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      await ctx.addInitScript((q) => {
        for (const [k, v] of [['tp-intro', '1'], ['tp-quality', q], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-worlds', JSON.stringify('load')]]) window.localStorage.setItem(k, v);
      }, level);
      const page = await ctx.newPage();
      const name = `${world}-${kind}${kind === 'astra' && elevate.length ? `-${elevate.join('-')}` : ''}.${view}.${level}`;
      try {
        await page.goto(`${base}/?quality=${level}${kind === 'astra' && elevate.length ? `&elevate=${elevate.join(',')}` : ''}#/fly/${world}?${kind === 'astra' ? 'named=1&' : ''}${spot(view)}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
        // (the world up: Astra's planet drawn for the new, the runtime on for both)
        await page.waitForFunction((astra) => window.__RUNTIME__?.status === 'on' && (!astra || window.__FLIGHT__?.hosted?.drawn()), kind === 'astra', { timeout: 1500000, polling: 1000 });
        await page.waitForTimeout(6000);
        if (view === 'ground') {
          // (set down where the flight begins, and let the dust settle)
          await page.keyboard.press('l');
          await page.waitForTimeout(25000);
        }
        await page.screenshot({ path: join(out, `${name}.png`), timeout: 300000 });
        console.log('shot', name);
      } catch (e) {
        failed++;
        console.log('no shot', name, String(e.message ?? e).split('\n')[0]);
      }
      await ctx.close();
    }
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
