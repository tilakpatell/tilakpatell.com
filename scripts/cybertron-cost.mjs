/* global window, document */
// What Cybertron's world costs, area by area and tier by tier: the whole
// frame's draw calls and triangles, the shader programs, textures and
// geometries the chip holds (renderer.info), every picture on a material in
// the scene as megabytes on the chip with its mips, and the load: the bytes
// downloaded to the first frame and to the last model in (`worldMB` the
// world's own models, `loadedMB` every model and picture the page asked for,
// the classic page under the world included), and how long each took. All of it read through the world's dev hook (`window.__CY__`, whose
// `api.current.cost()` is game/scene.js's own count).
//
//   node scripts/cybertron-cost.mjs [--tiers low,mid,high] [--areas iacon,kaon,base,jasper]
//       [--tablet] [--bridges 10] [--shots <dir>] [--out <dir>]
//
// --bridges n crosses Iacon ⇄ Kaon n times at the first tier named and
// prints renderer.info's memory after each, so a leak shows as a count that
// climbs. --tablet measures a tablet (820×1180, touch, an iPad's user agent,
// the mid tier unless --tiers says): the smallest thing the world is shown
// on, since a phone is sent to the classic page (lib/handheld). --shots
// keeps a picture of each area (for a before and an after). --out gets
// cost[-tablet].json and .md.
//
// With BASE unset it starts its own Vite (on 5197) and stops it after.
// Software GL (SwiftShader) where there is no chip: the counts and the
// bytes are the same anywhere, the times compare a before with an after
// and are not a real chip's. The frame guard's slips (a shader compiled in
// the middle of a frame, lib/three/frameGuard.js) are counted too: `slips`
// is how many after the world was shown; `heldAtShow` is what the guard was
// still readying behind the first frame seen (drawn a few frames late), and
// `changeHeld` the frames of the change to a vehicle and back that were
// drawn without some of its parts (`changeSlips`: its shaders made mid-frame).

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tablet = args.includes('--tablet');
const tiers = opt('tiers', tablet ? 'mid' : 'low,mid,high').split(',');
const areas = opt('areas', 'iacon,kaon,base,jasper').split(',');
const bridges = Number(opt('bridges', 0));
const shots = opt('shots', null);
const out = opt('out', null);
const PORT = 5197;
let base = process.env.BASE;

let vite = null;
if (!base) {
  base = `http://127.0.0.1:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));

const VIEW = tablet ? { width: 820, height: 1180 } : { width: 1440, height: 900 };
const TABLET_UA = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: [...launchArgs({}), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
if (shots) mkdirSync(shots, { recursive: true });

const settle = async (page, ms = 240000) => {
  // the area built, its people in, and nothing still held back by the guard
  await page.evaluate(() => window.__CY__.api.current.loading);
  const t0 = Date.now();
  let last = '';
  let same = 0;
  while (Date.now() - t0 < ms) {
    await page.waitForTimeout(1500);
    const now = await page.evaluate(() => {
      const c = window.__CY__.api.current.cost();
      return JSON.stringify([c.meshes, c.materials, c.pictures, c.programs, c.textures, c.geometries, window.__tpGuardPending?.() ?? 0]);
    });
    same = now === last ? same + 1 : 0;
    last = now;
    if (same >= 3 && JSON.parse(now)[6] === 0) return;
  }
};

const rows = [];
const leak = [];
for (const tier of tiers) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, ...(tablet ? { hasTouch: true, isMobile: true, userAgent: TABLET_UA } : {}) });
  await context.addInitScript((q) => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-quality', q);
    localStorage.setItem('tp-3d', 'on');
    localStorage.setItem('tp-worlds', JSON.stringify('load')); // (the world's gate: never ask)
    window.__tpKeepFrames = true;
  }, tier);
  const page = await context.newPage();
  const net = { models: 0, world: 0, code: 0, other: 0, files: 0 };
  const sizes = [];
  page.on('response', (r) => {
    sizes.push(
      r
        .body()
        .then((b) => {
          const u = r.url();
          const k = u.includes('/models/') || /\.(webp|png|jpg|ktx2|hdr|wasm|mp3|ogg)(\?|$)/.test(u) ? 'models' : u.startsWith(base) ? 'code' : 'other';
          net[k] += b.length;
          // (the world's own: its models; the rest of `models` is the page under it)
          if (u.includes('/models/cybertron/')) {
            net.world += b.length;
            net.files++;
          }
        })
        .catch(() => {}),
    );
  });
  // (the guard's own count, every one; the console names only the first forty)
  const slipsNow = () => page.evaluate(() => window.__tpGuardSlips ?? 0);
  let shown = false;
  const slipped = [];
  page.on('console', (m) => {
    const t = m.text();
    if (shown && t.includes('shader compiled mid-frame')) slipped.push(t.replace('[frameGuard] shader compiled mid-frame ', ''));
  });
  const t0 = Date.now();
  await page.goto(`${base}/#/cybertron?autoplay`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__CY__?.api?.current && !document.querySelector('.cyw-loading'), null, { timeout: 600000 });
  shown = true;
  const first = Date.now() - t0;
  // (what the first frames seen go without: still being readied behind them)
  const heldAtShow = await page.evaluate(() => window.__tpGuardPending?.() ?? 0);
  const slipsAtShow = await slipsNow();
  await Promise.all(sizes);
  const atFirst = { ...net };
  for (const area of areas) {
    const at = Date.now();
    // (the first area's count starts as it's shown; another's as its bridge is crossed)
    const slips0 = area === areas[0] ? slipsAtShow : await slipsNow();
    slipped.length = 0;
    if ((await page.evaluate(() => window.__CY__.sim.area.id)) !== area) await page.evaluate((a) => window.__CY__.go(a), area);
    await settle(page);
    await Promise.all(sizes);
    const c = await page.evaluate(() => window.__CY__.api.current.cost());
    const row = { tier, area, ...c, slips: (await slipsNow()) - slips0, slipped: [...new Set(slipped)], seconds: +((Date.now() - (area === areas[0] ? t0 : at)) / 1000).toFixed(1), ...(area === areas[0] ? { firstSeconds: +(first / 1000).toFixed(1), heldAtShow, firstMB: +(atFirst.models / 1048576).toFixed(2), firstWorldMB: +(atFirst.world / 1048576).toFixed(2), codeMB: +(atFirst.code / 1048576).toFixed(2) } : {}), loadedMB: +(net.models / 1048576).toFixed(2), worldMB: +(net.world / 1048576).toFixed(2), files: net.files };
    if (shots) await page.screenshot({ path: join(shots, `${tablet ? 'tablet-' : ''}${tier}-${area}.png`) });
    // the change to a vehicle and back, once: what it compiles in the middle of play
    if (area === areas[0]) {
      const before = await slipsNow();
      // (the frames of the change drawn without some of its parts: counted in the page, a frame at a time)
      await page.evaluate(() => {
        window.__held = 0;
        const tick = () => {
          if (window.__held < 0) return;
          if ((window.__tpGuardPending?.() ?? 0) > 0) window.__held++;
          window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => window.__CY__.ctl.current.edges.add('transform'));
        await page.waitForTimeout(9000);
      }
      row.changeHeld = await page.evaluate(() => {
        const n = window.__held;
        window.__held = -1;
        return n;
      });
      row.changeSlips = (await slipsNow()) - before;
    }
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  if (bridges && tier === tiers[0]) {
    for (let i = 0; i <= bridges; i++) {
      if (i) {
        await page.evaluate((a) => window.__CY__.go(a), i % 2 ? 'kaon' : 'iacon');
        await settle(page);
      } else if ((await page.evaluate(() => window.__CY__.sim.area.id)) !== 'iacon') {
        await page.evaluate(() => window.__CY__.go('iacon'));
        await settle(page);
      }
      const c = await page.evaluate(() => {
        const k = window.__CY__.api.current.cost();
        return { area: window.__CY__.sim.area.id, programs: k.programs, textures: k.textures, geometries: k.geometries, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
      });
      leak.push({ crossing: i, ...c });
      console.log(JSON.stringify({ crossing: i, ...c }));
    }
  }
  await context.close();
}
await browser.close();

const head = ['tier', 'area', 'calls', 'triangles', 'meshes', 'materials', 'programs', 'textures', 'pictures', 'over', 'mb', 'geometries', 'lights', 'slips', 'heldAtShow', 'changeHeld', 'changeSlips', 'firstWorldMB', 'worldMB', 'loadedMB', 'seconds'];
const md = [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${head.map((h) => r[h] ?? '').join(' | ')} |`)];
if (leak.length) md.push('', '| crossing | area | programs | textures | geometries | heap MB |', '| --- | --- | --- | --- | --- | --- |', ...leak.map((l) => `| ${l.crossing} | ${l.area} | ${l.programs} | ${l.textures} | ${l.geometries} | ${l.heapMB ?? ''} |`));
console.log(`\n${md.join('\n')}`);
if (out) {
  mkdirSync(out, { recursive: true });
  const name = tablet ? 'cost-tablet' : 'cost';
  writeFileSync(join(out, `${name}.json`), `${JSON.stringify({ rows, leak }, null, 1)}\n`);
  writeFileSync(join(out, `${name}.md`), `${md.join('\n')}\n`);
}
process.exit(0);
